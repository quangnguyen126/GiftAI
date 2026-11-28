const express = require("express");
const cors = require("cors");
const compression = require("compression");
const path = require("path");
require("dotenv").config({ path: path.resolve(__dirname, ".env") });

const app = express();
const pool = require("./db/mysql");
const { setupTables } = require("./db/setup");
const { authenticateUser } = require("./middleware/auth");
const { askAI, geminiKeysCount, hasGroq } = require("./services/aiManager");
const giftEngine = require("./services/giftEngine");

const authRouter = require("./routes/auth");
const userRouter = require("./routes/user");
const adminRouter = require("./routes/admin");
const memoryBoxRouter = require("./routes/memoryBox");
const cardRouter = require("./routes/card");
const remindersRouter = require("./routes/reminders");

// =====================================================
// CONFIG & MIDDLEWARE
// =====================================================

const PORT = process.env.PORT || 5000;
const MAX_PRODUCTS_FOR_AI = Number(process.env.MAX_PRODUCTS_FOR_AI) || 18;
const MAX_RECOMMENDATIONS = Number(process.env.MAX_RECOMMENDATIONS) || 8;

app.use(compression({ threshold: 512 }));
app.use(cors());
app.use(express.json({ limit: "2mb" }));
app.use(authenticateUser);

// =====================================================
// IN-MEMORY LRU CACHES (AI RESULT CACHE & IMAGE PROXY CACHE)
// =====================================================

const AI_CACHE_TTL_MS = 12 * 60 * 1000; // 12 phút
const AI_CACHE_MAX_SIZE = 200;
const aiRecommendCache = new Map();

function buildRecommendCacheKey({
  description,
  relationship,
  gender,
  age,
  occasion,
  budget,
  interests,
  refineMode,
  sortBy,
}) {
  const normInterests = Array.isArray(interests)
    ? [...interests].map((x) => giftEngine.normalizeKeyword(x)).sort().join(",")
    : "";
  return [
    giftEngine.normalizeKeyword(description),
    giftEngine.normalizeKeyword(relationship),
    giftEngine.normalizeKeyword(gender),
    giftEngine.normalizeKeyword(age),
    giftEngine.normalizeKeyword(occasion),
    giftEngine.normalizeKeyword(budget),
    normInterests,
    giftEngine.normalizeKeyword(refineMode),
    giftEngine.normalizeKeyword(sortBy || "relevance"),
  ].join("|");
}

function getCachedAIRecommendation(key, dislikedSet) {
  const entry = aiRecommendCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.timestamp > AI_CACHE_TTL_MS) {
    aiRecommendCache.delete(key);
    return null;
  }
  if (dislikedSet && dislikedSet.size > 0) {
    const hasDisliked = entry.products.some((p) => dislikedSet.has(String(p.id)));
    if (hasDisliked) return null;
  }
  // LRU refresh order
  aiRecommendCache.delete(key);
  aiRecommendCache.set(key, entry);
  return entry;
}

function setCachedAIRecommendation(key, value) {
  if (!key || !value?.products?.length) return;
  if (aiRecommendCache.has(key)) aiRecommendCache.delete(key);
  aiRecommendCache.set(key, { ...value, timestamp: Date.now() });
  if (aiRecommendCache.size > AI_CACHE_MAX_SIZE) {
    const oldestKey = aiRecommendCache.keys().next().value;
    aiRecommendCache.delete(oldestKey);
  }
}

const IMAGE_PROXY_CACHE_TTL_MS = 30 * 60 * 1000;
const IMAGE_PROXY_CACHE_MAX = 100;
const imageProxyCache = new Map();

app.use("/api/auth", authRouter);
app.use("/api/user", userRouter);
app.use("/api/admin", adminRouter);
app.use("/api/memory-box", memoryBoxRouter);
app.use("/api/card", cardRouter);
app.use("/api/reminders", remindersRouter);

// =====================================================
// HELPERS
// =====================================================

function cleanAIJSON(text) {
  if (!text) return "";
  let cleaned = String(text)
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  const fb = cleaned.indexOf("{");
  const lb = cleaned.lastIndexOf("}");
  const fbr = cleaned.indexOf("[");
  const lbr = cleaned.lastIndexOf("]");

  if (fb !== -1 && lb > fb && (fbr === -1 || fb < fbr)) {
    return cleaned.slice(fb, lb + 1).trim();
  }
  if (fbr !== -1 && lbr > fbr) {
    return cleaned.slice(fbr, lbr + 1).trim();
  }
  return cleaned;
}

