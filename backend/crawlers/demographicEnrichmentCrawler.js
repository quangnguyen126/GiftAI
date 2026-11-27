const crypto = require("crypto");
const pool = require("../db/mysql");

function normalizeKeyword(value) {
  return String(value || "")
    .normalize("NFC")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

function createProductKey(platform, url, name) {
  const p = normalizeKeyword(platform || "Tiki");
  const u = String(url || "").trim();
  const n = normalizeKeyword(name || "");
  if (u) return `${p}|${u}`;
  return `${p}|${n}`;
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

const DEMOGRAPHIC_TOPICS = [
  // ================= BÉ GÁI / CON GÁI NHỎ TUỔI =================
  {
    query: "búp bê barbie công chúa cho bé gái",
    category: "Đồ Chơi Bé Gái & Búp Bê",
    tags: "búp bê công chúa barbie đồ chơi bé gái con gái nhỏ tuổi trẻ em thiếu nhi sinh nhật 1/6",
  },
  {
    query: "đồ chơi nấu ăn nhà bếp cho bé gái",
    category: "Đồ Chơi Bé Gái & Búp Bê",
    tags: "đồ chơi nấu ăn nhà bếp cho bé gái con gái nhỏ tuổi trẻ em thiếu nhi sinh nhật",
  },
  {
    query: "nhà búp bê đồ chơi lắp ghép cho bé gái",
    category: "Đồ Chơi Bé Gái & Búp Bê",
    tags: "nhà búp bê đồ chơi lắp ghép công chúa bé gái con gái nhỏ tuổi sinh nhật",
  },
  {
    query: "balo đi học cho bé gái công chúa kuromi dễ thương",
    category: "Đồ Dùng & Phụ Kiện Bé",
    tags: "balo bé gái balo tiểu học kuromi cinnamoroll công chúa con gái nhỏ tuổi đi học sinh nhật",
  },
  {
    query: "đồng hồ đeo tay trẻ em cho bé gái dễ thương",
    category: "Đồ Dùng & Phụ Kiện Bé",
    tags: "đồng hồ trẻ em bé gái con gái nhỏ tuổi dễ thương sinh nhật 1/6",
  },
  {
    query: "bộ đồ chơi làm vòng tay hạt cườm handmade cho bé gái",
    category: "Đồ Chơi Bé Gái & Búp Bê",
    tags: "đồ chơi làm vòng tay hạt cườm handmade sáng tạo bé gái con gái nhỏ tuổi sinh nhật",
  },
  {
    query: "gấu bông kuromi cinnamoroll melody kỳ lân dễ thương",
    category: "Gấu Bông & Quà Cute",
    tags: "gấu bông kuromi cinnamoroll melody unicorn kỳ lân bé gái con gái nhỏ tuổi em gái sinh nhật",
  },
  {
    query: "truyện tranh thiếu nhi cổ tích cho bé gái",
    category: "Sách & Truyện Thiếu Nhi",
    tags: "truyện tranh cổ tích sách thiếu nhi cho bé con gái nhỏ tuổi con trai nhỏ tuổi sinh nhật",
  },
  {
    query: "bộ tô màu vẽ tranh sáng tạo cho bé gái",
    category: "Học Tập & Mỹ Thuật",
    tags: "bộ tô màu bút màu vẽ tranh sáng tạo bé gái con gái nhỏ tuổi học sinh tiểu học sinh nhật",
  },
  {
    query: "hộp bút kuromi dễ thương cho bé gái đi học",
    category: "Học Tập & Mỹ Thuật",
    tags: "hộp bút kuromi dễ thương bé gái con gái nhỏ tuổi em gái học sinh sinh nhật dưới 200k",
  },
  {
    query: "bộ kẹp tóc nơ công chúa cho bé gái hộp quà",
    category: "Đồ Dùng & Phụ Kiện Bé",
    tags: "kẹp tóc bé gái cột tóc hộp quà công chúa con gái nhỏ tuổi dễ thương sinh nhật dưới 100k",
  },

  // ================= BÉ TRAI / CON TRAI NHỎ TUỔI =================
  {
    query: "xe ô tô điều khiển từ xa cho bé trai",
    category: "Đồ Chơi & Mô Hình",
    tags: "xe điều khiển từ xa ô tô đồ chơi bé trai con trai nhỏ tuổi trẻ em thiếu nhi sinh nhật 1/6",
  },
  {
    query: "đồ chơi khủng long robot biến hình cho bé trai",
    category: "Đồ Chơi & Mô Hình",
    tags: "đồ chơi khủng long robot biến hình siêu nhân bé trai con trai nhỏ tuổi trẻ em sinh nhật",
  },
  {
    query: "balo đi học cho bé trai siêu nhân khủng long",
    category: "Đồ Dùng & Phụ Kiện Bé",
    tags: "balo bé trai balo tiểu học siêu nhân khủng long con trai nhỏ tuổi đi học sinh nhật",
  },
  {
    query: "đồng hồ trẻ em thể thao điện tử cho bé trai",
    category: "Đồ Dùng & Phụ Kiện Bé",
    tags: "đồng hồ trẻ em bé trai thể thao điện tử con trai nhỏ tuổi sinh nhật",
  },
  {
    query: "khối rubik 3x3 đồ chơi trí tuệ cho bé",
    category: "Đồ Chơi & Mô Hình",
    tags: "rubik đồ chơi trí tuệ tư duy bé trai bé gái học sinh thiếu nhi sinh nhật dưới 200k",
  },
  {
    query: "bảng vẽ điện tử tự xóa thông minh cho bé",
    category: "Học Tập & Mỹ Thuật",
    tags: "bảng vẽ tự xóa bảng vẽ điện tử thông minh trẻ em bé trai bé gái con gái nhỏ tuổi con trai nhỏ tuổi sinh nhật dưới 200k",
  },
  {
    query: "xe trượt scooter cho bé trẻ em phát sáng",
    category: "Đồ Dùng & Phụ Kiện Bé",
    tags: "xe trượt scooter thể thao trẻ em bé trai bé gái con nhỏ tuổi sinh nhật",
  },

  // ================= NGƯỜI LỚN TUỔI / ÔNG BÀ =================
  {
    query: "khăn choàng cổ ấm áp cho người lớn tuổi ông bà",
    category: "Thời Trang & Quà Mẹ",
    tags: "khăn choàng cổ ấm áp ông bà bố mẹ người lớn tuổi cao tuổi sinh nhật tết",
  },
  {
    query: "trà thảo mộc dưỡng nhan an thần ngủ ngon hộp quà",
    category: "Trà & Sức Khỏe",
    tags: "trà thảo mộc an thần ngủ ngon sức khỏe ông bà bố mẹ người lớn tuổi cao tuổi sinh nhật dưới 300k",
  },
  {
    query: "gối cao su non chống đau mỏi cổ vai gáy",
    category: "Sức Khỏe & Gia Đình",
    tags: "gối cao su non chống đau mỏi cổ vai gáy giấc ngủ bố mẹ ông bà người lớn tuổi cao tuổi sinh nhật",
  },
];

async function fetchTikiDirect(query, limit = 15) {
  const url = `https://tiki.vn/api/v2/products?limit=${limit}&q=${encodeURIComponent(query)}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
        Accept: "application/json",
      },
    });
    if (!res.ok) {
      console.warn(`HTTP ${res.status} for "${query}"`);
      return [];
    }
    const data = await res.json();
    return Array.isArray(data?.data) ? data.data : [];
  } catch (err) {
    console.warn(`Fetch failed for "${query}":`, err.message);
    return [];
  } finally {
    clearTimeout(timer);
  }
}

async function runDemographicEnrichment() {
  const conn = await pool.getConnection();
  try {
    let totalSaved = 0;
    for (let i = 0; i < DEMOGRAPHIC_TOPICS.length; i++) {
      const topic = DEMOGRAPHIC_TOPICS[i];
      console.log(`[${i + 1}/${DEMOGRAPHIC_TOPICS.length}] Fetching "${topic.query}"...`);
      const items = await fetchTikiDirect(topic.query, 15);
      let saved = 0;

      for (const item of items) {
        if (!item || !item.name || !item.price || item.price < 25000) continue;
        let image = item.thumbnail_url || "";
        if (!image || !image.startsWith("http") || image.includes("placeholder")) continue;
        image = image.replace("/cache/280x280/", "/cache/450x450/");

        const productUrl = item.url_path
          ? `https://tiki.vn/${String(item.url_path).replace(/^\//, "")}`
          : "";
        if (!productUrl) continue;

        const nameLower = normalizeKeyword(item.name);
        // Lọc sơ bộ các mặt hàng không liên quan (tã bỉm, sữa bột, thuốc...)
        if (
          nameLower.includes("tã bỉm") ||
          nameLower.includes("bỉm ") ||
          nameLower.includes("sữa bột") ||
          nameLower.includes("giấy vệ sinh") ||
          nameLower.includes("nước giặt")
        ) {
          continue;
        }

        const enrichedKeyword = normalizeKeyword(
          `${topic.query} | ${topic.category} | ${topic.tags}`
        ).slice(0, 490);
        const prodKey = createProductKey("Tiki", productUrl, item.name).slice(0, 490);
        const rating = item.rating_average ? Number(item.rating_average) : 4.8;
        const score = Math.min(98, Math.max(82, Math.round(rating * 19)));

        await conn.query(
          `INSERT INTO scraped_products (
            product_key, platform, name, price, currency, image, url,
            condition_name, category, location, search_keyword, score, reason,
            created_at, updated_at
          )
          VALUES (?, 'Tiki', ?, ?, 'VND', ?, ?, 'New', ?, 'Vietnam', ?, ?, ?, NOW(), NOW())
          ON DUPLICATE KEY UPDATE
            name = VALUES(name),
            price = VALUES(price),
            image = VALUES(image),
            category = VALUES(category),
            search_keyword = VALUES(search_keyword),
            updated_at = NOW()`,
          [
            prodKey,
            String(item.name).trim(),
            Number(item.price),
            image,
            productUrl,
            topic.category,
            enrichedKeyword,
            score,
            `Gợi ý phù hợp cho nhóm ${topic.category}`,
          ]
        );
        saved++;
      }

      totalSaved += saved;
      console.log(`   -> Saved ${saved} items.`);
      await sleep(250);
    }

    const [[{ count }]] = await conn.query("SELECT COUNT(*) as count FROM scraped_products");
    console.log(`\nDONE! Added/updated ${totalSaved} demographic products. Total in DB: ${count}`);
  } finally {
    conn.release();
    await pool.end();
  }
}

if (require.main === module) {
  runDemographicEnrichment()
    .then(() => process.exit(0))
    .catch((e) => {
      console.error(e);
      process.exit(1);
    });
}
