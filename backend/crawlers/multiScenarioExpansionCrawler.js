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
    .replace(/&amp;/g, "&")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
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

function createProductKey(platform, url, name) {
  const p = normalizeKeyword(platform || "store");
  const u = String(url || "").trim();
  const n = normalizeKeyword(name || "");
  return (u ? `${p}|${u}` : `${p}|${n}`).slice(0, 490);
}

async function upsertBatch(conn, rows) {
  if (!rows || rows.length === 0) return 0;
  const dedup = new Map();
  for (const r of rows) {
    if (!r.name || !r.image || !r.url || !r.price || r.price < 25000 || r.price > 15000000) {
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
      91,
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

const JUNK_GLOBAL =
  /(test subscription|voucher|phiếu quà tặng|thẻ quà tặng|phí ship|phí vận chuyển|túi giấy|túi đựng quà không kèm|hộp rỗng|phụ kiện thay thế|dây sạc lẻ|cáp sạc lẻ|ngòi bút lẻ|ruột bút lẻ|bông lọc|mùn cưa|cát vệ sinh|thuốc nhỏ|dầu gội trị|đáp lễ cưới set 50|set 50-100|số lượng lớn|bán sỉ|combo 100|combo 50)/;

// =====================================================
// 1. 11 CỬA HÀNG CHUYÊN BIỆT CHÍNH HÃNG TẠI VIỆT NAM
// =====================================================

async function crawlShopifyOrHaravan(conn, cfg) {
  const rows = [];
  for (let page = 1; page <= cfg.pages; page++) {
    const data = await fetchJson(`${cfg.apiBase}?limit=50&page=${page}`);
    const list = data?.products || [];
    if (list.length === 0) break;

    for (const item of list) {
      const name = decodeEntities(item.title || item.name || "");
      const n = normalizeKeyword(name);
      if (!name || name.length < 5 || JUNK_GLOBAL.test(n)) continue;
      if (cfg.filter && !cfg.filter(n, item)) continue;

      const rawPrice = Number(item.variants?.[0]?.price || item.price || 0);
      if (!Number.isFinite(rawPrice) || rawPrice < (cfg.minPrice || 35000) || rawPrice > (cfg.maxPrice || 6000000)) {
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
  console.log(`✅ ${cfg.platform.padEnd(16)} | Saved ${saved} verified items`);
  return saved;
}

async function crawlWooStore(conn, cfg) {
  const rows = [];
  for (let page = 1; page <= cfg.pages; page++) {
    const data = await fetchJson(`${cfg.apiBase}?per_page=50&page=${page}`);
    const list = Array.isArray(data) ? data : [];
    if (list.length === 0) break;

    for (const item of list) {
      const name = decodeEntities(item.name || "");
      const n = normalizeKeyword(name);
      if (!name || name.length < 5 || JUNK_GLOBAL.test(n)) continue;
      if (cfg.filter && !cfg.filter(n, item)) continue;

      const minor = Number(item.prices?.currency_minor_unit ?? 0);
      const rawPrice = Number(item.prices?.price || 0) / Math.pow(10, minor);
      if (!Number.isFinite(rawPrice) || rawPrice < (cfg.minPrice || 35000) || rawPrice > (cfg.maxPrice || 6000000)) {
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
  console.log(`✅ ${cfg.platform.padEnd(16)} | Saved ${saved} verified items`);
  return saved;
}

// =====================================================
// 2. 35 TRUY VẤN TIKI DIRECT API BÙ ĐỦ MỌI DANH MỤC MỎNG
// =====================================================

const TIKI_SCENARIO_TOPICS = [
  // Khoa Học & Khám Phá (0 -> 40+)
  { q: "kính thiên văn ngắm sao cho học sinh", cat: "Khoa Học & Khám Phá", kw: "kính thiên văn ngắm sao khoa học vũ trụ", must: /(kính thiên văn|thiên văn)/ },
  { q: "quả địa cầu phát sáng đèn ngủ", cat: "Khoa Học & Khám Phá", kw: "quả địa cầu phát sáng khoa học địa lý", must: /(địa cầu|quả cầu địa lý)/ },
  { q: "kính hiển vi cho học sinh sinh học", cat: "Khoa Học & Khám Phá", kw: "kính hiển vi khoa học stem học sinh", must: /(kính hiển vi)/ },
  { q: "con lắc newton để bàn làm việc", cat: "Khoa Học & Khám Phá", kw: "con lắc newton khoa học vật lý để bàn", must: /(con lắc|newton)/ },
  { q: "đồng hồ cát từ tính để bàn đẹp", cat: "Khoa Học & Khám Phá", kw: "đồng hồ cát từ tính khoa học decor", must: /(đồng hồ cát)/ },

  // Quà Tốt Nghiệp (1 -> 35+)
  { q: "gấu bông tốt nghiệp cử nhân quà tặng", cat: "Quà Tốt Nghiệp", kw: "gấu bông tốt nghiệp cử nhân ra trường", must: /(tốt nghiệp|cử nhân)/ },
  { q: "hoa hướng dương len móc tốt nghiệp", cat: "Quà Tốt Nghiệp", kw: "hoa hướng dương tốt nghiệp lễ ra trường", must: /(hướng dương|tốt nghiệp)/ },
  { q: "bó hoa hướng dương sáp quà tốt nghiệp", cat: "Quà Tốt Nghiệp", kw: "bó hoa hướng dương quà tốt nghiệp", must: /(hướng dương)/ },

  // Quà 20/10 & 8/3 + Hoa & Quà Lãng Mạn (2 & 10 -> 55+)
  { q: "set quà tặng bạn gái 20/10 8/3 hộp quà", cat: "Quà 20/10 & 8/3", kw: "set quà tặng 20/10 8/3 hộp quà bạn gái mẹ cô giáo", must: /(set quà|hộp quà|quà tặng)/ },
  { q: "bó hoa hồng sáp hộp quà cao cấp", cat: "Hoa & Quà Lãng Mạn", kw: "hoa hồng sáp bó hoa hộp quà lãng mạn", must: /(hoa sáp|hoa hồng|bó hoa|hộp hoa)/ },
  { q: "hoa hồng mạ vàng hộp quà tặng", cat: "Hoa & Quà Lãng Mạn", kw: "hoa hồng mạ vàng quà tặng 20/10 8/3 valentine", must: /(hoa hồng|mạ vàng)/ },
  { q: "bó hoa len handmade quà tặng dễ thương", cat: "Hoa & Quà Lãng Mạn", kw: "hoa len bó hoa handmade lãng mạn sinh nhật", must: /(hoa len|bó hoa)/ },

  // Lễ Hội & Sự Kiện (Trung thu / 1-6)
  { q: "đèn lồng trung thu gỗ phát sáng cho bé", cat: "Lễ Hội & Sự Kiện", kw: "đèn lồng trung thu thiếu nhi 1/6", must: /(đèn lồng|lồng đèn)/ },
  { q: "lồng đèn trung thu thỏ cá chép cho bé", cat: "Lễ Hội & Sự Kiện", kw: "lồng đèn trung thu dễ thương", must: /(đèn lồng|lồng đèn)/ },

  // Chăm Sóc Sức Khỏe (bạn gái / vợ)
  { q: "túi chườm ấm bụng kinh dễ thương", cat: "Chăm Sóc Sức Khỏe", kw: "túi chườm ấm bụng bạn gái vợ chăm sóc sức khỏe", must: /(túi chườm|chườm ấm|sưởi ấm)/ },
  { q: "đai chườm ấm bụng massage cho nữ", cat: "Chăm Sóc Sức Khỏe", kw: "đai chườm ấm bụng massage nữ bạn gái", must: /(đai chườm|chườm ấm|sưởi ấm bụng)/ },

  // Du Lịch & Đời Sống
  { q: "gối cổ chữ u cao su non du lịch", cat: "Du Lịch & Đời Sống", kw: "gối cổ chữ u du lịch văn phòng", must: /(gối cổ|chữ u)/ },
  { q: "túi đựng mỹ phẩm du lịch chống nước", cat: "Du Lịch & Đời Sống", kw: "túi đựng mỹ phẩm du lịch tiện ích", must: /(túi đựng mỹ phẩm|túi mỹ phẩm)/ },

  // Quà Tết & Sức Khỏe
  { q: "hộp quà hạt dinh dưỡng macca óc chó biếu tết", cat: "Quà Tết & Sức Khỏe", kw: "hộp quà tết hạt dinh dưỡng macca óc chó biếu bố mẹ sếp", must: /(hạt dinh dưỡng|macca|óc chó|quà tết|hộp quà)/ },
  { q: "giỏ quà tết hộp quà tết cao cấp sang trọng", cat: "Quà Tết & Sức Khỏe", kw: "giỏ quà tết hộp quà tết cao cấp", must: /(quà tết|hộp quà tết|giỏ quà tết)/ },

  // Quà Lưu Niệm & Kỷ Niệm
  { q: "hộp nhạc gỗ cổ điển phát nhạc quà tặng", cat: "Quà Lưu Niệm & Kỷ Niệm", kw: "hộp nhạc gỗ quà lưu niệm kỷ niệm sinh nhật", must: /(hộp nhạc|music box)/ },
  { q: "khung ảnh gỗ để bàn kỷ niệm đẹp", cat: "Quà Lưu Niệm & Kỷ Niệm", kw: "khung ảnh để bàn kỷ niệm lưu niệm", must: /(khung ảnh|khung hình)/ },
  { q: "album ảnh kỷ niệm dán ảnh handmade", cat: "Quà Lưu Niệm & Kỷ Niệm", kw: "album ảnh kỷ niệm lưu niệm đôi tình nhân", must: /(album ảnh|album hình|sổ dán ảnh)/ },

  // Công Nghệ & Thể Thao (Smartwatch / Smartband)
  { q: "đồng hồ thông minh smartwatch thể thao chính hãng", cat: "Công Nghệ & Thể Thao", kw: "đồng hồ thông minh smartwatch thể thao", must: /(đồng hồ thông minh|smartwatch|smart watch)/ },
  { q: "vòng đeo tay thông minh đo nhịp tim thể thao", cat: "Công Nghệ & Thể Thao", kw: "vòng đeo tay thông minh smartband thể thao", must: /(vòng đeo tay thông minh|mi band|smartband|smart band)/ },

  // Công Nghệ & Nhiếp Ảnh
  { q: "máy ảnh chụp lấy liền fujifilm instax mini", cat: "Công Nghệ & Nhiếp Ảnh", kw: "máy ảnh chụp lấy liền instax nhiếp ảnh du lịch", must: /(máy ảnh|instax|chụp lấy liền)/ },
  { q: "chân máy ảnh tripod gậy chụp ảnh bluetooth", cat: "Công Nghệ & Nhiếp Ảnh", kw: "tripod gậy chụp ảnh nhiếp ảnh du lịch", must: /(tripod|chân máy ảnh|gậy chụp ảnh)/ },

  // Công Nghệ & Giải Trí
  { q: "máy chiếu mini kết nối điện thoại xem phim", cat: "Công Nghệ & Giải Trí", kw: "máy chiếu mini xem phim giải trí rạp phim tại nhà", must: /(máy chiếu|projector)/ },
  { q: "micro karaoke bluetooth kèm loa mini", cat: "Công Nghệ & Giải Trí", kw: "micro karaoke bluetooth hát giải trí", must: /(micro karaoke|mic karaoke|loa karaoke)/ },

  // Gia Dụng & Trà Đạo
  { q: "bộ ấm chén pha trà gốm sứ bát tràng hộp quà", cat: "Gia Dụng & Trà Đạo", kw: "bộ ấm chén trà gốm sứ bát tràng tân gia bố ông sếp", must: /(ấm chén|bộ trà|ấm pha trà|ấm tử sa)/ },
  { q: "ấm pha trà tử sa khay trà gỗ đẹp", cat: "Gia Dụng & Trà Đạo", kw: "ấm trà tử sa khay trà trà đạo", must: /(ấm trà|ấm tử sa|khay trà|bộ trà)/ },

  // Quà Valentine & Kỷ Niệm
  { q: "hộp quà socola tươi valentine ferrero", cat: "Quà Valentine & Kỷ Niệm", kw: "socola valentine hộp quà tình nhân bạn gái", must: /(socola|chocolate|ferrero)/ },
  { q: "nhẫn đôi vòng tay đôi bạc cặp đôi", cat: "Quà Valentine & Kỷ Niệm", kw: "nhẫn đôi vòng tay đôi cặp đôi kỷ niệm valentine", must: /(nhẫn đôi|vòng tay đôi|lắc tay đôi|cặp đôi)/ },

  // Chăm Sóc Nam Giới & Nước Hoa Nam
  { q: "máy cạo râu điện nam chính hãng philips flyco", cat: "Chăm Sóc Nam Giới", kw: "máy cạo râu điện nam bạn trai bố chồng", must: /(máy cạo râu)/ },
  { q: "nước hoa nam chính hãng thơm lâu hộp quà", cat: "Nước Hoa Nam", kw: "nước hoa nam lịch lãm bạn trai chồng", must: /(nước hoa)/ },
];

async function run() {
  const conn = await pool.getConnection();
  try {
    const [[before]] = await conn.query("SELECT COUNT(*) AS cnt FROM scraped_products");
    console.log(`=== MULTI-SCENARIO DIVERSITY CRAWLER START (Current DB: ${before.cnt}) ===`);

    let totalSaved = 0;

    // 1. HenyGarden — Nến thơm, tinh dầu, set quà 20/10, 8/3, Valentine, Giáng sinh
    totalSaved += await crawlShopifyOrHaravan(conn, {
      platform: "HenyGarden",
      apiBase: "https://henygarden.com/collections/all/products.json",
      siteBase: "https://henygarden.com",
      pages: 4,
      maxItems: 80,
      defaultCategory: "Nến Thơm & Thư Giãn",
      keywords: "nến thơm tinh dầu set quà tặng bạn gái mẹ cô giáo 20/10 8/3 valentine sinh nhật",
      resolveCategory: (n) => {
        if (n.includes("20/10") || n.includes("8/3") || n.includes("20/11") || n.includes("set quà")) return "Quà 20/10 & 8/3";
        if (n.includes("giáng sinh") || n.includes("noel")) return "Quà Giáng Sinh & Lưu Niệm";
        if (n.includes("valentine")) return "Quà Valentine & Kỷ Niệm";
        return "Nến Thơm & Thư Giãn";
      },
    });

    // 2. HimalayaVN — Nến thơm cao cấp, tinh dầu, quà tặng sang trọng
    totalSaved += await crawlShopifyOrHaravan(conn, {
      platform: "HimalayaVN",
      apiBase: "https://himalaya-vn.com/collections/all/products.json",
      siteBase: "https://himalaya-vn.com",
      pages: 3,
      maxItems: 65,
      defaultCategory: "Nến Thơm & Thư Giãn",
      keywords: "nến thơm tinh dầu khuếch tán xịt thơm quà tặng sang trọng bạn gái mẹ sếp tân gia",
    });

    // 3. FirstSight — Set quà Tết, Set quà 20/10 & 8/3, Quà Sếp/Doanh nghiệp, Nến thơm
    totalSaved += await crawlWooStore(conn, {
      platform: "FirstSight",
      apiBase: "https://firstsight.vn/wp-json/wc/store/v1/products",
      pages: 3,
      maxItems: 75,
      defaultCategory: "Quà 20/10 & 8/3",
      keywords: "set quà hộp quà tặng 20/10 8/3 tết doanh nghiệp sếp đối tác bạn gái mẹ",
      resolveCategory: (n) => {
        if (n.includes("tết") || n.includes("ngũ phúc") || n.includes("an khang")) return "Quà Tết & Sức Khỏe";
        if (n.includes("tốt nghiệp")) return "Quà Tốt Nghiệp";
        if (n.includes("nến thơm") || n.includes("tinh dầu")) return "Nến Thơm & Thư Giãn";
        if (n.includes("bút ký") || n.includes("sổ tay") || n.includes("doanh nghiệp")) return "Quà Công Sở & Tri Ân";
        return "Quà 20/10 & 8/3";
      },
    });

    // 4. VuaDoCau — Câu cá & Ngoài trời (1 -> 70+!)
    totalSaved += await crawlWooStore(conn, {
      platform: "VuaDoCau",
      apiBase: "https://vuadocau.com/wp-json/wc/store/v1/products",
      pages: 4,
      maxItems: 75,
      minPrice: 40000,
      defaultCategory: "Câu Cá & Ngoài Trời",
      keywords: "câu cá cần câu máy câu mồi câu phụ kiện câu cá ngoài trời bố ông bạn trai anh trai",
      filter: (n) =>
        /(cần câu|máy câu|ghế câu|hộp đựng|phao|lưỡi câu|dây câu|mồi câu|túi đựng cần|rộng cá|vợt cá|thùng câu|ô câu)/.test(n),
    });

    // 5. Leonardo — Ví da, túi xách, thắt lưng, phụ kiện da cao cấp
    totalSaved += await crawlShopifyOrHaravan(conn, {
      platform: "Leonardo",
      apiBase: "https://leonardo.vn/products.json",
      siteBase: "https://leonardo.vn",
      pages: 3,
      maxItems: 70,
      defaultCategory: "Phụ Kiện Nam",
      keywords: "ví da bò túi xách thắt lưng balo phụ kiện thời trang leonardo bạn trai chồng bạn gái",
      resolveCategory: (n) => {
        if (n.includes("nữ") || n.includes("túi đeo chéo nữ") || n.includes("ví nữ")) return "Thời Trang Nữ";
        if (n.includes("balo") || n.includes("du lịch")) return "Du Lịch & Đời Sống";
        return "Phụ Kiện Nam";
      },
    });

    // 6. Gubag — Balo laptop, túi du lịch, túi chống sốc, giá đỡ laptop
    totalSaved += await crawlWooStore(conn, {
      platform: "Gubag",
      apiBase: "https://gubag.vn/wp-json/wc/store/v1/products",
      pages: 3,
      maxItems: 75,
      defaultCategory: "Du Lịch & Đời Sống",
      keywords: "balo laptop túi du lịch túi chống sốc giá đỡ laptop phụ kiện công nghệ văn phòng đi học",
      resolveCategory: (n) => {
        if (n.includes("giá đỡ") || n.includes("chống sốc") || n.includes("túi đựng phụ kiện")) return "Công Nghệ & Phụ Kiện";
        if (n.includes("du lịch") || n.includes("túi trống") || n.includes("mỹ phẩm")) return "Du Lịch & Đời Sống";
        return "Thời Trang & Phụ Kiện";
      },
    });

    // 7. GoodFit — Thể thao, yoga, gym, chạy bộ, đạp xe, bảo vệ khớp
    totalSaved += await crawlWooStore(conn, {
      platform: "GoodFit",
      apiBase: "https://goodfit.vn/wp-json/wc/store/v1/products",
      pages: 3,
      maxItems: 65,
      defaultCategory: "Thể Thao & Sức Khỏe",
      keywords: "thể thao tập gym chạy bộ yoga đạp xe dây nhảy kháng lực sức khỏe bạn trai bạn gái",
    });

    // 8. Helios — Trang sức bạc thủ công (nhẫn, dây chuyền, vòng tay, khuyên tai)
    totalSaved += await crawlShopifyOrHaravan(conn, {
      platform: "Helios",
      apiBase: "https://helios.vn/products.json",
      siteBase: "https://helios.vn",
      pages: 3,
      maxItems: 60,
      defaultCategory: "Trang Sức & Phụ Kiện Nữ",
      keywords: "trang sức bạc nhẫn bạc dây chuyền vòng tay khuyên tai thủ công helios nam nữ",
      resolveCategory: (n) => {
        if (n.includes("nhẫn đôi") || n.includes("vòng đôi")) return "Quà Valentine & Kỷ Niệm";
        if (n.includes("nam") || n.includes("men")) return "Phụ Kiện Nam";
        return "Trang Sức & Phụ Kiện Nữ";
      },
    });

    // 9. NhaNam — Sách văn học, tiểu thuyết, tâm lý, nghệ thuật
    totalSaved += await crawlShopifyOrHaravan(conn, {
      platform: "NhaNam",
      apiBase: "https://nhanam.vn/products.json",
      siteBase: "https://nhanam.vn",
      pathPrefix: "/",
      pages: 3,
      maxItems: 75,
      minPrice: 45000,
      defaultCategory: "Sách & Tri Thức",
      keywords: "sách nhã nam văn học tiểu thuyết tâm lý đọc sách tri thức bạn bè bạn gái thầy cô",
    });

    // 10. AlphaBooks — Sách kinh doanh, kỹ năng, khoa học, phát triển bản thân
    totalSaved += await crawlShopifyOrHaravan(conn, {
      platform: "AlphaBooks",
      apiBase: "https://alphabooks.vn/products.json",
      siteBase: "https://alphabooks.vn",
      pathPrefix: "/",
      pages: 3,
      maxItems: 65,
      minPrice: 50000,
      defaultCategory: "Sách & Tri Thức",
      keywords: "sách alphabooks kinh doanh kỹ năng lãnh đạo tư duy khoa học bạn trai sếp đồng nghiệp",
    });

    // 11. NXBKimDong — Sách & Truyện Thiếu Nhi (16 -> 85+!)
    totalSaved += await crawlShopifyOrHaravan(conn, {
      platform: "NXBKimDong",
      apiBase: "https://nxbkimdong.com.vn/products.json",
      siteBase: "https://nxbkimdong.com.vn",
      pathPrefix: "/",
      pages: 4,
      maxItems: 80,
      minPrice: 25000,
      defaultCategory: "Sách & Truyện Thiếu Nhi",
      keywords: "sách thiếu nhi truyện tranh truyện cổ tích ehon kim đồng cho bé gái bé trai học sinh 1/6",
    });

    // 12. 35 truy vấn Tiki Direct API có kiểm duyệt chặt mustMatch
    let consecutiveRateLimits = 0;
    let tikiTotal = 0;
    for (let i = 0; i < TIKI_SCENARIO_TOPICS.length; i++) {
      const t = TIKI_SCENARIO_TOPICS[i];
      if (consecutiveRateLimits >= 3) {
        console.log("⚠️ Tiki rate-limit detected, stopping Tiki phase politely.");
        break;
      }

      const data = await fetchJson(
        `https://tiki.vn/api/v2/products?limit=20&q=${encodeURIComponent(t.q)}`,
        9000
      );
      if (!data || !Array.isArray(data.data)) {
        consecutiveRateLimits++;
        await sleep(2500);
        continue;
      }
      consecutiveRateLimits = 0;

      const batch = [];
      for (const item of data.data) {
        if (!item?.name || !item?.price) continue;
        const price = Number(item.price);
        if (!Number.isFinite(price) || price < 30000 || price > 12000000) continue;
        const name = decodeEntities(item.name);
        const n = normalizeKeyword(name);
        if (JUNK_GLOBAL.test(n) || !t.must.test(n)) continue;

        let img = item.thumbnail_url || "";
        if (!img.startsWith("http") || img.includes("placeholder")) continue;
        img = img.replace("/cache/280x280/", "/cache/450x450/");
        const url = item.url_path
          ? `https://tiki.vn/${String(item.url_path).replace(/^\//, "")}`
          : "";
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
      console.log(`  [${i + 1}/${TIKI_SCENARIO_TOPICS.length}] Tiki "${t.q}" -> +${saved} verified items`);
      await sleep(1550);
    }

    const [[after]] = await conn.query("SELECT COUNT(*) AS cnt FROM scraped_products");
    console.log(`\n================================================`);
    console.log(`DONE! Processed ${totalSaved} multi-scenario gifts (Tiki: ${tikiTotal})`);
    console.log(`DB grew from ${before.cnt} -> ${after.cnt} products!`);
    console.log(`================================================`);
  } finally {
    conn.release();
    process.exit(0);
  }
}

run().catch((err) => {
  console.error("Crawler fatal error:", err);
  process.exit(1);
});