async function initDatabase() {
  const connection = await pool.getConnection();
  try {
    await connection.query(`
      CREATE TABLE IF NOT EXISTS scraped_products (
        id INT AUTO_INCREMENT PRIMARY KEY,
        product_key VARCHAR(500) NOT NULL UNIQUE,
        platform VARCHAR(100) NOT NULL,
        name VARCHAR(1000) NOT NULL,
        price DECIMAL(15,2) NULL,
        currency VARCHAR(20) DEFAULT 'VND',
        image TEXT NULL,
        url TEXT NULL,
        condition_name VARCHAR(255) DEFAULT 'New',
        category VARCHAR(255) DEFAULT 'Product',
        location VARCHAR(255) DEFAULT 'Vietnam',
        search_keyword VARCHAR(500) NOT NULL,
        score DECIMAL(5,2) DEFAULT 0,
        reason TEXT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_search_keyword(search_keyword),
        INDEX idx_platform(platform),
        INDEX idx_updated_at(updated_at)
      )
    `);
    await setupTables();
    console.log("MySQL database initialized successfully.");
  } finally {
    connection.release();
  }
}

async function saveProductsToCache(keyword, products) {
  const normalized = giftEngine.normalizeKeyword(keyword);
  if (!normalized || !Array.isArray(products) || products.length === 0) return;

  const rows = [];
  for (const rawProduct of products) {
    const product = giftEngine.normalizeProduct(rawProduct);
    if (!product.name || !product.image || !product.image.startsWith("http")) continue;
    const classified = giftEngine.classifyGiftProductByTitle(
      product.name,
      product.price,
      product.category
    );
    if (!classified.valid) continue;

    const finalCategory = classified.category || product.category;
    const finalSearchKeyword = classified.tags
      ? `${normalized} | ${classified.tags}`.slice(0, 490)
      : normalized.slice(0, 490);
    const productKey = giftEngine.createProductKey(product).slice(0, 490);
    if (!productKey) continue;

    rows.push([
      productKey,
      product.platform,
      product.name.slice(0, 990),
      product.price,
      product.currency,
      product.image,
      product.url,
      product.condition,
      finalCategory,
      product.location,
      finalSearchKeyword,
    ]);
  }

  if (rows.length === 0) return;

  try {
    await pool.query(
      `INSERT INTO scraped_products (
        product_key, platform, name, price, currency, image, url,
        condition_name, category, location, search_keyword
      )
      VALUES ?
      ON DUPLICATE KEY UPDATE
        name = VALUES(name),
        price = IF(VALUES(price) IS NOT NULL AND VALUES(price) > 0, VALUES(price), price),
        image = IF(VALUES(image) IS NOT NULL AND VALUES(image) != '', VALUES(image), image),
        category = VALUES(category),
        updated_at = NOW()`,
      [rows]
    );
    giftEngine.upsertCatalogMemory(products);
  } catch (err) {
    console.error("MySQL cache save error:", err.message);
  }
}

