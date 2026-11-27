const express = require("express");
const { askAI } = require("../services/aiManager");

const router = express.Router();

function generateFallbackWishes({
  occasion = "",
  relationship = "",
  recipientName = "",
  senderName = "",
  giftName = "",
}) {
  const to = recipientName ? recipientName : relationship || "người thương";
  const giftText = giftName
    ? ` Cùng với món quà (${giftName}), hy vọng sẽ mang đến thật nhiều niềm vui và nụ cười cho ${to}!`
    : "";

  let title = "Chúc Mừng Ngày Đặc Biệt! ✨";
  let mainWish = `Gửi tặng ${to} những điều tốt đẹp và bình yên nhất. Mong rằng mọi dự định và ước mơ của bạn sẽ sớm trở thành hiện thực.${giftText}`;
  let senderSign = senderName ? `Thân gửi, ${senderName}` : "Thương mến ❤️";

  const lowerOccasion = (occasion || "").toLowerCase();
  const lowerRel = (relationship || "").toLowerCase();

  if (lowerOccasion.includes("sinh nhật") || lowerOccasion.includes("birthday")) {
    title = `Chúc Mừng Sinh Nhật ${to}! 🎂`;
    if (
      lowerRel.includes("người yêu") ||
      lowerRel.includes("vợ") ||
      lowerRel.includes("chồng") ||
      lowerRel.includes("crush")
    ) {
      mainWish = `Chúc mừng sinh nhật tình yêu của anh/em! Tuổi mới chúc ${to} luôn xinh đẹp, rạng rỡ và hạnh phúc.${giftText}`;
      senderSign = senderName ? `Yêu ${to} thật nhiều, ${senderName}` : "Yêu em/anh nhiều ❤️";
    } else if (lowerRel.includes("bố") || lowerRel.includes("mẹ")) {
      mainWish = `Con chúc ${to} một ngày sinh nhật thật ấm áp, luôn dồi dào sức khỏe, bình an và hạnh phúc bên gia đình.${giftText}`;
      senderSign = senderName ? `Con của ${to}, ${senderName}` : `Con thương ${to} nhiều ❤️`;
    } else {
      mainWish = `Chúc ${to} bước sang tuổi mới luôn vui vẻ, rạng ngời, gặt hái thêm nhiều thành công mới!${giftText}`;
    }
  } else if (lowerOccasion.includes("valentine") || lowerOccasion.includes("kỷ niệm")) {
    title = `Gửi Người Thương Nhất! 💖`;
    mainWish = `Cảm ơn định mệnh đã mang em/anh đến bên cuộc đời này. Chúc cho tình yêu của chúng mình mãi bền chặt và ngập tràn hạnh phúc.${giftText}`;
    senderSign = senderName ? `Mãi bên nhau nhé, ${senderName}` : "Yêu thương đong đầy ❤️";
  } else if (lowerOccasion.includes("giáng sinh") || lowerOccasion.includes("noel")) {
    title = `Merry Christmas! 🎄✨`;
    mainWish = `Chúc ${to} một mùa Giáng sinh an lành, ấm áp bên những người thân yêu và đón năm mới ngập tràn may mắn.${giftText}`;
    senderSign = senderName ? `Ấm áp từ, ${senderName}` : "Merry Christmas ❄️";
  } else if (lowerOccasion.includes("phục sinh") || lowerOccasion.includes("easter")) {
    title = `Chúc Mừng Lễ Phục Sinh An Lành! 🐣🌸`;
    mainWish = `Chúc ${to} một mùa Phục Sinh tràn ngập niềm vui, hy vọng mới và những khoảnh khắc thật ngọt ngào.${giftText}`;
  } else if (lowerOccasion.includes("tốt nghiệp")) {
    title = `Chúc Mừng Tốt Nghiệp! 🎓🎉`;
    mainWish = `Chúc mừng ${to} đã hoàn thành xuất sắc chặng đường tuyệt vời! Chúc bạn tự tin tỏa sáng trên hành trình mới.${giftText}`;
  } else if (lowerOccasion.includes("8/3") || lowerOccasion.includes("20/10")) {
    title = `Chúc Mừng Ngày Của Phái Đẹp! 🌸`;
    mainWish = `Chúc ${to} một ngày thật nhiều niềm vui, luôn xinh đẹp, rạng rỡ và được yêu thương trọn vẹn.${giftText}`;
  }

  return {
    title,
    mainWish,
    senderSign,
    alternatives: [
      {
        id: "warm",
        label: "Chân thành & Ấm áp",
        text: `Chúc ${to} mỗi ngày trôi qua đều là một ngày ngập tràn tiếng cười, bình an và hạnh phúc bên những người thân thương.${giftText}`,
      },
      {
        id: "cute",
        label: "Hài hước & Đáng yêu",
        text: `Chúc mừng ${to}! Tuổi mới bớt lo âu, tiền đầy túi, tình đầy tim và luôn giữ nụ cười thật tươi nhé! 🎁`,
      },
      {
        id: "romantic",
        label: "Ngọt ngào & Tình cảm",
        text: `Có ${to} xuất hiện là món quà tuyệt vời nhất. Chúc cho nụ cười trên môi ${to} không bao giờ tắt! ❤️`,
      },
      {
        id: "poem",
        label: "Thơ 4 câu ý nghĩa",
        text: `Gửi trọn yêu thương một tấm lòng\nChúc ${to} vạn sự đẹp như mong\nNiềm vui rực rỡ như hoa nở\nHạnh phúc đong đầy trọn ước mong.`,
      },
    ],
  };
}

