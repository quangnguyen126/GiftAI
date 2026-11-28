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

const PET_JUNK = [
  "thức ăn",
  "hạt cho",
  "pate",
  "cát vệ sinh",
  "cát đậu nành",
  "cát nhật",
  "thuốc",
  "dầu cá",
  "vitamin",
  "sữa tắm",
  "khử mùi",
  "tẩy giun",
  "nhỏ gáy",
  "xịt ve",
  "bỉm",
  "tã",
  "xương gặm",
  "xương sữa",
  "bánh thưởng",
  "snack",
  "súp thưởng",
  "cỏ mèo",
  "men tiêu hóa",
  "sữa bột",
  "men vi sinh",
  "nhỏ mắt",
  "nhỏ tai",
  "lót chuồng",
  "mùn cưa",
  "cát tắm",
  "tắm khô",
  "diệt ve",
  "trị nấm",
  "voucher",
  "phí ship",
  "chó phốc sóc",
  "chó poodle",
  "mèo anh lông ngắn",
  "mèo ba tư",
  "bán chó",
  "bán mèo",
];

// Tự động gán tag loài vật chuẩn từ tên sản phẩm
function detectSpeciesTags(nameNorm) {
  const tags = [];
  if (/(mèo|kitty|neko|meow|doraemon|mèo thần tài|cat)/.test(nameNorm)) tags.push("mèo yêu mèo thú cưng");
  if (/(chó|cún|corgi|shiba|husky|poodle|golden|alaska|pug|dog|bull)/.test(nameNorm)) tags.push("chó cún yêu chó thú cưng");
  if (/(hamster|chuột lang|bọ ú|chuột bông|chuột mập)/.test(nameNorm)) tags.push("hamster chuột hamster thú cưng");
  if (/(vịt|duck|psyduck|vịt vàng)/.test(nameNorm)) tags.push("vịt con vịt vàng thú cưng động vật");
  if (/(gà con|con gà|gà bông|chicken|gà trống|gà mái|hình gà)/.test(nameNorm)) tags.push("gà con gà thú cưng động vật");
  if (/(thỏ|bunny|rabbit)/.test(nameNorm)) tags.push("thỏ thỏ bông thú cưng động vật");
  if (/(capybara|chuột lang nước)/.test(nameNorm)) tags.push("capybara chuột lang nước thú cưng");
  if (/(gấu trúc|panda)/.test(nameNorm)) tags.push("gấu trúc panda động vật dễ thương");
  if (/(heo|lợn|pig)/.test(nameNorm)) tags.push("heo lợn dễ thương động vật");
  if (/(cánh cụt|penguin|chim|vẹt|cú mèo)/.test(nameNorm)) tags.push("chim cánh cụt vẹt cú mèo động vật");
  if (/(khủng long|dino)/.test(nameNorm)) tags.push("khủng long dino động vật");
  if (/(bể cá|hồ cá|thủy sinh|cá betta|cá cảnh|cá mập|bạch tuộc|rùa|hải cẩu|cá voi|cá heo)/.test(nameNorm)) tags.push("cá thủy sinh rùa biển cá mập bạch tuộc động vật");
  if (/(cáo|sóc|kỳ lân|unicorn|hươu|voi|khỉ|cừu|bò sữa|gấu bông|teddy|stitch|kuromi|cinnamoroll)/.test(nameNorm)) tags.push("động vật thú bông dễ thương");
  return tags.join(" ");
}

function classifyAnimalProduct(nameNorm, defaultCat) {
  if (
    nameNorm.includes("gấu bông") ||
    nameNorm.includes("thú nhồi bông") ||
    nameNorm.includes("thú bông") ||
    nameNorm.includes("gối ôm")
  ) {
    return "Gấu Bông & Quà Cute";
  }
  return defaultCat || "Thú Cưng & Pet Lovers";
}

