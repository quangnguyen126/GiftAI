const express = require("express");
const pool = require("../db/mysql");
const { authenticateUser, requireAuth } = require("../middleware/auth");

const router = express.Router();

router.use(authenticateUser, requireAuth);

// Lấy danh sách nhắc lịch của người dùng
router.get("/", async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT id, person_name, relationship, gender, age_range, occasion, event_date, budget, interests, note, created_at
       FROM gift_reminders
       WHERE user_id = ?
       ORDER BY event_date ASC`,
      [req.user.id]
    );

    const reminders = rows.map((r) => ({
      ...r,
      event_date:
        r.event_date instanceof Date
          ? r.event_date.toISOString().slice(0, 10)
          : String(r.event_date || "").slice(0, 10),
      interests:
        typeof r.interests === "string"
          ? JSON.parse(r.interests || "[]")
          : r.interests || [],
    }));

    return res.json({ success: true, reminders });
  } catch (err) {
    console.error("GET /api/reminders error:", err.message);
    return res.status(500).json({
      success: false,
      message: "Không thể tải danh sách nhắc lịch.",
    });
  }
});

// Thêm lịch nhắc mới
router.post("/", async (req, res) => {
  try {
    const {
      person_name,
      relationship = "",
      gender = "",
      age_range = "",
      occasion = "Sinh nhật",
      event_date,
      budget = "",
      interests = [],
      note = "",
    } = req.body || {};

    if (!person_name || !event_date) {
      return res.status(400).json({
        success: false,
        message: "Vui lòng nhập tên người nhận và ngày sự kiện.",
      });
    }

    const [result] = await pool.query(
      `INSERT INTO gift_reminders
       (user_id, person_name, relationship, gender, age_range, occasion, event_date, budget, interests, note)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        req.user.id,
        String(person_name).trim().slice(0, 150),
        String(relationship || "").slice(0, 100),
        String(gender || "").slice(0, 30),
        String(age_range || "").slice(0, 80),
        String(occasion || "Sinh nhật").slice(0, 120),
        String(event_date).slice(0, 10),
        String(budget || "").slice(0, 100),
        JSON.stringify(Array.isArray(interests) ? interests : []),
        String(note || "").slice(0, 500),
      ]
    );

    return res.json({
      success: true,
      id: result.insertId,
      reminder: {
        id: result.insertId,
        person_name: String(person_name).trim(),
        relationship,
        gender,
        age_range,
        occasion,
        event_date: String(event_date).slice(0, 10),
        budget,
        interests: Array.isArray(interests) ? interests : [],
        note,
      },
    });
  } catch (err) {
    console.error("POST /api/reminders error:", err.message);
    return res.status(500).json({
      success: false,
      message: "Không thể lưu lịch nhắc.",
    });
  }
});

// Xóa lịch nhắc
router.delete("/:id", async (req, res) => {
  try {
    await pool.query("DELETE FROM gift_reminders WHERE id = ? AND user_id = ?", [
      req.params.id,
      req.user.id,
    ]);
    return res.json({ success: true, message: "Đã xóa lịch nhắc." });
  } catch (err) {
    console.error("DELETE /api/reminders error:", err.message);
    return res.status(500).json({
      success: false,
      message: "Không thể xóa lịch nhắc.",
    });
  }
});

module.exports = router;