router.post("/generate-wishes", async (req, res) => {
  const payload = req.body || {};
  const fallback = generateFallbackWishes(payload);

  try {
    const {
      occasion = "",
      relationship = "",
      gender = "",
      age = "",
      recipientName = "",
      senderName = "",
      giftName = "",
      interests = [],
      description = "",
      tone = "Chân thành & Ấm áp",
    } = payload;

    const contextLines = [];
    if (occasion) contextLines.push(`- Dịp tặng: ${occasion}`);
    if (relationship) contextLines.push(`- Mối quan hệ: ${relationship}`);
    if (recipientName) contextLines.push(`- Tên người nhận: ${recipientName}`);
    if (senderName) contextLines.push(`- Tên người gửi: ${senderName}`);
    if (gender) contextLines.push(`- Giới tính: ${gender}`);
    if (age) contextLines.push(`- Độ tuổi: ${age}`);
    if (giftName) contextLines.push(`- Món quà tặng kèm: ${giftName}`);
    if (description) contextLines.push(`- Mô tả: ${description}`);
    if (interests && (Array.isArray(interests) ? interests.length : interests)) {
      contextLines.push(
        `- Sở thích: ${Array.isArray(interests) ? interests.join(", ") : interests}`
      );
    }
    if (tone) contextLines.push(`- Phong cách: ${tone}`);

    const prompt = `Bạn là chuyên gia viết thiệp chúc mừng cảm xúc bằng tiếng Việt.
THÔNG TIN:
${contextLines.join("\n") || "- Dịp chung: Chúc mừng một ngày đặc biệt"}

YÊU CẦU:
1. Văn phong tiếng Việt tự nhiên, ấm áp, đúng chất người Việt viết tay.
2. Phong cách chính: ${tone}.
3. Trả về JSON thuần túy (không markdown, không giải thích):
{
  "title": "Tiêu đề thiệp ngắn gọn kèm icon",
  "mainWish": "Lời chúc chính 2-4 câu truyền cảm...",
  "senderSign": "Ký tên ngắn gọn",
  "alternatives": [
    { "id": "warm", "label": "Chân thành & Ấm áp", "text": "..." },
    { "id": "cute", "label": "Hài hước & Dễ thương", "text": "..." },
    { "id": "romantic", "label": "Ngọt ngào & Lãng mạn", "text": "..." },
    { "id": "poem", "label": "Thơ 4 câu ý nghĩa", "text": "Dòng 1\\nDòng 2\\nDòng 3\\nDòng 4" }
  ]
}`;

    const raw = await askAI(prompt, { timeoutMs: 7000 });
    let cleaned = String(raw || "")
      .trim()
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/i, "")
      .trim();
    const fb = cleaned.indexOf("{");
    const lb = cleaned.lastIndexOf("}");
    if (fb !== -1 && lb > fb) cleaned = cleaned.slice(fb, lb + 1);

    const parsed = JSON.parse(cleaned);
    if (!parsed || !parsed.mainWish) throw new Error("Invalid card format");

    return res.json({
      success: true,
      card: {
        title: parsed.title || fallback.title,
        mainWish: parsed.mainWish,
        senderSign: parsed.senderSign || fallback.senderSign,
        alternatives:
          Array.isArray(parsed.alternatives) && parsed.alternatives.length > 0
            ? parsed.alternatives
            : fallback.alternatives,
      },
    });
  } catch (err) {
    console.warn("Card wishes AI fallback:", err.message);
    return res.json({ success: true, card: fallback, fallback: true });
  }
});

module.exports = router;