async function fetchJson(url, extraHeaders = {}) {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), 11000);
  try {
    const res = await fetch(url, {
      signal: c.signal,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
        Accept: "application/json",
        ...extraHeaders,
      },
    });
    if (!res.ok) return { data: null, status: res.status };
    const ct = res.headers.get("content-type") || "";
    if (!ct.includes("json")) return { data: null, status: "non-json" };
    return { data: await res.json(), status: 200 };
  } catch (e) {
    return { data: null, status: e.message };
  } finally {
    clearTimeout(t);
  }
}

// =========================================================================
// PHẦN 1: CÁC CỬA HÀNG CHUYÊN THÚ CƯNG / HAMSTER / QUÀ TẶNG HÌNH THÚ
// =========================================================================
const SPECIALTY_PET_STORES = [
  {
    platform: "ChipChipShop",
    type: "shopify",
    baseUrl: "https://chipchipshop.com",
    endpoint: "https://chipchipshop.com/collections/all/products.json?limit=50&page=",
    pages: 6,
    defaultCategory: "Thú Cưng & Pet Lovers",
    requireAnimalOrGift: true,
    minPrice: 25000,
    maxPrice: 2500000,
  },
  {
    platform: "HamsterKingdom",
    type: "wc",
    baseUrl: "https://hamsterkingdom.com",
    endpoint: "https://hamsterkingdom.com/wp-json/wc/store/v1/products?per_page=50&page=",
    pages: 4,
    defaultCategory: "Thú Cưng & Pet Lovers",
    forceSpecies: "hamster chuột hamster thú cưng",
    includeWords: ["lồng", "nhà", "wheel", "bánh xe", "bình nước", "chén", "bát", "đồ chơi", "xích đu", "cầu trượt", "bóng chạy", "võng", "túi vận chuyển", "hộp vận chuyển", "nệm", "đệm", "đế", "gỗ"],
    minPrice: 25000,
    maxPrice: 1500000,
  },
  {
    platform: "AralePet",
    type: "shopify",
    baseUrl: "https://aralepetshop.vn",
    endpoint: "https://aralepetshop.vn/collections/all/products.json?limit=50&page=",
    pages: 4,
    defaultCategory: "Thú Cưng & Pet Lovers",
    includeWords: ["đồ chơi", "bát", "chén", "nệm", "ổ ", "nhà ", "balo", "túi vận chuyển", "cào móng", "cần câu", "vòng cổ", "áo ", "mũ ", "giường", "máy uống nước", "máy cho ăn", "lược", "dây dắt"],
    minPrice: 30000,
    maxPrice: 2000000,
  },
  {
    platform: "TiemTapHoaNhaMay",
    type: "shopify",
    baseUrl: "https://tiemtaphoanhamay.vn",
    endpoint: "https://tiemtaphoanhamay.vn/products.json?limit=50&page=",
    pages: 6,
    defaultCategory: "Thú Cưng & Pet Lovers",
    requireAnimalOrGift: true,
    minPrice: 25000,
    maxPrice: 1500000,
  },
];

// PetMart targeted WC searches (only giftable cat & dog items)
const PETMART_SEARCHES = [
  { q: "đồ chơi cho mèo", tags: "mèo yêu mèo đồ chơi mèo thú cưng" },
  { q: "cào móng mèo", tags: "mèo yêu mèo trụ cào móng thú cưng" },
  { q: "nhà cho mèo", tags: "mèo yêu mèo nhà cho mèo nệm mèo thú cưng" },
  { q: "bát ăn cho mèo", tags: "mèo yêu mèo bát ăn mèo thú cưng" },
  { q: "đồ chơi cho chó", tags: "chó cún yêu chó đồ chơi chó thú cưng" },
  { q: "nệm cho chó", tags: "chó cún yêu chó nệm chó thú cưng" },
  { q: "bát ăn cho chó", tags: "chó cún yêu chó bát ăn chó thú cưng" },
  { q: "balo phi hành gia", tags: "mèo chó thú cưng balo vận chuyển" },
];