async function saveSearchRecord({
  userId,
  queryText,
  relationship,
  gender,
  ageRange,
  occasion,
  budget,
  interests,
  aiSummary,
  aiKeywords,
  aiItems,
  products,
  ipAddress,
  existingHistoryId,
}) {
  try {
    let historyId = existingHistoryId;
    if (historyId) {
      await pool.query(
        `UPDATE search_history
         SET products_snapshot = ?, total_products = ?, ai_summary = ?
         WHERE id = ?`,
        [JSON.stringify(products || []), products ? products.length : 0, aiSummary || "", historyId]
      );
    } else {
      const [histResult] = await pool.query(
        `INSERT INTO search_history
         (user_id, query_text, relationship, gender, age_range, occasion, budget, interests,
          ai_summary, ai_keywords, ai_items, products_snapshot, total_products, ip_address)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          userId || null,
          queryText || "",
          relationship || "",
          gender || "",
          ageRange || "",
          occasion || "",
          budget || "",
          JSON.stringify(interests || []),
          aiSummary || "",
          JSON.stringify(aiKeywords || []),
          JSON.stringify(aiItems || []),
          JSON.stringify(products || []),
          products ? products.length : 0,
          ipAddress || "",
        ]
      );
      historyId = histResult.insertId;
    }

    if (products && products.length > 0) {
      const validStats = products
        .filter((p) => p && p.name)
        .map((p) => [
          historyId,
          String(p.name).slice(0, 500),
          p.price || null,
          p.image || null,
          p.url || null,
          p.platform || p.source || "tiki",
          p.score || 0,
        ]);
      if (validStats.length > 0) {
        await pool
          .query(
            `INSERT INTO product_recommendation_stats
             (search_history_id, product_name, product_price, product_image, product_url, platform, score)
             VALUES ?`,
            [validStats]
          )
          .catch(() => {});
      }
    }
    return historyId;
  } catch (err) {
    console.error("saveSearchRecord error:", err.message);
    return null;
  }
}

// =====================================================
// SINGLE-CALL FAST AI REFINEMENT (PHÂN TÍCH + XẾP HẠNG TRONG 1 LẦN GỌI)
// =====================================================

async function refineRecommendationsWithAI(
  products,
  userRequest,
  maxRecommendations = MAX_RECOMMENDATIONS,
  { bypassCache = false } = {}
) {
  if (!Array.isArray(products) || products.length === 0) return null;

  const limitedProducts = products.slice(0, MAX_PRODUCTS_FOR_AI);
  const g = userRequest.goals || {};
  const budgetText =
    userRequest.budget ||
    (g.minPrice && g.maxPrice
      ? `${Math.round(g.minPrice / 1000)}k - ${Math.round(g.maxPrice / 1000)}k`
      : g.maxPrice
      ? `Dưới ${Math.round(g.maxPrice / 1000)}k`
      : g.minPrice
      ? `Trên ${Math.round(g.minPrice / 1000)}k`
      : "Linh hoạt");

  const prompt = `Bạn là chuyên gia tư vấn quà tặng Việt Nam tinh tế và am hiểu tâm lý từng lứa tuổi.

YÊU CẦU CỦA NGƯỜI DÙNG:
- Mô tả: "${userRequest.description || ""}"
- Đối tượng nhận: "${g.recipientLabel || userRequest.relationship || "Chưa rõ"}" (${g.recipientCode || "general"})
- Giới tính: "${g.effectiveGender || userRequest.gender || "Chưa rõ"}"
- Độ tuổi: "${g.ageLabel || userRequest.age || "Chưa rõ"}"
- Dịp tặng: "${g.occasionLabel || userRequest.occasion || "Chung"}"
- Ngân sách: "${budgetText}"
- Tinh chỉnh thêm: "${g.refineMode || "Không"}"
- Sở thích: "${[giftEngine.getInterestText(userRequest.interests), ...(g.interestLabels || [])].filter(Boolean).join(", ") || "Không nêu cụ thể"}"

DANH SÁCH ỨNG VIÊN ĐÃ QUA LỌC (${limitedProducts.length} món):
${JSON.stringify(
  limitedProducts.map((p) => ({
    id: String(p.id),
    name: p.name,
    price: p.price,
    category: p.category,
  }))
)}

NHIỆM VỤ:
1. Chọn tối đa ${maxRecommendations} món quà ĐÚNG ĐỐI TƯỢNG, ĐÚNG ĐỘ TUỔI, ĐÚNG GIỚI TÍNH, ĐÚNG SỞ THÍCH, ĐÚNG DỊP LỄ, ĐÚNG NGÂN SÁCH và ĐA DẠNG NHẤT.
2. KẾT HỢP SỞ THÍCH THÔNG MINH: Nếu người dùng nêu rõ sở thích đặc thù (kể cả vượt khuôn mẫu lứa tuổi như "người già thích gaming", "mẹ thích chụp ảnh", "bé gái thích thể thao"...), HÃY ƯU TIÊN khoảng 50-70% quà đúng sở thích đó kết hợp cùng 30-50% quà chăm sóc/tiện ích phù hợp độ tuổi.
3. Nếu là dịp lễ đặc biệt (Giáng sinh, Phục sinh, Halloween, Boy's Day, Valentine...), ưu tiên các món mang đậm tinh thần dịp lễ đó kết hợp với người nhận.
4. Viết "summary": 2 câu tư vấn tự nhiên, ấm áp, đúng người đúng sở thích đúng dịp.
5. Tạo "keywords": 4-6 thẻ đặc điểm ngắn gọn.
6. Với mỗi món trong "rankings", viết "reason" 1 câu tiếng Việt ngắn gọn, thuyết phục gắn với người nhận, sở thích & dịp tặng, "score" từ 84-98.

Chỉ trả về JSON OBJECT thuần túy (không markdown, không giải thích):
{
  "summary": "...",
  "keywords": ["...", "..."],
  "rankings": [
    { "id": "id_san_pham", "score": 96, "reason": "..." }
  ]
}`;

  try {
    const raw = await askAI(prompt, {
      timeoutMs: 6500,
      bypassCache,
      temperature: bypassCache ? 0.85 : 0.65,
    });
    const parsed = JSON.parse(cleanAIJSON(raw));
    if (!parsed || typeof parsed !== "object") return null;

    const productMap = new Map(limitedProducts.map((p) => [String(p.id), p]));
    const rankedProducts = Array.isArray(parsed.rankings)
      ? parsed.rankings
          .map((item) => {
            const prod = productMap.get(String(item.id));
            if (!prod) return null;
            return {
              ...prod,
              score: Math.max(80, Math.min(99, Number(item.score) || prod.score || 90)),
              reason:
                typeof item.reason === "string" && item.reason.trim()
                  ? item.reason.trim()
                  : prod.reason,
            };
          })
          .filter(Boolean)
      : [];

    return {
      summary: typeof parsed.summary === "string" ? parsed.summary.trim() : "",
      keywords: Array.isArray(parsed.keywords) ? parsed.keywords.filter(Boolean).slice(0, 7) : [],
      products: rankedProducts,
    };
  } catch (err) {
    console.warn("[Fast AI Refine] Fallback to pre-scored results:", err.message);
    return null;
  }
}

// =====================================================
// HEALTH & IMAGE PROXY
// =====================================================

app.get("/", (req, res) => {
  res.json({
    success: true,
    message: "GiftAI Backend is running (RAM Catalog + Fast AI)!",
    ai: hasGroq ? "Groq + Gemini enabled" : geminiKeysCount > 0 ? "Gemini enabled" : "Fallback",
  });
});

app.get("/api/health", async (req, res) => {
  try {
    await pool.query("SELECT 1");
    res.json({
      success: true,
      database: "connected",
      ai: hasGroq || geminiKeysCount > 0,
      uptimeSec: Math.round(process.uptime()),
    });
  } catch (error) {
    res.status(500).json({ success: false, database: "error", message: error.message });
  }
});

app.get("/api/image-proxy", async (req, res) => {
  try {
    const { url } = req.query;
    if (!url || typeof url !== "string" || !url.startsWith("http")) {
      return res.status(400).send("Invalid image URL");
    }

    const cached = imageProxyCache.get(url);
    if (cached && Date.now() - cached.timestamp < IMAGE_PROXY_CACHE_TTL_MS) {
      res.setHeader("Content-Type", cached.contentType);
      res.setHeader("Cache-Control", "public, max-age=86400");
      return res.send(cached.buffer);
    }

    const response = await fetch(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
        Accept: "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
      },
    });
    if (!response.ok) return res.status(response.status).send("Failed to proxy image");
    const contentType = response.headers.get("content-type") || "image/jpeg";
    const buffer = Buffer.from(await response.arrayBuffer());

    // Chỉ cache ảnh <= 500KB vào RAM để tránh tốn bộ nhớ
    if (buffer.length <= 512 * 1024) {
      imageProxyCache.set(url, { contentType, buffer, timestamp: Date.now() });
      if (imageProxyCache.size > IMAGE_PROXY_CACHE_MAX) {
        const oldest = imageProxyCache.keys().next().value;
        imageProxyCache.delete(oldest);
      }
    }

    res.setHeader("Content-Type", contentType);
    res.setHeader("Cache-Control", "public, max-age=86400");
    return res.send(buffer);
  } catch (err) {
    return res.status(500).send(err.message);
  }
});

// =====================================================
// PRODUCT CLICK & FEEDBACK LOOP
// =====================================================

app.post("/api/products/click", async (req, res) => {
  try {
    const { productName } = req.body || {};
    if (productName) {
      giftEngine.bumpProductPopularity(productName, 1);
      pool
        .query(
          "UPDATE product_recommendation_stats SET clicks = clicks + 1 WHERE product_name = ? ORDER BY id DESC LIMIT 1",
          [productName]
        )
        .catch(() => {});
    }
    return res.json({ success: true });
  } catch {
    return res.json({ success: false });
  }
});

// =====================================================
// AI GIFT COMPARISON API (SO SÁNH 2-3 MÓN QUÀ BẰNG AI)
// =====================================================

app.post("/api/products/compare", async (req, res) => {
  try {
    const { products = [], context = {} } = req.body || {};
    if (!Array.isArray(products) || products.length < 2 || products.length > 3) {
      return res.status(400).json({
        success: false,
        message: "Vui lòng chọn từ 2 đến 3 món quà để so sánh.",
      });
    }

    const compactProducts = products.map((p, i) => ({
      index: i,
      id: String(p.id),
      name: p.name,
      price: p.price,
      category: p.category || "Quà tặng",
      score: p.score || 88,
    }));

    const buildFallbackComparison = () => {
      const sorted = [...compactProducts].sort((a, b) => (b.score || 0) - (a.score || 0));
      const winner = sorted[0];
      return {
        verdict: `Nếu muốn lựa chọn cân bằng tốt nhất giữa độ phù hợp và giá trị sử dụng, "${winner.name}" là ứng viên nổi bật nhất.`,
        winnerId: winner.id,
        items: compactProducts.map((p) => ({
          id: p.id,
          highlight: `Thuộc nhóm ${p.category}`,
          pros: [
            p.price && p.price <= 300000 ? "Mức giá hợp lý, dễ mua làm quà" : "Thiết kế chỉn chu, giá trị sử dụng cao",
            `Phù hợp tốt với chủ đề ${p.category}`,
          ],
          cons: [
            p.price && p.price > 500000 ? "Ngân sách cao hơn so với các lựa chọn phổ thông" : "Cần chọn mẫu/màu đúng sở thích người nhận",
          ],
          bestFor: `Người thích nhóm ${p.category}`,
          valueScore: Math.min(98, Math.max(82, Number(p.score) || 88)),
        })),
      };
    };

    const prompt = `Bạn là chuyên gia tư vấn quà tặng Việt Nam. Hãy so sánh khách quan ${compactProducts.length} món quà sau giúp người dùng chốt lựa chọn tốt nhất.

BỐI CẢNH TÌM QUÀ:
- Yêu cầu: "${context.description || "Tìm quà tặng"}"
- Người nhận: "${context.relationship || "Chưa rõ"}" | Giới tính: "${context.gender || "Chưa rõ"}" | Độ tuổi: "${context.age || "Chưa rõ"}"
- Dịp: "${context.occasion || "Chung"}" | Ngân sách: "${context.budget || "Linh hoạt"}"

CÁC MÓN QUÀ CẦN SO SÁNH:
${JSON.stringify(compactProducts)}

Trả về JSON OBJECT thuần túy (không markdown, không giải thích ngoài JSON):
{
  "winnerId": "id_mon_tot_nhat",
  "verdict": "2 câu kết luận ngắn gọn nên chọn món nào nhất và vì sao (so sánh trực tiếp ưu thế).",
  "items": [
    {
      "id": "product_id",
      "highlight": "Điểm nổi bật ngắn (5-8 từ)",
      "pros": ["Ưu điểm 1", "Ưu điểm 2"],
      "cons": ["Lưu ý/nhược điểm 1"],
      "bestFor": "Hợp nhất nếu người nhận...",
      "valueScore": 94
    }
  ]
}`;

    try {
      const raw = await askAI(prompt, { timeoutMs: 7000, temperature: 0.5 });
      const parsed = JSON.parse(cleanAIJSON(raw));
      if (!parsed || !Array.isArray(parsed.items) || parsed.items.length === 0) {
        throw new Error("Invalid comparison JSON");
      }
      return res.json({ success: true, comparison: parsed });
    } catch (aiErr) {
      console.warn("Compare AI fallback:", aiErr.message);
      return res.json({
        success: true,
        comparison: buildFallbackComparison(),
        fallback: true,
      });
    }
  } catch (err) {
    console.error("/api/products/compare error:", err.message);
    return res.status(500).json({
      success: false,
      message: "Không thể so sánh sản phẩm lúc này.",
    });
  }
});

// =====================================================
// DIRECT PRODUCT SEARCH & AI ANALYZE
// =====================================================

app.get("/api/products/search", async (req, res) => {
  try {
    const q = String(req.query.q || "").trim();
    if (!q) {
      return res.status(400).json({ success: false, message: "Thiếu từ khóa tìm kiếm." });
    }
    const goals = giftEngine.detectGiftGoals({ description: q });
    const { products } = await giftEngine.queryFastDiverseProducts({
      items: goals.goalItems,
      searchQueries: [q],
      goals,
      limit: 12,
    });
    if (products.length >= 4) {
      return res.json({
        success: true,
        source: "memory-catalog",
        cacheHit: true,
        total: products.length,
        products,
      });
    }
    const live = await giftEngine.fetchTikiProductsFast(q, 12, 3500);
    if (live.length > 0) saveProductsToCache(q, live).catch(() => {});
    return res.json({
      success: true,
      source: "tiki",
      cacheHit: false,
      total: live.length,
      products: live,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Không thể tìm kiếm sản phẩm.", error: error.message });
  }
});

app.post("/api/ai/analyze", async (req, res) => {
  try {
    const payload = req.body || {};
    const goals = giftEngine.detectGiftGoals(payload);
    const ai = giftEngine.buildInstantAIOverview({
      goals,
      age: payload.age,
      budget: payload.budget,
      interests: payload.interests,
      items: goals.goalItems,
    });
    return res.json({ success: true, ai });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Không thể phân tích yêu cầu.", error: error.message });
  }
});

// =====================================================
// RECOMMEND API (SIÊU NHANH: RAM CATALOG < 50ms + SINGLE-CALL AI)
// =====================================================

app.post("/api/recommend", async (req, res) => {
  const reqStart = Date.now();
  try {
    const {
      description,
      relationship,
      gender,
      age,
      occasion,
      budget,
      interests,
      mode,
      ai: cachedAI,
      historyId: incomingHistoryId,
      excludeIds,
      dislikedIds,
      variationSeed,
      refineMode,
      sortBy,
    } = req.body || {};

    if (!description && !relationship && !occasion && !interests?.length && !gender && !age && !budget) {
      return res.status(400).json({
        success: false,
        message: "Vui lòng nhập thông tin quà tặng.",
      });
    }

    const recommendMode =
      mode === "refresh" ? "refresh" : mode === "shuffle" ? "shuffle" : "cache";

    const activeGoals = giftEngine.detectGiftGoals({
      description,
      relationship,
      gender,
      age,
      occasion,
      budget,
      interests,
      refineMode,
    });

    const seed = variationSeed || Date.now();
    const excludeList = Array.isArray(excludeIds) ? excludeIds : [];
    const dislikedList = Array.isArray(dislikedIds) ? dislikedIds : [];
    const dislikedSet = new Set(dislikedList.map(String));

    const aiCacheKey = buildRecommendCacheKey({
      description,
      relationship,
      gender,
      age,
      occasion,
      budget,
      interests,
      refineMode,
      sortBy,
    });

    // 1. CACHE & SHUFFLE MODE (< 10ms từ RAM, hoặc < 1ms nếu trúng AI LRU Cache!)
    if (recommendMode === "cache" || recommendMode === "shuffle") {
      // Nếu là truy vấn mới (excludeList trống) và đã có kết quả chuẩn AI trong LRU cache -> trả ngay không cần gọi refresh lần 2!
      if (recommendMode === "cache" && excludeList.length === 0) {
        const hit = getCachedAIRecommendation(aiCacheKey, dislikedSet);
        if (hit) {
          const elapsed = Date.now() - reqStart;
          console.log(
            `[AI-CACHE HIT] ${elapsed}ms | skipped 2nd AI call | returned=${hit.products.length}`
          );
          return res.json({
            success: true,
            mode: "cache",
            source: "ai-cache-instant",
            historyId: incomingHistoryId || null,
            cacheHit: true,
            refreshAvailable: false,
            totalMatched: hit.totalMatched,
            elapsedMs: elapsed,
            message: `AI đã gợi ý tức thì ${hit.products.length} món quà phù hợp nhất (${elapsed}ms).`,
            ai: hit.ai,
            total: hit.products.length,
            products: hit.products,
          });
        }
      }

      const { products: recommendations, totalMatched } =
        await giftEngine.queryFastDiverseProducts({
          items: activeGoals.goalItems,
          searchQueries: activeGoals.goalSearchQueries,
          goals: activeGoals,
          limit: MAX_RECOMMENDATIONS,
          excludeIds: excludeList,
          dislikedIds: dislikedList,
          variationSeed: seed,
          sortBy: sortBy || "relevance",
        });

      const instantAI = giftEngine.buildInstantAIOverview({
        goals: activeGoals,
        age,
        budget,
        interests,
        items: activeGoals.goalItems,
      });

      const elapsed = Date.now() - reqStart;
      console.log(
        `[${recommendMode.toUpperCase()}] ${elapsed}ms | rec=${activeGoals.recipientCode || "general"} occ=${activeGoals.occasionCode || "-"} int=${(activeGoals.matchedInterestKeys || []).join(",") || "-"} refine=${activeGoals.refineMode || "-"} | matched=${totalMatched} -> returned=${recommendations.length}`
      );

      return res.json({
        success: true,
        mode: recommendMode,
        source: "memory-catalog",
        historyId: incomingHistoryId || null,
        cacheHit: recommendations.length > 0,
        refreshAvailable: recommendMode === "cache",
        totalMatched,
        elapsedMs: elapsed,
        message:
          recommendations.length > 0
            ? `Đã tìm thấy ${recommendations.length} món quà đa dạng${activeGoals.recipientLabel ? ` cho ${activeGoals.recipientLabel}` : ""}${activeGoals.occasionLabel ? ` dịp ${activeGoals.occasionLabel}` : ""} (${elapsed}ms).`
            : "Đang mở rộng tìm kiếm thêm sản phẩm phù hợp...",
        ai: instantAI,
        total: recommendations.length,
        products: recommendations,
      });
    }

    // 2. REFRESH MODE (LIVE TIKI API NẾU THIẾU + 1 LẦN GỌI AI DUY NHẤT)
    const { products: ramCandidates, totalMatched } =
      await giftEngine.queryFastDiverseProducts({
        items: activeGoals.goalItems,
        searchQueries: activeGoals.goalSearchQueries,
        goals: activeGoals,
        limit: MAX_PRODUCTS_FOR_AI,
        excludeIds: excludeList,
        dislikedIds: dislikedList,
        variationSeed: seed,
      });

    let allCandidates = [...ramCandidates];
    let freshCount = 0;

    if (allCandidates.length < MAX_RECOMMENDATIONS) {
      const liveQueries =
        activeGoals.goalSearchQueries.length > 0
          ? activeGoals.goalSearchQueries.slice(0, 2)
          : [description || activeGoals.goalItems[0] || "quà tặng sinh nhật"].filter(Boolean);

      const liveProducts = await giftEngine.fetchLiveMarketplaceParallel(liveQueries, 2);
      if (liveProducts.length > 0) {
        saveProductsToCache(liveQueries[0], liveProducts).catch(() => {});
        const dislikedSet = new Set(dislikedList.map(String));
        for (const p of liveProducts) {
          if (dislikedSet.has(String(p.id))) continue;
          const evalRes = giftEngine.evaluateProductForGoals(
            p,
            activeGoals,
            activeGoals.goalItems,
            liveQueries
          );
          if (evalRes.suitable) {
            allCandidates.push({
              ...p,
              category: evalRes.effectiveCategory || p.category,
              score: evalRes.displayScore,
              reason: evalRes.reasonText,
            });
            freshCount++;
          }
        }
      }
    }

    const uniqueCandidates = [];
    const seenIds = new Set();
    const seenSigs = new Set();
    for (const p of allCandidates) {
      const pid = String(p.id);
      const sig = giftEngine.getTitleSignature(p.name);
      if (seenIds.has(pid) || (sig && seenSigs.has(sig))) continue;
      seenIds.add(pid);
      if (sig) seenSigs.add(sig);
      uniqueCandidates.push(p);
    }

    const baseAI =
      cachedAI && cachedAI.summary
        ? { ...cachedAI, goals: activeGoals }
        : giftEngine.buildInstantAIOverview({
            goals: activeGoals,
            age,
            budget,
            interests,
            items: activeGoals.goalItems,
          });

    if (uniqueCandidates.length === 0) {
      return res.json({
        success: true,
        mode: "refresh",
        source: "tiki",
        cacheHit: false,
        refreshAvailable: false,
        totalMatched: 0,
        elapsedMs: Date.now() - reqStart,
        message: "Không tìm thấy sản phẩm phù hợp. Hãy thử mở rộng ngân sách hoặc bỏ bớt bộ lọc.",
        ai: baseAI,
        total: 0,
        products: [],
      });
    }

    const refined = await refineRecommendationsWithAI(
      uniqueCandidates,
      {
        description: description || "",
        relationship: relationship || "",
        gender: gender || "",
        age: age || "",
        occasion: occasion || "",
        budget: budget || "",
        interests: interests || [],
        goals: activeGoals,
      },
      MAX_RECOMMENDATIONS,
      { bypassCache: excludeList.length > 0 || Boolean(activeGoals.refineMode) }
    );

    const finalAI = {
      ...baseAI,
      summary: refined?.summary || baseAI.summary,
      keywords: refined?.keywords?.length > 0 ? refined.keywords : baseAI.keywords,
    };

    const recommendations = [];
    const recIds = new Set();
    const recSigs = new Set();
    const catCounts = new Map();
    const hasExplicit = activeGoals.explicitItems.length > 0;
    const interestCatSet = new Set(activeGoals.interestCategories || []);
    const isHolidayStrict = ["christmas", "easter", "halloween"].includes(activeGoals.occasionCode || "");

    const getMaxPerCat = (cat) => {
      if (hasExplicit) return MAX_RECOMMENDATIONS;
      const cn = giftEngine.normalizeKeyword(cat);
      if (interestCatSet.has(cn)) return 4;
      if (
        isHolidayStrict &&
        (cn === "quà giáng sinh & lưu niệm" ||
          cn === "quà phục sinh & lễ hội" ||
          cn === "quà halloween & hóa trang")
      ) {
        return 5;
      }
      return 2;
    };

    if (refined?.products?.length > 0) {
      const sorted = [...refined.products].sort((a, b) => (b.score || 0) - (a.score || 0));
      for (const item of sorted) {
        if (recommendations.length >= MAX_RECOMMENDATIONS) break;
        const evalRes = giftEngine.evaluateProductForGoals(
          item,
          activeGoals,
          activeGoals.goalItems,
          activeGoals.goalSearchQueries
        );
        if (!evalRes.suitable) continue;
        const pid = String(item.id);
        const sig = giftEngine.getTitleSignature(item.name);
        const cat = evalRes.effectiveCategory || item.category;
        if (recIds.has(pid) || (sig && recSigs.has(sig))) continue;
        if ((catCounts.get(cat) || 0) >= getMaxPerCat(cat)) continue;

        recIds.add(pid);
        if (sig) recSigs.add(sig);
        catCounts.set(cat, (catCounts.get(cat) || 0) + 1);
        recommendations.push({ ...item, category: cat });
      }
    }

    if (recommendations.length < MAX_RECOMMENDATIONS) {
      for (const product of uniqueCandidates) {
        if (recommendations.length >= MAX_RECOMMENDATIONS) break;
        const pid = String(product.id);
        const sig = giftEngine.getTitleSignature(product.name);
        if (recIds.has(pid) || (sig && recSigs.has(sig))) continue;
        recIds.add(pid);
        if (sig) recSigs.add(sig);
        recommendations.push({
          ...product,
          score: product.score || 85,
          reason:
            product.reason ||
            `Món quà phù hợp${activeGoals.recipientLabel ? ` tặng ${activeGoals.recipientLabel}` : ""}${activeGoals.occasionLabel ? ` dịp ${activeGoals.occasionLabel}` : ""}.`,
        });
      }
    }

    if (sortBy === "price_asc") {
      recommendations.sort((a, b) => (a.price || 0) - (b.price || 0));
    } else if (sortBy === "price_desc") {
      recommendations.sort((a, b) => (b.price || 0) - (a.price || 0));
    }

    if (recommendations.length > 0 || description) {
      saveSearchRecord({
        userId: req.user ? req.user.id : null,
        queryText: description,
        relationship: relationship || activeGoals.recipientLabel,
        gender: gender || activeGoals.effectiveGender,
        ageRange: age || activeGoals.ageLabel,
        occasion: occasion || activeGoals.occasionLabel,
        budget,
        interests,
        aiSummary: finalAI.summary,
        aiKeywords: finalAI.keywords,
        aiItems: finalAI.items,
        products: recommendations,
        ipAddress: req.ip,
        existingHistoryId: incomingHistoryId || null,
      }).catch(() => {});
    }

    const elapsed = Date.now() - reqStart;
    // Lưu kết quả chuẩn AI vào LRU cache (khi không phải lần xoay vòng excludeIds) để lần truy vấn kế tiếp trả tức thì < 5ms!
    if (excludeList.length === 0 && recommendations.length > 0 && refined) {
      setCachedAIRecommendation(aiCacheKey, {
        ai: finalAI,
        products: recommendations,
        totalMatched: Math.max(totalMatched, uniqueCandidates.length),
      });
    }

    console.log(
      `[REFRESH] Done in ${elapsed}ms | AI=${refined ? "ok" : "fallback"} | fresh=${freshCount} | returned=${recommendations.length}`
    );

    return res.json({
      success: true,
      mode: "refresh",
      source: freshCount > 0 ? "tiki-live" : "ai-ranked-catalog",
      historyId: incomingHistoryId || null,
      cacheHit: allCandidates.length > 0,
      refreshAvailable: false,
      totalMatched: Math.max(totalMatched, uniqueCandidates.length),
      elapsedMs: elapsed,
      message: `AI đã chọn lọc ${recommendations.length} món quà đa dạng & chuẩn xác nhất.`,
      ai: finalAI,
      total: recommendations.length,
      products: recommendations,
    });
  } catch (error) {
    console.error("/api/recommend error:", error);
    return res.status(500).json({
      success: false,
      message: "Không thể tạo gợi ý quà tặng.",
      error: error.message,
    });
  }
});

// =====================================================
// GLOBAL ERROR HANDLER & SERVER STARTUP
// =====================================================

app.use((error, req, res, next) => {
  console.error("Unhandled server error:", error);
  if (res.headersSent) return next(error);
  res.status(500).json({
    success: false,
    message: "Đã xảy ra lỗi trên server.",
    error: error.message,
  });
});

async function startServer() {
  try {
    await initDatabase();
    giftEngine.loadCatalogToMemory(true).catch(() => {});

    app.listen(PORT, () => {
      console.log("==========================================");
      console.log(`GiftAI Backend running on http://localhost:${PORT}`);
      console.log("Engine: RAM Catalog + Fast Tiki API + Multi-AI");
      console.log("==========================================");
    });
  } catch (error) {
    console.error("Failed to start server:", error);
    process.exit(1);
  }
}

if (require.main === module) {
  startServer();
}

module.exports = {
  detectGiftGoals: giftEngine.detectGiftGoals,
  evaluateProductForGoals: giftEngine.evaluateProductForGoals,
  classifyGiftProductByTitle: giftEngine.classifyGiftProductByTitle,
  giftEngine,
};
