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
const DRY_RUN = process.argv.includes("--dry-run");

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
  if (unique.length === 0 || DRY_RUN || !conn) return unique.length;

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
  /(voucher|phiếu quà|thẻ quà|phí ship|túi giấy|hộp rỗng|chỉ hộp|vỏ hộp|thay thế|phụ tùng|linh kiện|dây cáp|cáp âm thanh|cable|jack |adapter|bộ chuyển đổi|dây tín hiệu|cáp tín hiệu|cáp micro|vệ sinh giày|lót giày|dây giày|bán sỉ|số lượng lớn|set 50|set 100|miếng lót|ốp lưng|cường lực)/i;

async function crawlShopify(conn, cfg) {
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
        rawPrice < (cfg.minPrice || 50000) ||
        rawPrice > (cfg.maxPrice || 12000000)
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
    await sleep(300);
  }
  const saved = await upsertBatch(conn, rows);
  console.log(`✅ ${cfg.platform.padEnd(14)} | ${DRY_RUN ? "Verified" : "Saved"} ${saved} items`);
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
        rawPrice < (cfg.minPrice || 50000) ||
        rawPrice > (cfg.maxPrice || 15000000)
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
    await sleep(300);
  }
  const saved = await upsertBatch(conn, rows);
  console.log(`✅ ${cfg.platform.padEnd(14)} | ${DRY_RUN ? "Verified" : "Saved"} ${saved} items`);
  return saved;
}

const TIKI_INSTRUMENT_AND_HOBBY_TOPICS = [
  // CHƠI ĐÀN & NHẠC CỤ (10 truy vấn đa dạng kiểu đàn & phụ kiện chơi đàn!)
  { q: "đàn guitar acoustic gỗ cho người mới tập chơi", cat: "Âm Nhạc & Nhạc Cụ", kw: "đàn guitar acoustic chơi đàn nhạc cụ em trai bạn trai", must: /(guitar|ghi ta)/ },
  { q: "đàn ukulele gỗ soprano concert cho người mới", cat: "Âm Nhạc & Nhạc Cụ", kw: "đàn ukulele chơi đàn nhạc cụ dễ thương", must: /(ukulele)/ },
  { q: "đàn kalimba 17 phím gỗ tự nhiên cao cấp", cat: "Âm Nhạc & Nhạc Cụ", kw: "đàn kalimba chơi đàn nhạc cụ thư giãn", must: /(kalimba)/ },
  { q: "đàn organ điện tử 61 phím piano cho bé người mới", cat: "Âm Nhạc & Nhạc Cụ", kw: "đàn organ đàn piano điện tử chơi đàn", must: /(organ|piano|melodion)/ },
  { q: "kèn harmonica 10 lỗ 24 lỗ chính hãng", cat: "Âm Nhạc & Nhạc Cụ", kw: "kèn harmonica nhạc cụ chơi đàn", must: /(harmonica)/ },
  { q: "đàn violin gỗ 4/4 cho người mới học", cat: "Âm Nhạc & Nhạc Cụ", kw: "đàn violin nhạc cụ cổ điển", must: /(violin)/ },
  { q: "trống cajon gỗ biểu diễn acoustic", cat: "Âm Nhạc & Nhạc Cụ", kw: "trống cajon nhạc cụ đánh trống", must: /(cajon|trống)/ },
  { q: "sáo trúc biểu diễn tone đô c5 cho người mới", cat: "Âm Nhạc & Nhạc Cụ", kw: "sáo trúc sáo recorder nhạc cụ thổi sáo", must: /(sáo trúc|sáo recorder|sáo tiêu)/ },
  { q: "capo kẹp đàn guitar máy lên dây tuner", cat: "Âm Nhạc & Nhạc Cụ", kw: "capo máy lên dây tuner phụ kiện guitar chơi đàn", must: /(capo|tuner|lên dây)/ },
  { q: "bao đàn guitar giá đỡ đàn guitar chữ a", cat: "Âm Nhạc & Nhạc Cụ", kw: "bao đàn giá đỡ đàn guitar phụ kiện chơi đàn", must: /(bao đàn|giá đỡ đàn|chân đàn)/ },

  // THỂ THAO ĐA MÔN (Bóng đá, Bóng rổ, Bóng bàn, Trượt ván, Patin, Boxing)
  { q: "quả bóng đá động lực tiêu chuẩn thi đấu", cat: "Thể Thao & Sức Khỏe", kw: "bóng đá đá bóng thể thao em trai bạn trai", must: /(bóng đá|banh)/ },
  { q: "quả bóng rổ da pu tiêu chuẩn số 7", cat: "Thể Thao & Sức Khỏe", kw: "bóng rổ chơi bóng thể thao nam", must: /(bóng rổ)/ },
  { q: "vợt bóng bàn đôi chính hãng kèm bóng", cat: "Thể Thao & Sức Khỏe", kw: "vợt bóng bàn thể thao giải trí", must: /(bóng bàn)/ },
  { q: "ván trượt skateboard gỗ phong cho người mới", cat: "Thể Thao & Sức Khỏe", kw: "ván trượt skateboard trượt ván em trai bạn trai", must: /(ván trượt|skateboard)/ },
  { q: "giày trượt patin thể thao chính hãng", cat: "Thể Thao & Sức Khỏe", kw: "giày patin trượt patin thể thao", must: /(patin)/ },
  { q: "găng tay đấm bốc boxing tập luyện", cat: "Thể Thao & Sức Khỏe", kw: "găng tay boxing võ thuật tập gym nam", must: /(boxing|đấm bốc)/ },
];