// =========================================================================
// PHẦN 2: TIKI DIRECT API (ĐA DẠNG 15+ LOÀI ĐỘNG VẬT - KIỂM DUYỆT TÊN CHẶT!)
// =========================================================================
const TIKI_ANIMAL_TOPICS = [
  // MÈO (Cat) - ưu tiên cực mạnh theo yêu cầu!
  { query: "gấu bông mèo dễ thương", mustMatch: ["mèo", "kitty", "neko"], category: "Gấu Bông & Quà Cute", tags: "mèo gấu bông mèo yêu mèo bạn gái bé gái sinh nhật thú cưng" },
  { query: "đèn ngủ hình mèo silicon cảm ứng", mustMatch: ["mèo", "kitty"], category: "Thú Cưng & Pet Lovers", tags: "mèo đèn ngủ mèo yêu mèo bạn gái bé gái decor thú cưng" },
  { query: "cốc sứ hình mèo nắp tai mèo", mustMatch: ["mèo", "kitty"], category: "Thú Cưng & Pet Lovers", tags: "mèo cốc sứ mèo ly sứ mèo yêu mèo bạn gái văn phòng thú cưng" },
  { query: "gối ôm hình mèo hoàng thượng", mustMatch: ["mèo"], category: "Gấu Bông & Quà Cute", tags: "mèo gối ôm mèo gấu bông mèo yêu mèo bạn gái sinh nhật" },
  { query: "trụ cào móng đồ chơi cho mèo", mustMatch: ["mèo"], category: "Thú Cưng & Pet Lovers", tags: "mèo đồ chơi mèo trụ cào móng nuôi mèo thú cưng" },
  { query: "bát ăn gốm sứ cho mèo", mustMatch: ["mèo"], category: "Thú Cưng & Pet Lovers", tags: "mèo bát ăn mèo nuôi mèo thú cưng" },
  { query: "túi tote hình mèo dễ thương", mustMatch: ["mèo"], category: "Thú Cưng & Pet Lovers", tags: "mèo túi tote mèo thời trang yêu mèo bạn gái sinh nhật" },
  { query: "móc khóa hình mèo dễ thương", mustMatch: ["mèo", "kitty"], category: "Thú Cưng & Pet Lovers", tags: "mèo móc khóa mèo phụ kiện yêu mèo bạn gái học sinh" },

  // CHÓ (Dog)
  { query: "gấu bông chó corgi shiba dễ thương", mustMatch: ["chó", "corgi", "shiba", "cún"], category: "Gấu Bông & Quà Cute", tags: "chó cún corgi shiba gấu bông chó yêu chó thú cưng" },
  { query: "gấu bông chó husky poodle", mustMatch: ["chó", "husky", "poodle", "cún"], category: "Gấu Bông & Quà Cute", tags: "chó cún husky poodle gấu bông chó yêu chó thú cưng" },
  { query: "đèn ngủ hình chó dễ thương", mustMatch: ["chó", "cún", "corgi", "shiba"], category: "Thú Cưng & Pet Lovers", tags: "chó đèn ngủ chó yêu chó thú cưng decor" },
  { query: "cốc sứ hình chó corgi shiba", mustMatch: ["chó", "corgi", "shiba", "cún"], category: "Thú Cưng & Pet Lovers", tags: "chó cốc sứ chó corgi shiba yêu chó thú cưng" },

  // CHUỘT HAMSTER
  { query: "gấu bông chuột hamster dễ thương", mustMatch: ["hamster", "chuột"], category: "Gấu Bông & Quà Cute", tags: "hamster chuột hamster gấu bông hamster thú cưng dễ thương" },
  { query: "lồng nhà gỗ đồ chơi chuột hamster", mustMatch: ["hamster"], category: "Thú Cưng & Pet Lovers", tags: "hamster chuột hamster lồng nhà gỗ bánh xe thú cưng" },

  // VỊT & GÀ (Duck & Chicken)
  { query: "đèn ngủ hình vịt nằm silicon dễ thương", mustMatch: ["vịt", "duck"], category: "Thú Cưng & Pet Lovers", tags: "vịt đèn ngủ vịt vịt vàng dễ thương bạn gái thú cưng" },
  { query: "gấu bông vịt vàng má hồng dễ thương", mustMatch: ["vịt", "duck", "psyduck"], category: "Gấu Bông & Quà Cute", tags: "vịt gấu bông vịt vịt vàng vịt má hồng dễ thương bạn gái" },
  { query: "gấu bông gà con dễ thương", mustMatch: ["gà"], category: "Gấu Bông & Quà Cute", tags: "gà gà con gấu bông gà dễ thương bạn gái bé gái" },
  { query: "cốc sứ hình vịt hình gà dễ thương", mustMatch: ["vịt", "gà", "duck"], category: "Thú Cưng & Pet Lovers", tags: "vịt gà cốc sứ hình vịt hình gà dễ thương văn phòng" },

  // THỎ (Rabbit/Bunny)
  { query: "gấu bông thỏ tai dài dễ thương", mustMatch: ["thỏ", "bunny", "rabbit"], category: "Gấu Bông & Quà Cute", tags: "thỏ gấu bông thỏ thỏ tai dài dễ thương bạn gái bé gái" },
  { query: "đèn ngủ hình thỏ silicon dễ thương", mustMatch: ["thỏ", "bunny"], category: "Thú Cưng & Pet Lovers", tags: "thỏ đèn ngủ thỏ dễ thương bạn gái bé gái" },

  // CAPYBARA
  { query: "đèn ngủ capybara silicon cảm ứng", mustMatch: ["capybara"], category: "Thú Cưng & Pet Lovers", tags: "capybara đèn ngủ capybara dễ thương bạn gái học sinh" },
  { query: "gấu bông capybara nước mũi dễ thương", mustMatch: ["capybara"], category: "Gấu Bông & Quà Cute", tags: "capybara gấu bông capybara dễ thương bạn gái bé gái" },

  // GẤU TRÚC (PANDA) & HEO (PIG)
  { query: "gấu trúc bông panda dễ thương", mustMatch: ["gấu trúc", "panda"], category: "Gấu Bông & Quà Cute", tags: "gấu trúc panda gấu bông gấu trúc dễ thương bạn gái" },
  { query: "đèn ngủ gấu trúc panda silicon", mustMatch: ["gấu trúc", "panda"], category: "Thú Cưng & Pet Lovers", tags: "gấu trúc panda đèn ngủ gấu trúc dễ thương" },
  { query: "gấu bông heo hồng dễ thương", mustMatch: ["heo", "lợn", "pig"], category: "Gấu Bông & Quà Cute", tags: "heo lợn gấu bông heo hồng dễ thương bạn gái" },

  // CHIM CÁNH CỤT / CÚ MÈO / VẸT
  { query: "gấu bông chim cánh cụt dễ thương", mustMatch: ["cánh cụt", "penguin"], category: "Gấu Bông & Quà Cute", tags: "chim cánh cụt penguin gấu bông chim cánh cụt dễ thương" },
  { query: "gấu bông cú mèo chim vẹt", mustMatch: ["cú mèo", "chim", "vẹt"], category: "Gấu Bông & Quà Cute", tags: "chim cú mèo vẹt gấu bông chim dễ thương" },

  // CÁ CẢNH / THỦY SINH / RÙA / CÁ MẬP / BẠCH TUỘC
  { query: "bể cá mini để bàn có đèn led", mustMatch: ["bể cá", "hồ cá"], category: "Thú Cưng & Pet Lovers", tags: "cá cảnh bể cá mini thủy sinh nuôi cá để bàn văn phòng bạn trai bố" },
  { query: "gấu bông cá mập dễ thương", mustMatch: ["cá mập", "shark"], category: "Gấu Bông & Quà Cute", tags: "cá mập gấu bông cá mập dễ thương bạn gái bạn trai" },
  { query: "gấu bông rùa biển bạch tuộc", mustMatch: ["rùa", "bạch tuộc"], category: "Gấu Bông & Quà Cute", tags: "rùa bạch tuộc gấu bông rùa dễ thương" },

  // KHỦNG LONG / CÁO / SÓC / KỲ LÂN
  { query: "gấu bông khủng long xanh dễ thương", mustMatch: ["khủng long", "dino"], category: "Gấu Bông & Quà Cute", tags: "khủng long dino gấu bông khủng long bé trai bạn gái" },
  { query: "gấu bông con cáo con sóc dễ thương", mustMatch: ["cáo", "sóc"], category: "Gấu Bông & Quà Cute", tags: "cáo sóc gấu bông cáo sóc dễ thương" },
];

