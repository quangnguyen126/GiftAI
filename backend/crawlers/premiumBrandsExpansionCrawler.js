const pool = require("../db/mysql");
const {
  classifyGiftProductByTitle,
  normalizeKeyword,
} = require("../services/giftEngine");

const HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
  Accept: "application/json, text/plain, */*",
  "Accept-Language": "vi-VN,vi;q=0.9,en;q=0.8",
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function decodeEntities(str) {
  return String(str || "")
    .replace(/&#8211;/g, "-")
    .replace(/&#8212;/g, "-")
    .replace(/&#8220;|&#8221;|&quot;/g, '"')
    .replace(/&#8216;|&#8217;|&#039;/g, "'")
    .replace(/&#038;|&amp;/g, "&")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function createProductKey(platform, url, name) {
  const p = normalizeKeyword(platform || "store");
  const u = String(url || "").trim();
  const n = normalizeKeyword(name || "");
  return (u ? `${p}|${u}` : `${p}|${n}`).slice(0, 490);
}

async function fetchJson(url, timeoutMs = 12000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: HEADERS });
    if (!res.ok) return null;
    const text = await res.text();
    if (!text || (!text.trim().startsWith("{") && !text.trim().startsWith("["))) {
      return null;
    }
    return JSON.parse(text);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function upsertBatch(conn, rows) {
  if (!rows || rows.length === 0) return 0;
  const dedup = new Map();
  for (const r of rows) {
    if (!r.name || !r.image || !r.url || !r.price || r.price < 35000 || r.price > 15000000) {
      continue;
    }
    const key = createProductKey(r.platform, r.url, r.name);
    dedup.set(key, [
      key,
      r.platform,
      r.name.slice(0, 990),
      Math.round(r.price),
      "VND",
      r.image.slice(0, 500),
      r.url.slice(0, 500),
      "New",
      r.category,
      "Vietnam",
      normalizeKeyword(r.search_keyword || "").slice(0, 490),
      92,
      `Quà tặng chính hãng thuộc nhóm ${r.category} từ ${r.platform}`,
    ]);
  }
  const unique = Array.from(dedup.values());
  if (unique.length === 0) return 0;

  for (let i = 0; i < unique.length; i += 100) {
    const batch = unique.slice(i, i + 100);
    await conn.query(
      `INSERT INTO scraped_products (
        product_key, platform, name, price, currency, image, url,
        condition_name, category, location, search_keyword, score, reason
      )
      VALUES ?
      ON DUPLICATE KEY UPDATE
        name = VALUES(name),
        price = VALUES(price),
        image = VALUES(image),
        category = VALUES(category),
        search_keyword = VALUES(search_keyword),
        updated_at = NOW()`,
      [batch]
    );
  }
  return unique.length;
}

const STRICT_JUNK =
  /(voucher|phiếu quà|thẻ quà|phí ship|túi giấy|hộp rỗng|chỉ hộp|vỏ hộp|vỏ chai|thay thế|phụ tùng|linh kiện|lưỡi dao|lưỡi cạo|phím đàn|dây đeo thay|dây đồng hồ rời|dây da rời|que mây|que khuếch tán|bán sỉ|số lượng lớn|set 50|set 100|miếng lót|lót giày|dây giày|bộ vệ sinh giày|xi đánh giày|cáp sạc|dây sạc|ốp lưng|cường lực|bơ lạt|nhân trung thu|bột mì|bột nở|nước hoa quần áo|test )/i;

async function crawlShopifyOrSapo(conn, cfg) {
  const rows = [];
  for (let page = 1; page <= cfg.pages; page++) {
    const data = await fetchJson(`${cfg.apiBase}?limit=50&page=${page}`);
    const list = data?.products || [];
    if (list.length === 0) break;

    for (const item of list) {
      const name = decodeEntities(item.title || item.name || "");
      const n = normalizeKeyword(name);
      if (!name || name.length < 5 || STRICT_JUNK.test(n)) continue;
      if (cfg.filter && !cfg.filter(n, item)) continue;

      const rawPrice = Number(item.variants?.[0]?.price || item.price || 0);
      if (
        !Number.isFinite(rawPrice) ||
        rawPrice < (cfg.minPrice || 45000) ||
        rawPrice > (cfg.maxPrice || 10000000)
      ) {
        continue;
      }
      const imgObj = item.images?.[0] || item.image || item.featured_image;
      let img = typeof imgObj === "string" ? imgObj : imgObj?.src || "";
      if (img.startsWith("//")) img = "https:" + img;
      if (!img.startsWith("http")) continue;

      const slug = item.handle || item.alias || "";
      const url = slug ? `${cfg.siteBase}${cfg.pathPrefix || "/products/"}${slug}` : "";
      if (!url) continue;

      const resolvedCat = cfg.resolveCategory ? cfg.resolveCategory(n, item) : cfg.defaultCategory;
      const cls = classifyGiftProductByTitle(name, rawPrice, resolvedCat);
      const finalCat = cls.valid ? cls.category : resolvedCat;

      rows.push({
        platform: cfg.platform,
        name,
        price: rawPrice,
        image: img,
        url,
        category: finalCat,
        search_keyword: `${cfg.keywords} | ${cls.tags || ""}`.trim(),
      });
      if (rows.length >= cfg.maxItems) break;
    }
    if (rows.length >= cfg.maxItems) break;
    await sleep(350);
  }
  const saved = await upsertBatch(conn, rows);
  console.log(`✅ ${cfg.platform.padEnd(14)} | Saved ${saved} verified items`);
  return saved;
}

async function crawlWoo(conn, cfg) {
  const rows = [];
  for (let page = 1; page <= cfg.pages; page++) {
    const data = await fetchJson(`${cfg.apiBase}?per_page=50&page=${page}`);
    const list = Array.isArray(data) ? data : [];
    if (list.length === 0) break;

    for (const item of list) {
      const name = decodeEntities(item.name || "");
      const n = normalizeKeyword(name);
      if (!name || name.length < 5 || STRICT_JUNK.test(n)) continue;
      if (cfg.filter && !cfg.filter(n, item)) continue;

      const minor = Number(item.prices?.currency_minor_unit ?? 0);
      const rawPrice = Number(item.prices?.price || 0) / Math.pow(10, minor);
      if (
        !Number.isFinite(rawPrice) ||
        rawPrice < (cfg.minPrice || 45000) ||
        rawPrice > (cfg.maxPrice || 10000000)
      ) {
        continue;
      }
      const img = item.images?.[0]?.src || "";
      if (!img.startsWith("http")) continue;
      const url = item.permalink || "";
      if (!url.startsWith("http")) continue;

      const resolvedCat = cfg.resolveCategory ? cfg.resolveCategory(n, item) : cfg.defaultCategory;
      const cls = classifyGiftProductByTitle(name, rawPrice, resolvedCat);
      const finalCat = cls.valid ? cls.category : resolvedCat;

      rows.push({
        platform: cfg.platform,
        name,
        price: rawPrice,
        image: img,
        url,
        category: finalCat,
        search_keyword: `${cfg.keywords} | ${cls.tags || ""}`.trim(),
      });
      if (rows.length >= cfg.maxItems) break;
    }
    if (rows.length >= cfg.maxItems) break;
    await sleep(350);
  }
  const saved = await upsertBatch(conn, rows);
  console.log(`✅ ${cfg.platform.padEnd(14)} | Saved ${saved} verified items`);
  return saved;
}

const TIKI_SPARSE_TOPICS = [
  // Khoa học & Thiên văn
  { q: "mô hình hệ mặt trời khoa học stem", cat: "Khoa Học & Khám Phá", kw: "hệ mặt trời khoa học thiên văn stem", must: /(hệ mặt trời|thiên văn|hành tinh|vũ trụ)/ },
  { q: "đèn ngủ quả cầu pha lê vũ trụ 3d", cat: "Khoa Học & Khám Phá", kw: "quả cầu pha lê vũ trụ thiên văn đèn ngủ", must: /(quả cầu pha lê|vũ trụ|hành tinh|thiên hà)/ },
  { q: "quả địa cầu để bàn trang trí học tập", cat: "Khoa Học & Khám Phá", kw: "quả địa cầu để bàn học tập khoa học", must: /(địa cầu)/ },

  // Quà Tốt Nghiệp
  { q: "gấu bông cử nhân tốt nghiệp dễ thương", cat: "Quà Tốt Nghiệp", kw: "gấu bông cử nhân tốt nghiệp lễ ra trường", must: /(tốt nghiệp|cử nhân)/ },
  { q: "bó hoa hướng dương quà tặng tốt nghiệp", cat: "Quà Tốt Nghiệp", kw: "bó hoa hướng dương tốt nghiệp sinh viên", must: /(hướng dương)/ },

  // Quà 20/10 & 8/3 + Quà Lưu Niệm
  { q: "hộp quà tặng bạn gái sinh nhật 20/10 8/3", cat: "Quà 20/10 & 8/3", kw: "hộp quà tặng bạn gái mẹ cô giáo 20/10 8/3", must: /(hộp quà|set quà|quà tặng)/ },
  { q: "hộp nhạc pha lê quả cầu tuyết phát nhạc", cat: "Quà Lưu Niệm & Kỷ Niệm", kw: "hộp nhạc quả cầu pha lê quà lưu niệm kỷ niệm", must: /(hộp nhạc|quả cầu)/ },
  { q: "khung ảnh treo tường để bàn kỷ niệm gia đình", cat: "Quà Lưu Niệm & Kỷ Niệm", kw: "khung ảnh kỷ niệm gia đình lưu niệm", must: /(khung ảnh|khung hình)/ },

  // Du Lịch & Đời Sống
  { q: "túi du lịch xách tay gấp gọn chống nước", cat: "Du Lịch & Đời Sống", kw: "túi du lịch xách tay gấp gọn chống nước", must: /(túi du lịch|túi trống|vali)/ },
  { q: "bộ chiết mỹ phẩm du lịch bình giữ nhiệt", cat: "Du Lịch & Đời Sống", kw: "du lịch phụ kiện tiện ích", must: /(du lịch|gối cổ|túi đựng mỹ phẩm)/ },

  // Chăm Sóc Sức Khỏe (bạn gái / gia đình)
  { q: "máy massage mắt chườm nóng giảm mỏi mắt", cat: "Sức Khỏe & Gia Đình", kw: "máy massage mắt chườm nóng văn phòng bố mẹ", must: /(massage mắt|chườm mắt)/ },
  { q: "túi sưởi ấm tay chườm bụng dễ thương", cat: "Chăm Sóc Sức Khỏe", kw: "túi sưởi ấm túi chườm ấm bạn gái nữ", must: /(túi sưởi|túi chườm|đai chườm)/ },

  // Quà Thôi Nôi / Bé Sơ Sinh / Đồ Chơi Bé Gái
  { q: "búp bê barbie công chúa kèm phụ kiện cho bé gái", cat: "Đồ Chơi Bé Gái & Búp Bê", kw: "búp bê barbie công chúa bé gái sinh nhật 1/6", must: /(búp bê|barbie|công chúa)/ },
  { q: "đồ chơi nấu ăn nhà bếp cho bé gái cao cấp", cat: "Đồ Chơi Bé Gái & Búp Bê", kw: "đồ chơi nấu ăn nhà bếp bé gái", must: /(nấu ăn|nhà bếp)/ },
  { q: "quà tặng đầy tháng thôi nôi set đồ sơ sinh", cat: "Đồ Dùng & Phụ Kiện Bé", kw: "đầy tháng thôi nôi sơ sinh hộp quà cho bé", must: /(sơ sinh|đầy tháng|thôi nôi|cho bé)/ },
];

async function run() {
  const conn = await pool.getConnection();
  try {
    const [[before]] = await conn.query("SELECT COUNT(*) AS cnt FROM scraped_products");
    console.log(`=== PREMIUM BRANDS EXPANSION CRAWLER START (Current DB: ${before.cnt}) ===`);

    let totalSaved = 0;

    // 1. Ofelia — Son môi, má hồng, phấn mắt chính hãng
    totalSaved += await crawlShopifyOrSapo(conn, {
      platform: "Ofelia",
      apiBase: "https://ofelia.vn/collections/all/products.json",
      siteBase: "https://ofelia.vn",
      pages: 3,
      maxItems: 70,
      minPrice: 90000,
      defaultCategory: "Mỹ Phẩm & Làm Đẹp",
      keywords: "son môi má hồng phấn mắt mỹ phẩm ofelia bạn gái vợ 20/10 8/3 sinh nhật",
    });

    // 2. Elly — Túi xách nữ, ví da, kính mắt, phụ kiện sang trọng
    totalSaved += await crawlWoo(conn, {
      platform: "Elly",
      apiBase: "https://elly.vn/wp-json/wc/store/v1/products",
      pages: 3,
      maxItems: 75,
      minPrice: 180000,
      maxPrice: 6000000,
      defaultCategory: "Thời Trang Nữ",
      keywords: "túi xách nữ ví da kính mắt phụ kiện thời trang cao cấp elly bạn gái vợ mẹ chị gái",
      resolveCategory: (n) => {
        if (n.includes("nam")) return "Phụ Kiện Nam";
        return "Thời Trang Nữ";
      },
    });

    // 3. WatchStore — Đồng hồ Casio/Seiko/Citizen nam, nữ & đồng hồ đôi
    totalSaved += await crawlShopifyOrSapo(conn, {
      platform: "WatchStore",
      apiBase: "https://www.watchstore.vn/products.json",
      siteBase: "https://www.watchstore.vn",
      pages: 3,
      maxItems: 80,
      minPrice: 350000,
      maxPrice: 10000000,
      defaultCategory: "Đồng Hồ & Phụ Kiện Nam",
      keywords: "đồng hồ chính hãng casio seiko citizen nam nữ đồng hồ đôi bạn trai bạn gái sếp bố",
      filter: (n) => n.includes("đồng hồ"),
      resolveCategory: (n) => {
        if (n.includes("đồng hồ đôi") || n.includes("cặp đôi")) return "Quà Valentine & Kỷ Niệm";
        if (n.includes("đồng hồ nữ") || (n.includes("nữ") && !n.includes("nam"))) return "Thời Trang Nữ";
        return "Đồng Hồ & Phụ Kiện Nam";
      },
    });

    // 4. Elmich — Gia dụng Châu Âu, bình giữ nhiệt, hộp cơm, nồi chiên
    totalSaved += await crawlShopifyOrSapo(conn, {
      platform: "Elmich",
      apiBase: "https://shop.elmich.vn/products.json",
      siteBase: "https://shop.elmich.vn",
      pathPrefix: "/",
      pages: 3,
      maxItems: 75,
      minPrice: 120000,
      maxPrice: 6000000,
      defaultCategory: "Quà Tân Gia & Gia Dụng",
      keywords: "gia dụng elmich bình giữ nhiệt hộp cơm nồi chiên ấm siêu tốc quà tân gia mẹ gia đình",
      resolveCategory: (n) => {
        if (n.includes("bình giữ nhiệt") || n.includes("ly giữ nhiệt") || n.includes("hộp cơm")) {
          return "Văn Phòng & Đời Sống";
        }
        return "Quà Tân Gia & Gia Dụng";
      },
    });

    // 5. Legendary — Hộp quà socola tươi, chocolate nghệ nhân
    totalSaved += await crawlWoo(conn, {
      platform: "Legendary",
      apiBase: "https://legendary.com.vn/wp-json/wc/store/v1/products",
      pages: 3,
      maxItems: 65,
      minPrice: 60000,
      maxPrice: 2500000,
      defaultCategory: "Quà Valentine & Kỷ Niệm",
      keywords: "socola chocolate hộp quà valentine 20/10 8/3 tết bạn gái người yêu ẩm thực ăn vặt",
      resolveCategory: (n) => {
        if (n.includes("tết")) return "Quà Tết & Sức Khỏe";
        if (n.includes("valentine") || n.includes("hộp quà") || n.includes("truffle") || n.includes("chocolate") || n.includes("socola")) {
          return "Quà Valentine & Kỷ Niệm";
        }
        return "Ẩm Thực & Ăn Vặt";
      },
    });

    // 6. GauTeddy — Gấu bông cao cấp Baby Three, Capybara, Mèo, Chó, Thỏ
    totalSaved += await crawlWoo(conn, {
      platform: "GauTeddy",
      apiBase: "https://gauteddy.vn/wp-json/wc/store/v1/products",
      pages: 3,
      maxItems: 75,
      minPrice: 65000,
      maxPrice: 1800000,
      defaultCategory: "Gấu Bông & Quà Cute",
      keywords: "gấu bông thú nhồi bông teddy capybara mèo chó thỏ baby three dễ thương bạn gái em gái bé gái",
    });

    // 7. Bitis — Giày thể thao Biti's Hunter (nam, nữ, trẻ em)
    totalSaved += await crawlShopifyOrSapo(conn, {
      platform: "Bitis",
      apiBase: "https://bitis.com.vn/collections/all/products.json",
      siteBase: "https://bitis.com.vn",
      pages: 3,
      maxItems: 70,
      minPrice: 180000,
      maxPrice: 2500000,
      defaultCategory: "Thể Thao & Sức Khỏe",
      keywords: "giày thể thao bitis hunter chạy bộ đi học thời trang nam nữ bé trai bé gái",
      filter: (n) => n.includes("giày") || n.includes("sandal") || n.includes("dép"),
      resolveCategory: (n) => {
        if (n.includes("bé trai") || n.includes("bé gái") || n.includes("trẻ em")) return "Đồ Dùng & Phụ Kiện Bé";
        if (n.includes("nữ")) return "Thời Trang Nữ";
        if (n.includes("nam")) return "Thời Trang Nam";
        return "Thể Thao & Sức Khỏe";
      },
    });

    // 8. 15 truy vấn Tiki Direct API cho các danh mục còn ít
    let consecutiveLimits = 0;
    let tikiTotal = 0;
    for (let i = 0; i < TIKI_SPARSE_TOPICS.length; i++) {
      const t = TIKI_SPARSE_TOPICS[i];
      if (consecutiveLimits >= 3) break;
      const data = await fetchJson(
        `https://tiki.vn/api/v2/products?limit=20&q=${encodeURIComponent(t.q)}`,
        9000
      );
      if (!data || !Array.isArray(data.data)) {
        consecutiveLimits++;
        await sleep(2200);
        continue;
      }
      consecutiveLimits = 0;

      const batch = [];
      for (const item of data.data) {
        if (!item?.name || !item?.price) continue;
        const price = Number(item.price);
        if (!Number.isFinite(price) || price < 45000 || price > 8000000) continue;
        const name = decodeEntities(item.name);
        const n = normalizeKeyword(name);
        if (STRICT_JUNK.test(n) || !t.must.test(n)) continue;
        let img = item.thumbnail_url || "";
        if (!img.startsWith("http") || img.includes("placeholder")) continue;
        img = img.replace("/cache/280x280/", "/cache/450x450/");
        const url = item.url_path ? `https://tiki.vn/${String(item.url_path).replace(/^\//, "")}` : "";
        if (!url) continue;

        const cls = classifyGiftProductByTitle(name, price, t.cat);
        if (!cls.valid) continue;

        batch.push({
          platform: "Tiki",
          name,
          price,
          image: img,
          url,
          category: cls.category,
          search_keyword: `${t.kw} | ${cls.tags || ""}`.trim(),
        });
      }
      const saved = await upsertBatch(conn, batch);
      tikiTotal += saved;
      totalSaved += saved;
      console.log(`  [${i + 1}/${TIKI_SPARSE_TOPICS.length}] Tiki "${t.q}" -> +${saved} verified items`);
      await sleep(1500);
    }

    const [[after]] = await conn.query("SELECT COUNT(*) AS cnt FROM scraped_products");
    console.log(`\n================================================`);
    console.log(`DONE! Processed ${totalSaved} premium brand & sparse items (Tiki: ${tikiTotal})`);
    console.log(`DB grew from ${before.cnt} -> ${after.cnt} products!`);
    console.log(`================================================`);
  } finally {
    conn.release();
    process.exit(0);
  }
}

run().catch((err) => {
  console.error("Fatal:", err);
  process.exit(1);
});