async function run() {
  let conn = null;
  let beforeCount = 0;
  if (!DRY_RUN) {
    conn = await pool.getConnection();
    const [[before]] = await conn.query("SELECT COUNT(*) AS cnt FROM scraped_products");
    beforeCount = before.cnt;
    console.log(`=== INSTRUMENT & HOBBY EXPANSION CRAWLER START (Current DB: ${beforeCount}) ===`);
  } else {
    console.log(`=== INSTRUMENT & HOBBY EXPANSION CRAWLER [DRY-RUN VERIFICATION] ===`);
  }

  try {
    let totalSaved = 0;

    // 1. SweeLee Vietnam — Nhạc cụ chính hãng (Guitar, Ukulele, Piano, Drum, Capo, Tuner)
    totalSaved += await crawlShopify(conn, {
      platform: "SweeLee",
      apiBase: "https://www.sweelee.com.vn/products.json",
      siteBase: "https://www.sweelee.com.vn",
      pages: 4,
      maxItems: 80,
      minPrice: 90000,
      maxPrice: 12000000,
      defaultCategory: "Âm Nhạc & Nhạc Cụ",
      keywords: "nhạc cụ chơi đàn guitar ukulele piano kalimba harmonica trống cajon capo tuner sweelee",
      filter: (n) =>
        /(guitar|ukulele|piano|keyboard|kalimba|harmonica|violin|drum|cajon|capo|tuner|metronome|stand|bag|strap|amp|synthesizer|midi|đàn)/.test(n) &&
        !/(cable|cáp|wire|string set|pick pack)/.test(n),
    });

    // 2. Pianofingers — Đàn Piano, Organ, Guitar, Ukulele chính hãng
    totalSaved += await crawlWoo(conn, {
      platform: "Pianofingers",
      apiBase: "https://pianofingers.vn/wp-json/wc/store/v1/products",
      pages: 3,
      maxItems: 70,
      minPrice: 150000,
      maxPrice: 15000000,
      defaultCategory: "Âm Nhạc & Nhạc Cụ",
      keywords: "đàn piano đàn organ đàn guitar đàn ukulele nhạc cụ chơi đàn pianofingers",
      filter: (n) => /(đàn|piano|organ|guitar|ukulele|kalimba|violin|trống|nhạc cụ|capo|tuner|bao đàn|chân đàn)/.test(n),
    });

    // 3. Li-Ning Vietnam — Cầu lông, Pickleball, Bóng rổ, Chạy bộ chính hãng
    totalSaved += await crawlShopify(conn, {
      platform: "LiNing",
      apiBase: "https://lining.com.vn/collections/all/products.json",
      siteBase: "https://lining.com.vn",
      pages: 3,
      maxItems: 70,
      minPrice: 150000,
      maxPrice: 6000000,
      defaultCategory: "Thể Thao & Sức Khỏe",
      keywords: "thể thao cầu lông pickleball bóng rổ chạy bộ giày thể thao vợt lining",
    });

    // 4. Supersports Vietnam — Thể thao chính hãng (Adidas, Nike, Under Armour)
    totalSaved += await crawlShopify(conn, {
      platform: "Supersports",
      apiBase: "https://supersports.com.vn/collections/all/products.json",
      siteBase: "https://supersports.com.vn",
      pages: 3,
      maxItems: 70,
      minPrice: 180000,
      maxPrice: 6000000,
      defaultCategory: "Thể Thao & Sức Khỏe",
      keywords: "thể thao chạy bộ bóng đá tập gym adidas nike under armour supersports",
    });

    // 5. 16 truy vấn Tiki Direct API cho nhạc cụ & thể thao đa môn
    let tikiTotal = 0;
    let consecutiveLimits = 0;
    const topicsToRun = DRY_RUN ? TIKI_INSTRUMENT_AND_HOBBY_TOPICS.slice(0, 6) : TIKI_INSTRUMENT_AND_HOBBY_TOPICS;
    for (let i = 0; i < topicsToRun.length; i++) {
      const t = topicsToRun[i];
      if (consecutiveLimits >= 3) break;
      const data = await fetchJson(
        `https://tiki.vn/api/v2/products?limit=20&q=${encodeURIComponent(t.q)}`,
        9000
      );
      if (!data || !Array.isArray(data.data)) {
        consecutiveLimits++;
        await sleep(2000);
        continue;
      }
      consecutiveLimits = 0;

      const batch = [];
      for (const item of data.data) {
        if (!item?.name || !item?.price) continue;
        const price = Number(item.price);
        if (!Number.isFinite(price) || price < 45000 || price > 10000000) continue;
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
      console.log(`  [${i + 1}/${topicsToRun.length}] Tiki "${t.q}" -> +${saved} verified items`);
      await sleep(DRY_RUN ? 500 : 1450);
    }

    if (!DRY_RUN && conn) {
      const [[after]] = await conn.query("SELECT COUNT(*) AS cnt FROM scraped_products");
      console.log(`\n================================================`);
      console.log(`DONE! Processed ${totalSaved} instrument & hobby items (Tiki: ${tikiTotal})`);
      console.log(`DB grew from ${beforeCount} -> ${after.cnt} products!`);
      console.log(`================================================`);
    } else {
      console.log(`\n[DRY-RUN OK] Verified ${totalSaved} instrument & hobby items ready to insert!`);
    }
  } finally {
    if (conn) conn.release();
    process.exit(0);
  }
}

run().catch((err) => {
  console.error("Fatal:", err);
  process.exit(1);
});