async function upsertRows(conn, rows) {
  if (!rows || rows.length === 0) return 0;
  const dedup = new Map();
  for (const r of rows) dedup.set(r[0], r);
  const unique = Array.from(dedup.values());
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

async function runPetAnimalCrawler() {
  const conn = await pool.getConnection();
  try {
    const [[{ startCount }]] = await conn.query("SELECT COUNT(*) as startCount FROM scraped_products");
    console.log(`=== PET & ANIMAL DIVERSITY CRAWLER START (Current DB: ${startCount}) ===`);

    let totalSaved = 0;

    // 1. Specialty stores (ChipChipShop, HamsterKingdom, AralePet, TiemTapHoaNhaMay)
    for (const store of SPECIALTY_PET_STORES) {
      const storeRows = [];
      for (let page = 1; page <= store.pages; page++) {
        const { data } = await fetchJson(`${store.endpoint}${page}`);
        if (!data) break;
        const items = store.type === "wc" ? (Array.isArray(data) ? data : []) : (Array.isArray(data.products) ? data.products : []);
        if (items.length === 0) break;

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
            if (item.url && String(item.url).startsWith("/")) url = `${store.baseUrl}${item.url}`;
            else if (item.handle) url = `${store.baseUrl}/products/${item.handle}`;
            else if (item.alias) url = `${store.baseUrl}/${item.alias}`;
          }

          if (!name || name.length < 5 || !image || !image.startsWith("http") || !url) continue;
          if (!Number.isFinite(price) || price < store.minPrice || price > store.maxPrice) continue;

          const nameNorm = normalizeKeyword(name);
          if (PET_JUNK.some((j) => nameNorm.includes(j))) continue;
          if (store.includeWords && !store.includeWords.some((w) => nameNorm.includes(w))) continue;

          const speciesTags = store.forceSpecies || detectSpeciesTags(nameNorm);
          if (store.requireAnimalOrGift && !speciesTags) continue;

          const finalCat = classifyAnimalProduct(nameNorm, store.defaultCategory);
          const prodKey = createProductKey(store.platform, url, name).slice(0, 490);
          const kw = normalizeKeyword(`${store.platform} | ${finalCat} | ${speciesTags}`).slice(0, 490);

          storeRows.push([
            prodKey,
            store.platform,
            name.slice(0, 990),
            price,
            "VND",
            image,
            url,
            "New",
            finalCat,
            "Vietnam",
            kw,
            91,
            `Quà tặng chủ đề động vật & thú cưng chính hãng từ ${store.platform}`,
          ]);
        }
        await sleep(350);
      }
      const saved = await upsertRows(conn, storeRows);
      totalSaved += saved;
      console.log(`✅ ${store.platform.padEnd(18)} | Saved ${saved} animal/pet gift products`);
    }

    // 2. PetMart targeted giftable searches
    const pmRows = [];
    for (const s of PETMART_SEARCHES) {
      const { data } = await fetchJson(
        `https://www.petmart.vn/wp-json/wc/store/v1/products?search=${encodeURIComponent(s.q)}&per_page=30`
      );
      if (!Array.isArray(data)) continue;
      for (const item of data) {
        const name = decodeHtmlEntities(item.name);
        const minor = Number(item.prices?.currency_minor_unit || 0);
        const rawPrice = Number(item.prices?.price || item.prices?.sale_price || item.prices?.regular_price || 0);
        const price = minor > 0 ? Math.round(rawPrice / Math.pow(10, minor)) : Math.round(rawPrice);
        const image = item.images?.[0]?.src || "";
        const url = item.permalink || "";
        if (!name || !image.startsWith("http") || !url || price < 30000 || price > 2500000) continue;
        const nameNorm = normalizeKeyword(name);
        if (PET_JUNK.some((j) => nameNorm.includes(j))) continue;
        const prodKey = createProductKey("PetMart", url, name).slice(0, 490);
        const kw = normalizeKeyword(`PetMart | Thú Cưng & Pet Lovers | ${s.tags} | ${detectSpeciesTags(nameNorm)}`).slice(0, 490);
        pmRows.push([
          prodKey,
          "PetMart",
          name.slice(0, 990),
          price,
          "VND",
          image,
          url,
          "New",
          "Thú Cưng & Pet Lovers",
          "Vietnam",
          kw,
          90,
          "Phụ kiện & đồ chơi thú cưng chính hãng từ PetMart",
        ]);
      }
      await sleep(300);
    }
    const pmSaved = await upsertRows(conn, pmRows);
    totalSaved += pmSaved;
    console.log(`✅ ${"PetMart".padEnd(18)} | Saved ${pmSaved} targeted cat/dog gift items`);

    // 3. Polite Tiki Direct API across 15+ animal species (strict mustMatch guard!)
    let tikiSaved = 0;
    let consecutiveLimited = 0;
    for (let i = 0; i < TIKI_ANIMAL_TOPICS.length; i++) {
      const topic = TIKI_ANIMAL_TOPICS[i];
      const { data, status } = await fetchJson(
        `https://tiki.vn/api/v2/products?limit=20&q=${encodeURIComponent(topic.query)}`
      );
      if (!data || !Array.isArray(data.data) || data.data.length === 0) {
        if (status === 429 || status === "non-json") {
          consecutiveLimited++;
          if (consecutiveLimited >= 2) {
            console.log(`  [Stopped Tiki politely at topic ${i + 1}/${TIKI_ANIMAL_TOPICS.length} due to rate-limit]`);
            break;
          }
        }
        await sleep(2200);
        continue;
      }
      consecutiveLimited = 0;

      const tRows = [];
      for (const item of data.data) {
        if (!item || !item.name || !item.price || item.price < 25000 || item.price > 2500000) continue;
        let image = item.thumbnail_url || "";
        if (!image || !image.startsWith("http") || image.includes("placeholder")) continue;
        image = image.replace("/cache/280x280/", "/cache/450x450/");
        const productUrl = item.url_path ? `https://tiki.vn/${String(item.url_path).replace(/^\//, "")}` : "";
        if (!productUrl) continue;

        const nameNorm = normalizeKeyword(item.name);
        if (PET_JUNK.some((j) => nameNorm.includes(j))) continue;
        // STRICT TITLE GUARD: Sản phẩm PHẢI nhắc đúng loài vật trong tên!
        if (!topic.mustMatch.some((m) => nameNorm.includes(m))) continue;

        const prodKey = createProductKey("Tiki", productUrl, item.name).slice(0, 490);
        const kw = normalizeKeyword(`${topic.query} | ${topic.category} | ${topic.tags}`).slice(0, 490);
        tRows.push([
          prodKey,
          "Tiki",
          String(item.name).trim().slice(0, 990),
          Number(item.price),
          "VND",
          image,
          productUrl,
          "New",
          topic.category,
          "Vietnam",
          kw,
          90,
          `Quà tặng chủ đề động vật/thú cưng: ${topic.query}`,
        ]);
      }
      const sCount = await upsertRows(conn, tRows);
      tikiSaved += sCount;
      totalSaved += sCount;
      console.log(`  [${i + 1}/${TIKI_ANIMAL_TOPICS.length}] Tiki "${topic.query}" -> +${sCount} verified items`);
      await sleep(1600);
    }

    const [[{ finalCount }]] = await conn.query("SELECT COUNT(*) as finalCount FROM scraped_products");
    console.log(`\n================================================`);
    console.log(`DONE! Processed ${totalSaved} animal/pet gifts (Tiki: ${tikiSaved})`);
    console.log(`DB grew from ${startCount} -> ${finalCount} products!`);
    console.log(`================================================`);
  } finally {
    conn.release();
    await pool.end();
  }
}

if (require.main === module) {
  runPetAnimalCrawler()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error("Pet/Animal crawler error:", err);
      process.exit(1);
    });
}
