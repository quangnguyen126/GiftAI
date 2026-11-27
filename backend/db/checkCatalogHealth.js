const pool = require("./mysql");

async function checkImageAlive(url, timeoutMs = 4000) {
  if (!url || !url.startsWith("http")) return false;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: "HEAD",
      signal: controller.signal,
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
      },
    });
    return res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

async function checkCatalogHealth({ sampleSize = 150, autoDeleteBroken = false } = {}) {
  const conn = await pool.getConnection();
  try {
    const [rows] = await conn.query(
      "SELECT id, name, image, url FROM scraped_products ORDER BY RAND() LIMIT ?",
      [sampleSize]
    );
    let alive = 0;
    const brokenIds = [];
    const concurrency = 15;
    let idx = 0;

    async function worker() {
      while (idx < rows.length) {
        const row = rows[idx++];
        const ok = await checkImageAlive(row.image);
        if (ok) alive++;
        else brokenIds.push(row.id);
      }
    }

    await Promise.all(Array.from({ length: concurrency }, () => worker()));

    if (autoDeleteBroken && brokenIds.length > 0) {
      await conn.query("DELETE FROM scraped_products WHERE id IN (?)", [brokenIds]);
    }

    return {
      checked: rows.length,
      alive,
      broken: brokenIds.length,
      deleted: autoDeleteBroken ? brokenIds.length : 0,
      healthRate: rows.length > 0 ? Math.round((alive / rows.length) * 100) : 100,
    };
  } finally {
    conn.release();
  }
}

if (require.main === module) {
  const autoDelete = process.argv.includes("--delete");
  const limitArg = Number(process.argv.find((a) => a.startsWith("--limit="))?.split("=")[1]) || 150;
  checkCatalogHealth({ sampleSize: limitArg, autoDeleteBroken: autoDelete })
    .then((report) => {
      console.log("Catalog Health Report:", report);
      return pool.end();
    })
    .then(() => process.exit(0))
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}

module.exports = { checkCatalogHealth };
