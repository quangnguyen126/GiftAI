const pool = require("./mysql");
const { classifyGiftProductByTitle, normalizeKeyword } = require("../services/giftEngine");

function isTrulyThematicCategory(nameNorm, category) {
  if (category === "Quà Phục Sinh & Lễ Hội") {
    return (
      nameNorm.includes("phục sinh") ||
      nameNorm.includes("easter") ||
      nameNorm.includes("trứng") ||
      nameNorm.includes("thỏ") ||
      nameNorm.includes("kinder")
    );
  }
  if (category === "Quà Giáng Sinh & Lưu Niệm") {
    return (
      nameNorm.includes("giáng sinh") ||
      nameNorm.includes("noel") ||
      nameNorm.includes("christmas") ||
      nameNorm.includes("cây thông") ||
      nameNorm.includes("tuần lộc") ||
      nameNorm.includes("quả cầu tuyết") ||
      nameNorm.includes("khăn len") ||
      nameNorm.includes("tất len")
    );
  }
  if (category === "Quà Halloween & Hóa Trang") {
    return (
      nameNorm.includes("halloween") ||
      nameNorm.includes("hóa trang") ||
      nameNorm.includes("cosplay") ||
      nameNorm.includes("bí ngô") ||
      nameNorm.includes("mặt nạ") ||
      nameNorm.includes("áo choàng") ||
      nameNorm.includes("phù thủy") ||
      nameNorm.includes("ma cà rồng") ||
      nameNorm.includes("đầu lâu")
    );
  }
  return false;
}

const SPECIALTY_PLATFORMS = new Set([
  "boardgamevn",
  "fanfan",
  "tiemtaphoanhamay",
  "mowgarden",
  "vuoncayviet",
  "petmart",
  "thienmochuong",
  "beecube",
  "beemart",
  "traviet",
  "nhaccutienmanh",
  "hobiverse",
  "mykingdom",
  "thienlong",
  "thegioitihon",
  "craftandmore",
  "chipchipshop",
  "hamsterkingdom",
  "aralepet",
  "henygarden",
  "himalayavn",
  "firstsight",
  "vuadocau",
  "leonardo",
  "gubag",
  "goodfit",
  "helios",
  "nhanam",
  "alphabooks",
  "nxbkimdong",
  "ofelia",
  "elly",
  "watchstore",
  "elmich",
  "legendary",
  "gauteddy",
  "bitis",
  "sweelee",
  "pianofingers",
  "lining",
  "supersports",
]);

function decodeHtmlEntities(str) {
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

async function cleanCatalog() {
  const conn = await pool.getConnection();
  try {
    const [rows] = await conn.query(
      "SELECT id, platform, name, price, image, url, category FROM scraped_products ORDER BY id DESC"
    );
    console.log(`=== DATA HYGIENE AUDIT: ${rows.length} rows ===`);

    const idsToDelete = [];
    const updates = []; // { id, category }
    const nameFixes = []; // { id, name }
    const seenNameNorm = new Set();
    let junkCount = 0;
    let dupCount = 0;
    let recatCount = 0;

    for (const row of rows) {
      const cleanedName = decodeHtmlEntities(row.name);
      const nameNorm = normalizeKeyword(cleanedName);
      const priceNum = Number(row.price);

      // 1. Xóa thiếu ảnh, giá lỗi, hoặc tên quá ngắn
      if (
        !nameNorm ||
        nameNorm.length < 4 ||
        !row.image ||
        !String(row.image).startsWith("http") ||
        !Number.isFinite(priceNum) ||
        priceNum < 15000
      ) {
        idsToDelete.push(row.id);
        junkCount++;
        continue;
      }

      // 2. Xóa trùng tên tuyệt đối (giữ bản mới nhất vì ORDER BY id DESC)
      if (seenNameNorm.has(nameNorm)) {
        idsToDelete.push(row.id);
        dupCount++;
        continue;
      }
      seenNameNorm.add(nameNorm);

      // 3. Phân loại lại thuần túy theo tên sản phẩm (giữ category chuẩn từ holiday khớp tên hoặc từ cửa hàng chuyên biệt)
      const isSpecialty = SPECIALTY_PLATFORMS.has(normalizeKeyword(row.platform));
      const hintCat =
        isSpecialty || isTrulyThematicCategory(nameNorm, row.category) ? row.category : "";
      const classified = classifyGiftProductByTitle(cleanedName, priceNum, hintCat);

      if (!classified.valid) {
        // Xóa hàng junk/giá thấp, VÀ xóa các sản phẩm không khớp tên từ sàn tổng hợp (Tiki/Lazada) để chặn tuyệt đối hàng lạc đề (lọc nước, xe lăn, bi cầu...)
        if (
          String(classified.reason || "").startsWith("junk:") ||
          classified.reason === "price_too_low" ||
          (!isSpecialty && classified.reason === "unclassified_product")
        ) {
          idsToDelete.push(row.id);
          junkCount++;
        }
        continue;
      }

      if (cleanedName !== row.name) {
        nameFixes.push({ id: row.id, name: cleanedName });
      }

      if (
        classified.category &&
        classified.category !== row.category &&
        (!isSpecialty || nameNorm.includes("nước hoa") || nameNorm.includes("ví da nữ") || nameNorm.includes("ví nữ"))
      ) {
        updates.push({ id: row.id, category: classified.category });
        recatCount++;
      }
    }

    // Sửa tên bị dính HTML entities (&#8216;, &#038;, &#8211;...)
    for (const nf of nameFixes) {
      await conn.query("UPDATE scraped_products SET name = ? WHERE id = ?", [nf.name, nf.id]);
    }

    // Thực thi xóa theo batch 200
    for (let i = 0; i < idsToDelete.length; i += 200) {
      const batch = idsToDelete.slice(i, i + 200);
      await conn.query("DELETE FROM scraped_products WHERE id IN (?)", [batch]);
    }

    // Nhóm các bản ghi cần đổi category theo category mới -> batch UPDATE
    const byCat = new Map();
    for (const u of updates) {
      if (!byCat.has(u.category)) byCat.set(u.category, []);
      byCat.get(u.category).push(u.id);
    }
    for (const [cat, ids] of byCat.entries()) {
      for (let i = 0; i < ids.length; i += 200) {
        const batch = ids.slice(i, i + 200);
        await conn.query("UPDATE scraped_products SET category = ? WHERE id IN (?)", [cat, batch]);
      }
    }

    const [[{ remaining }]] = await conn.query("SELECT COUNT(*) as remaining FROM scraped_products");
    console.log(`Removed junk/invalid: ${junkCount}`);
    console.log(`Removed exact duplicates: ${dupCount}`);
    console.log(`Re-categorized accurately: ${recatCount}`);
    console.log(`Clean catalog total: ${remaining} products!`);
  } finally {
    conn.release();
    await pool.end();
  }
}

if (require.main === module) {
  cleanCatalog()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error("Clean catalog error:", err);
      process.exit(1);
    });
}

module.exports = { cleanCatalog };
