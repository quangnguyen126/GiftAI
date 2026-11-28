const pool = require("../db/mysql");

function normalizeKeyword(value) {
  return String(value || "")
    .normalize("NFC")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

function decodeHtmlEntities(str) {
  return String(str || "")
    .replace(/&#8211;/g, "–")
    .replace(/&#8212;/g, "—")
    .replace(/&#038;/g, "&")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

function createProductKey(platform, url, name) {
  const p = normalizeKeyword(platform || "store");
  const u = String(url || "").trim();
  const n = normalizeKeyword(name || "");
  if (u) return `${p}|${u}`;
  return `${p}|${n}`;
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

// =========================================================================
// MULTI-MERCHANT HOBBY CRAWLER (14 CỬA HÀNG CHUYÊN SỞ THÍCH CHÍNH HÃNG VN)
// Hỗ trợ chuẩn công khai Shopify / Haravan / Sapo & WooCommerce Store API
// =========================================================================
const STORES = [
  {
    platform: "BoardgameVN",
    type: "shopify",
    baseUrl: "https://boardgame.vn",
    endpoint: "https://boardgame.vn/products.json?limit=50&page=",
    pages: 3,
    category: "Giải Trí & Board Game",
    tags: "board game giải trí trí tuệ catan ma sói cờ vua puzzle nhóm bạn gia đình sinh nhật",
    minPrice: 40000,
    maxPrice: 3500000,
    excludeWords: ["vé", "ticket", "bọc bài", "sleeve", "phí ship", "voucher", "túi zip"],
  },
  {
    platform: "FanFan",
    type: "shopify",
    baseUrl: "https://fanfan.vn",
    endpoint: "https://fanfan.vn/collections/all/products.json?limit=50&page=",
    pages: 3,
    category: "Cắm Trại & Dã Ngoại",
    tags: "cắm trại dã ngoại camping phượt picnic câu cá đèn lều ghế xếp bình giữ nhiệt du lịch",
    minPrice: 50000,
    maxPrice: 6000000,
    excludeWords: ["vé", "thuê", "bảo hành", "voucher"],
  },
  {
    platform: "ThienLong",
    type: "shopify",
    baseUrl: "https://thienlong.vn",
    endpoint: "https://thienlong.vn/collections/all/products.json?limit=50&page=",
    pages: 3,
    category: "Học Tập & Mỹ Thuật",
    tags: "vẽ hội họa bút màu bút ký sổ tay bullet journal văn phòng phẩm học sinh thầy cô",
    minPrice: 30000,
    maxPrice: 5000000,
    excludeWords: ["ngòi thay", "ruột bút", "combo 20", "bút xóa", "bút lông bảng", "giấy a4", "bìa hồ sơ", "kẹp bướm", "ghim bấm"],
    customCategory: (nameNorm) => {
      if (nameNorm.includes("bút ký") || nameNorm.includes("parker") || nameNorm.includes("bút máy")) {
        return "Quà Công Sở & Tri Ân";
      }
      if (nameNorm.includes("sổ tay") || nameNorm.includes("bullet") || nameNorm.includes("washi") || nameNorm.includes("brush") || nameNorm.includes("calligraphy")) {
        return "Sổ Tay & Bullet Journal";
      }
      if (nameNorm.includes("màu") || nameNorm.includes("vẽ") || nameNorm.includes("cọ") || nameNorm.includes("sketch") || nameNorm.includes("canvas")) {
        return "Học Tập & Mỹ Thuật";
      }
      return null; // chỉ lấy những món thực sự phù hợp làm quà tặng
    },
  },
  {
    platform: "TiemTapHoaNhaMay",
    type: "shopify",
    baseUrl: "https://tiemtaphoanhamay.vn",
    endpoint: "https://tiemtaphoanhamay.vn/products.json?limit=50&page=",
    pages: 3,
    category: "Sổ Tay & Bullet Journal",
    tags: "bullet journal sổ tay sticker washi tape đồ thủ công dễ thương văn phòng phẩm học sinh bạn gái",
    minPrice: 20000,
    maxPrice: 1500000,
    excludeWords: ["phí", "voucher", "hộp rỗng"],
  },
  {
    platform: "Hobiverse",
    type: "shopify",
    baseUrl: "https://hobiverse.com.vn",
    endpoint: "https://hobiverse.com.vn/products.json?limit=50&page=",
    pages: 3,
    category: "Đồ Chơi & Mô Hình",
    tags: "anime manga sưu tầm mô hình blindbox pop mart gundam điện ảnh quà tặng giới trẻ bạn trai bạn gái",
    minPrice: 60000,
    maxPrice: 4000000,
    excludeWords: ["voucher", "túi đựng"],
  },
  {
    platform: "MyKingdom",
    type: "shopify",
    baseUrl: "https://www.mykingdom.com.vn",
    endpoint: "https://www.mykingdom.com.vn/products.json?limit=50&page=",
    pages: 3,
    category: "Đồ Chơi & Mô Hình",
    tags: "đồ chơi lego lắp ráp stem khoa học khám phá rubik sáng tạo trẻ em bé trai bé gái sưu tầm",
    minPrice: 50000,
    maxPrice: 4000000,
    excludeWords: ["tã", "bỉm", "sữa", "bình sữa", "voucher"],
    customCategory: (nameNorm) => {
      if (
        nameNorm.includes("kính thiên văn") ||
        nameNorm.includes("kính hiển vi") ||
        nameNorm.includes("thí nghiệm") ||
        nameNorm.includes("khoa học") ||
        nameNorm.includes("stem") ||
        nameNorm.includes("khủng long hóa thạch") ||
        nameNorm.includes("quả địa cầu")
      ) {
        return "Khoa Học & Khám Phá";
      }
      if (nameNorm.includes("rubik") || nameNorm.includes("cờ ") || nameNorm.includes("ghép hình") || nameNorm.includes("puzzle")) {
        return "Giải Trí & Board Game";
      }
      return "Đồ Chơi & Mô Hình";
    },
  },
  {
    platform: "MowGarden",
    type: "wc",
    baseUrl: "https://mowgarden.com",
    endpoint: "https://mowgarden.com/wp-json/wc/store/v1/products?per_page=50&page=",
    pages: 3,
    category: "Trồng Cây & Làm Vườn",
    tags: "trồng cây làm vườn chậu cây tiểu cảnh cây cảnh để bàn sen đá bonsai terrarium tân gia văn phòng bố mẹ người lớn tuổi",
    minPrice: 50000,
    maxPrice: 3500000,
    excludeWords: ["đất trồng", "phân bón", "thuốc trừ", "giá thể", "xơ dừa", "đá perlite"],
  },
  {
    platform: "VuonCayViet",
    type: "wc",
    baseUrl: "https://vuoncayviet.com",
    endpoint: "https://vuoncayviet.com/wp-json/wc/store/v1/products?per_page=50&page=",
    pages: 2,
    category: "Trồng Cây & Làm Vườn",
    tags: "trồng cây làm vườn cây thủy sinh cây cảnh mini chậu sứ để bàn terrarium sen đá bố mẹ đồng nghiệp",
    minPrice: 45000,
    maxPrice: 3000000,
    excludeWords: ["đất trồng", "phân bón", "thuốc trừ", "dịch vụ"],
  },
  {
    platform: "PetMart",
    type: "wc",
    baseUrl: "https://www.petmart.vn",
    endpoint: "https://www.petmart.vn/wp-json/wc/store/v1/products?per_page=50&page=",
    pages: 4,
    category: "Thú Cưng & Pet Lovers",
    tags: "thú cưng yêu mèo yêu chó pet phụ kiện chó mèo đồ chơi mèo bát ăn chó mèo nệm ngủ thú cưng",
    minPrice: 40000,
    maxPrice: 2500000,
    excludeWords: ["thức ăn", "hạt cho", "pate", "cát vệ sinh", "thuốc", "dầu cá", "vitamin", "sữa tắm", "khử mùi", "tẩy giun", "nhỏ gáy", "xịt ve", "bỉm", "tã", "xương gặm", "bánh thưởng", "cỏ mèo", "men tiêu hóa", "sữa bột"],
    includeWords: ["đồ chơi", "bát ăn", "chén ăn", "nệm", "ổ ", "giường", "nhà ", "balo", "túi vận chuyển", "cào móng", "cần câu", "vòng cổ", "áo ", "mũ ", "đèn ", "máy uống nước", "máy cho ăn", "lược"],
  },
  {
    platform: "ThienMocHuong",
    type: "wc",
    baseUrl: "https://thienmochuong.com",
    endpoint: "https://thienmochuong.com/wp-json/wc/store/v1/products?per_page=50&page=",
    pages: 3,
    category: "Thiền & Chăm Sóc Bản Thân",
    tags: "thiền trầm hương thác khói vòng trầm nụ trầm chữa lành thư giãn tâm linh bố mẹ ông bà người lớn tuổi sếp",
    minPrice: 80000,
    maxPrice: 6000000,
    excludeWords: ["dịch vụ", "voucher", "túi giấy"],
  },
  {
    platform: "Beecube",
    type: "wc",
    baseUrl: "https://beecube.vn",
    endpoint: "https://beecube.vn/wp-json/wc/store/v1/products?per_page=30&page=",
    pages: 2,
    category: "Công Nghệ & Giải Trí",
    tags: "máy chiếu mini xem phim điện ảnh rạp phim tại nhà công nghệ giải trí bạn trai bạn gái gia đình",
    minPrice: 150000,
    maxPrice: 12000000,
    excludeWords: ["dây cáp", "cáp hdmi", "dịch vụ", "bảo hành", "giá treo"],
  },
  {
    platform: "Beemart",
    type: "shopify",
    baseUrl: "https://www.beemart.vn",
    endpoint: "https://www.beemart.vn/products.json?limit=50&page=",
    pages: 3,
    category: "Ẩm Thực & Ăn Vặt",
    tags: "ăn uống làm bánh nấu ăn ẩm thực bánh kẹo socola khuôn làm bánh set nguyên liệu làm bánh bạn gái mẹ vợ",
    minPrice: 40000,
    maxPrice: 3000000,
    excludeWords: ["trải nghiệm", "workshop", "ticket", "vé", "túi đựng", "hộp giấy", "túi nilon", "giấy nến", "đế bánh", "túi bắt kem", "bột nở", "men khô", "phẩm màu", "hương liệu"],
    includeWords: ["set", "combo", "bộ", "khuôn", "bánh", "socola", "chocolate", "matcha", "trà", "máy", "hộp quà", "trung thu", "giáng sinh", "valentine", "mochi", "macaron"],
  },
  {
    platform: "TraViet",
    type: "wc",
    baseUrl: "https://traviet.com",
    endpoint: "https://traviet.com/wp-json/wc/store/v1/products?per_page=50&page=",
    pages: 2,
    category: "Trà & Sức Khỏe",
    tags: "trà đạo uống trà hộp quà trà sen trà ô long trà thái nguyên ấm chén bố mẹ ông bà người lớn tuổi sếp tết",
    minPrice: 80000,
    maxPrice: 5000000,
    excludeWords: ["ticket", "vé", "experience", "workshop", "túi giấy"],
  },
  {
    platform: "NhacCuTienManh",
    type: "wc",
    baseUrl: "https://nhaccutienmanh.vn",
    endpoint: "https://nhaccutienmanh.vn/wp-json/wc/store/v1/products?per_page=50&page=",
    pages: 3,
    category: "Âm Nhạc & Nhạc Cụ",
    tags: "âm nhạc nghe nhạc nhạc cụ ukulele guitar kalimba harmonica tai nghe loa micro bạn bè bạn trai bạn gái",
    minPrice: 120000,
    maxPrice: 6000000,
    excludeWords: ["dây đàn lẻ", "phím gảy", "pick", "capo lẻ", "bao đàn", "giá đỡ", "dây jack", "cáp tín hiệu", "ốc vít"],
  },
  {
    platform: "TheGioiTiHon",
    type: "shopify",
    baseUrl: "https://thegioitihon.com.vn",
    endpoint: "https://thegioitihon.com.vn/collections/all/products.json?limit=50&page=",
    pages: 3,
    category: "Nghệ Thuật & DIY",
    tags: "đồ thủ công handmade diy mô hình gỗ tự lắp ráp book nook thế giới tí hon nhà gỗ lắp ráp sáng tạo nam nữ con trai con gái",
    minPrice: 60000,
    maxPrice: 2500000,
    excludeWords: ["bàn thờ", "thờ cúng", "keo dán lẻ", "nhíp lẻ", "đèn led lẻ", "hộp mica lẻ", "vỏ mica", "phụ kiện lẻ"],
  },
  {
    platform: "CraftAndMore",
    type: "shopify",
    baseUrl: "https://craftandmore.vn",
    endpoint: "https://craftandmore.vn/products.json?limit=50&page=",
    pages: 3,
    category: "Thủ Công & Handmade",
    tags: "đồ thủ công handmade diy sổ tay handmade đồ da thủ công scrapbook con dấu sáp quà tặng sáng tạo nam nữ",
    minPrice: 40000,
    maxPrice: 2500000,
    excludeWords: ["phí", "voucher", "túi giấy", "dịch vụ", "khắc lẻ", "in lẻ"],
  },
];

async function fetchJson(url) {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), 12000);
  try {
    const res = await fetch(url, {
      signal: c.signal,
      headers: {
        "User-Agent": "GiftAI-CatalogAggregator/1.0 (+https://gift-ai-gilt.vercel.app)",
        Accept: "application/json",
      },
    });
    if (!res.ok) return null;
    const ct = res.headers.get("content-type") || "";
    if (!ct.includes("json")) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

function parseStoreItems(store, rawData) {
  const results = [];
  const items = store.type === "wc" ? (Array.isArray(rawData) ? rawData : []) : (Array.isArray(rawData?.products) ? rawData.products : []);

  for (const item of items) {
    let name = "";
    let price = 0;
    let image = "";
    let url = "";

    if (store.type === "wc") {
      name = decodeHtmlEntities(item.name);
      const minor = Number(item.prices?.currency_minor_unit || 0);
      const rawPrice = Number(item.prices?.price || item.prices?.sale_price || item.prices?.regular_price || 0);
      price = minor > 0 ? Math.round(rawPrice / Math.pow(10, minor)) : Math.round(rawPrice);
      image = item.images?.[0]?.src || "";
      url = item.permalink || "";
    } else {
      name = decodeHtmlEntities(item.title || item.name);
      const v = Array.isArray(item.variants) ? item.variants.find((x) => Number(x.price) > 0) || item.variants[0] : null;
      price = Math.round(Number(v?.price || item.price || 0));
      const rawImg = item.images?.[0] || item.image;
      image = typeof rawImg === "string" ? rawImg : rawImg?.src || "";
      if (item.url && String(item.url).startsWith("/")) {
        url = `${store.baseUrl}${item.url}`;
      } else if (item.handle) {
        url = `${store.baseUrl}/products/${item.handle}`;
      } else if (item.alias) {
        url = `${store.baseUrl}/${item.alias}`;
      }
    }

    if (!name || name.length < 5 || !image || !image.startsWith("http") || !url) continue;
    if (!Number.isFinite(price) || price < store.minPrice || price > store.maxPrice) continue;

    const nameNorm = normalizeKeyword(name);
    if (store.excludeWords && store.excludeWords.some((w) => nameNorm.includes(w))) continue;
    if (store.includeWords && !store.includeWords.some((w) => nameNorm.includes(w))) continue;

    let finalCategory = store.category;
    if (typeof store.customCategory === "function") {
      const cat = store.customCategory(nameNorm);
      if (!cat) continue;
      finalCategory = cat;
    }

    // Tự động nhận diện Câu cá trong FanFan nếu có
    if (store.platform === "FanFan" && (nameNorm.includes("câu cá") || nameNorm.includes("cần câu"))) {
      finalCategory = "Câu Cá & Ngoài Trời";
    }

    const prodKey = createProductKey(store.platform, url, name).slice(0, 490);
    const enrichedKw = normalizeKeyword(`${store.platform} | ${finalCategory} | ${store.tags}`).slice(0, 490);

    results.push([
      prodKey,
      store.platform,
      name.slice(0, 990),
      price,
      "VND",
      image,
      url,
      "New",
      finalCategory,
      "Vietnam",
      enrichedKw,
      90,
      `Quà tặng chính hãng đúng sở thích từ ${store.platform}`,
    ]);
  }
  return results;
}

async function runSpecialtyCrawler() {
  const onlyArg = process.argv.find((a) => a.startsWith("--only="));
  const onlySet = onlyArg
    ? new Set(onlyArg.split("=")[1].split(",").map((s) => s.trim().toLowerCase()))
    : null;
  const activeStores = onlySet
    ? STORES.filter((s) => onlySet.has(s.platform.toLowerCase()))
    : STORES;

  const conn = await pool.getConnection();
  try {
    const [[{ startCount }]] = await conn.query("SELECT COUNT(*) as startCount FROM scraped_products");
    console.log(`=== MULTI-MERCHANT SPECIALTY HOBBY CRAWLER ===`);
    console.log(`Start DB count: ${startCount} | Stores: ${activeStores.length}`);

    let totalInserted = 0;

    for (const store of activeStores) {
      let storeRows = [];
      for (let page = 1; page <= store.pages; page++) {
        const data = await fetchJson(`${store.endpoint}${page}`);
        if (!data) break;
        const parsed = parseStoreItems(store, data);
        if (parsed.length === 0 && page > 1) break;
        storeRows.push(...parsed);
        await sleep(300);
      }

      // Dedupe theo product_key trong cùng store
      const dedupMap = new Map();
      for (const r of storeRows) dedupMap.set(r[0], r);
      const uniqueRows = Array.from(dedupMap.values());

      if (uniqueRows.length > 0) {
        for (let i = 0; i < uniqueRows.length; i += 100) {
          const batch = uniqueRows.slice(i, i + 100);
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
        totalInserted += uniqueRows.length;
      }
      console.log(`✅ ${store.platform.padEnd(18)} | Saved ${uniqueRows.length} gift products`);
    }

    const [[{ finalCount }]] = await conn.query("SELECT COUNT(*) as finalCount FROM scraped_products");
    const [catBreakdown] = await conn.query(
      "SELECT category, COUNT(*) as cnt FROM scraped_products GROUP BY category ORDER BY cnt DESC"
    );

    console.log(`\n================================================`);
    console.log(`DONE! Processed ${totalInserted} specialty hobby products!`);
    console.log(`DB grew from ${startCount} -> ${finalCount} products!`);
    console.log(`================================================`);
    console.table(catBreakdown);
  } finally {
    conn.release();
    await pool.end();
  }
}

if (require.main === module) {
  runSpecialtyCrawler()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error("Specialty crawler error:", err);
      process.exit(1);
    });
}
