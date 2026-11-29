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
    if (!r.name || !r.image || !r.url || !r.price || r.price < 35000 || r.price > 12000000) {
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
      `Quà tặng văn hóa & đặc sản Việt Nam thuộc nhóm ${r.category}`,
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
  /(voucher|phiếu quà|thẻ quà|phí ship|túi giấy|hộp rỗng|vỏ hộp|thay thế|bán sỉ|số lượng lớn|set 50|set 100|ốp lưng|cường lực|băng keo)/i;

// 14 chủ đề quà tặng văn hóa, lưu niệm Việt Nam, dân tộc vùng cao & tặng khách quốc tế (Nhật/Hàn/Âu-Mỹ/Trung)
const TIKI_CULTURAL_TOPICS = [
  { q: "khăn lụa tơ tằm việt nam hộp quà tặng", cat: "Thời Trang & Quà Mẹ", kw: "khăn lụa tơ tằm việt nam quà tặng người nước ngoài nhật hàn người tày", must: /(khăn lụa|tơ tằm|khăn choàng)/ },
  { q: "túi thổ cẩm khăn thổ cẩm thủ công tây bắc", cat: "Quà Lưu Niệm & Kỷ Niệm", kw: "thổ cẩm thủ công người tày vùng cao tây bắc lưu niệm việt nam", must: /(thổ cẩm)/ },
  { q: "tranh gạo nghệ thuật quà lưu niệm việt nam", cat: "Quà Lưu Niệm & Kỷ Niệm", kw: "tranh gạo nghệ thuật quà lưu niệm việt nam người nước ngoài nhật hàn", must: /(tranh gạo)/ },
  { q: "tranh đông hồ tranh sơn mài lưu niệm việt nam", cat: "Quà Lưu Niệm & Kỷ Niệm", kw: "tranh đông hồ sơn mài quà lưu niệm việt nam người nước ngoài", must: /(đông hồ|sơn mài)/ },
  { q: "phin pha cà phê việt nam cao cấp hộp quà", cat: "Văn Phòng & Cafe", kw: "phin cà phê việt nam hộp quà người nước ngoài nhật hàn sài gòn", must: /(phin|cà phê)/ },
  { q: "hộp quà cà phê đặc sản tây nguyên việt nam", cat: "Văn Phòng & Cafe", kw: "cà phê đặc sản tây nguyên việt nam quà tặng người nước ngoài hàn quốc nhật bản", must: /(cà phê|coffee)/ },
  { q: "trà sen tây hồ trà shan tuyết hộp quà biếu", cat: "Trà & Sức Khỏe", kw: "trà sen tây hồ trà shan tuyết quà tặng người nhật hàn trung quốc miền bắc", must: /(trà sen|shan tuyết|trà ô long|hộp trà|trà )/ },
  { q: "hộp quà hạt điều bình phước hạt macca tây nguyên", cat: "Quà Tết & Sức Khỏe", kw: "hạt điều hạt macca đặc sản việt nam quà tặng người hàn quốc nước ngoài", must: /(hạt điều|macca|hạt dinh dưỡng)/ },
  { q: "vòng tay bạc s925 dây chuyền bạc bình an", cat: "Trang Sức & Phụ Kiện Nữ", kw: "vòng tay bạc dây chuyền bạc s925 bình an người tày vùng cao miền núi", must: /(bạc|s925)/ },
  { q: "đèn lồng hội an lụa truyền thống trang trí", cat: "Quà Lưu Niệm & Kỷ Niệm", kw: "đèn lồng hội an lưu niệm việt nam miền trung người nước ngoài", must: /(đèn lồng|lồng đèn)/ },
  { q: "quạt lụa gấp thủ công quà lưu niệm việt nam", cat: "Quà Lưu Niệm & Kỷ Niệm", kw: "quạt lụa thủ công lưu niệm việt nam người nhật hàn nước ngoài", must: /(quạt lụa|quạt xếp|quạt gỗ)/ },
  { q: "nón lá vẽ tay lưu niệm việt nam", cat: "Quà Lưu Niệm & Kỷ Niệm", kw: "nón lá vẽ tay lưu niệm việt nam người nước ngoài", must: /(nón lá)/ },
  { q: "khăn len cashmere giữ ấm mùa đông hộp quà", cat: "Thời Trang & Quà Mẹ", kw: "khăn len giữ ấm mùa đông miền bắc hà nội vùng cao người tày", must: /(khăn len|khăn choàng|cashmere)/ },
  { q: "cốc sứ giữ nhiệt kèm đế hâm nóng 55 độ hộp quà", cat: "Văn Phòng & Cafe", kw: "cốc hâm nóng 55 độ mùa đông miền bắc vùng cao thiết thực", must: /(hâm nóng|cốc sứ)/ },
];

async function run() {
  let conn = null;
  let beforeCount = 0;
  if (!DRY_RUN) {
    conn = await pool.getConnection();
    const [[before]] = await conn.query("SELECT COUNT(*) AS cnt FROM scraped_products");
    beforeCount = before.cnt;
    console.log(`=== CULTURAL & REGIONAL GIFT CRAWLER START (Current DB: ${beforeCount}) ===`);
  } else {
    console.log(`=== CULTURAL & REGIONAL GIFT CRAWLER [DRY-RUN VERIFICATION] ===`);
  }

  try {
    let totalSaved = 0;
    let consecutiveLimits = 0;
    const list = DRY_RUN ? TIKI_CULTURAL_TOPICS.slice(0, 6) : TIKI_CULTURAL_TOPICS;

    for (let i = 0; i < list.length; i++) {
      const t = list[i];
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
      totalSaved += saved;
      console.log(`  [${i + 1}/${list.length}] Tiki "${t.q}" -> +${saved} verified items`);
      await sleep(DRY_RUN ? 500 : 1450);
    }

    if (!DRY_RUN && conn) {
      const [[after]] = await conn.query("SELECT COUNT(*) AS cnt FROM scraped_products");
      console.log(`\n================================================`);
      console.log(`DONE! Processed ${totalSaved} cultural/regional gifts`);
      console.log(`DB grew from ${beforeCount} -> ${after.cnt} products!`);
      console.log(`================================================`);
    } else {
      console.log(`\n[DRY-RUN OK] Verified ${totalSaved} cultural & regional gift items!`);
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
