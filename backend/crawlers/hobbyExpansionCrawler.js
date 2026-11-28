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

// =========================================================================
// CÀO MỞ RỘNG 14 NHÓM SỞ THÍCH ĐA DẠNG (Vẽ, Nghe nhạc, Ăn uống, Thủ công,
// Trồng cây, Thú cưng, Cắm trại, Thiền/Spa, Điện ảnh/Anime, Board Game,
// Chạy bộ/Bơi/Đạp xe, Bullet Journal, Thiên văn/Khoa học, Câu cá)
// =========================================================================
const HOBBY_TOPICS = [
  // ==================== 1. VẼ & HỘI HỌA (DRAWING / PAINTING) ====================
  { query: "bảng vẽ điện tử wacom vẽ đồ họa", category: "Học Tập & Mỹ Thuật", tags: "vẽ hội họa bảng vẽ điện tử wacom thiết kế đồ họa mỹ thuật sinh nhật bạn bè học sinh" },
  { query: "bộ bút màu marker touchliit 60 80 màu vẽ tranh", category: "Học Tập & Mỹ Thuật", tags: "vẽ hội họa bút màu marker vẽ manga anime học sinh sinh viên bé gái bé trai" },
  { query: "bộ màu acrylic màu gouache vẽ tranh chuyên nghiệp", category: "Học Tập & Mỹ Thuật", tags: "vẽ hội họa màu acrylic màu gouache vẽ tranh sáng tạo nghệ thuật" },
  { query: "sổ vẽ màu nước sketch giấy dày 300gsm", category: "Học Tập & Mỹ Thuật", tags: "vẽ hội họa sổ vẽ màu nước sketchbook họa sĩ học sinh sinh viên" },
  { query: "giá vẽ tranh gỗ để bàn kèm khung canvas", category: "Nghệ Thuật & DIY", tags: "vẽ hội họa giá vẽ tranh gỗ khung canvas decor nghệ thuật" },
  { query: "bộ bút thư pháp calligraphy viết chữ đẹp hộp quà", category: "Sổ Tay & Bullet Journal", tags: "vẽ viết chữ đẹp thư pháp calligraphy nghệ thuật thầy cô bạn bè người lớn tuổi" },

  // ==================== 2. NGHE NHẠC & NHẠC CỤ (MUSIC & AUDIO) ====================
  { query: "tai nghe chụp tai marshall sony nghe nhạc cao cấp", category: "Công Nghệ & Âm Thanh", tags: "nghe nhạc âm nhạc tai nghe chụp tai audiophile bạn trai bạn gái sinh nhật" },
  { query: "loa bluetooth cổ điển vintage nghe nhạc decor phòng", category: "Công Nghệ & Âm Thanh", tags: "nghe nhạc âm nhạc loa bluetooth cổ điển vintage decor phòng người lớn tuổi bạn bè" },
  { query: "máy nghe nhạc mp3 hi-res nghe nhạc chuyên dụng", category: "Công Nghệ & Âm Thanh", tags: "nghe nhạc âm nhạc máy nghe nhạc mp3 tai nghe học sinh sinh viên chạy bộ" },
  { query: "kèn harmonica 10 lỗ chính hãng cho người mới", category: "Âm Nhạc & Nhạc Cụ", tags: "nghe nhạc âm nhạc nhạc cụ kèn harmonica gọn nhẹ sinh nhật bạn bè" },
  { query: "đàn kalimba 17 phím trong suốt acrylic kèm phụ kiện", category: "Âm Nhạc & Nhạc Cụ", tags: "nghe nhạc âm nhạc nhạc cụ đàn kalimba dễ chơi thư giãn bạn gái em gái" },
  { query: "đĩa than vinyl máy phát nhạc cổ điển trang trí", category: "Âm Nhạc & Nhạc Cụ", tags: "nghe nhạc âm nhạc đĩa than vinyl cổ điển sưu tầm bạn trai bạn gái sếp" },

  // ==================== 3. ĂN UỐNG, ĐỒ ĂN VẶT & LÀM BÁNH (FOODIE / BAKING) ====================
  { query: "hộp quà bánh kẹo nhập khẩu nhật bản mochi socola", category: "Ẩm Thực & Ăn Vặt", tags: "ăn uống ăn vặt bánh kẹo nhật bản mochi socola hộp quà bạn gái bạn bè trẻ em" },
  { query: "hộp quà trái cây sấy dẻo hạt dinh dưỡng cao cấp", category: "Ẩm Thực & Ăn Vặt", tags: "ăn uống healthy trái cây sấy hạt dinh dưỡng macca mẹ đồng nghiệp văn phòng người lớn tuổi" },
  { query: "bộ dụng cụ pha trà matcha nhật bản chổi chasen", category: "Ẩm Thực & Ăn Vặt", tags: "ăn uống matcha trà đạo nhật bản pha chế bạn gái đồng nghiệp giới trẻ" },
  { query: "máy nướng bánh mì bánh kẹp sandwich mini tại nhà", category: "Quà Tân Gia & Gia Dụng", tags: "ăn uống nấu ăn làm bánh máy nướng bánh mì tiện lợi bạn gái vợ gia đình" },
  { query: "bộ dụng cụ làm bánh khuôn nướng bánh ngọt tại nhà", category: "Quà Tân Gia & Gia Dụng", tags: "ăn uống làm bánh nấu ăn khuôn bánh bếp núc mẹ vợ chị gái bạn gái" },
  { query: "set gia vị đồ ăn vặt đặc sản đóng hộp quà tặng", category: "Ẩm Thực & Ăn Vặt", tags: "ăn uống đặc sản đồ ăn vặt hộp quà bạn bè đồng nghiệp tiệc sinh nhật" },
  { query: "hộp cơm giữ nhiệt văn phòng lock&lock nhật bản", category: "Văn Phòng & Đời Sống", tags: "ăn uống cơm trưa văn phòng hộp cơm giữ nhiệt đồng nghiệp bạn gái bạn trai mẹ" },

  // ==================== 4. ĐỒ THỦ CÔNG & HANDMADE (CRAFTS / DIY) ====================
  { query: "bộ thêu tay handmade khung thêu cho người mới", category: "Thủ Công & Handmade", tags: "đồ thủ công handmade thêu tay sáng tạo thư giãn bạn gái mẹ chị gái em gái" },
  { query: "bộ đất sét tự khô nặn tượng thủ công kèm màu vẽ", category: "Thủ Công & Handmade", tags: "đồ thủ công handmade đất sét tự khô nặn gốm sáng tạo bé gái học sinh bạn gái" },
  { query: "bộ nguyên liệu tự làm nến thơm handmade tại nhà", category: "Thủ Công & Handmade", tags: "đồ thủ công handmade tự làm nến thơm diy sáng tạo bạn gái cặp đôi" },
  { query: "bộ móc len thú bông amigurumi đầy đủ phụ kiện", category: "Thủ Công & Handmade", tags: "đồ thủ công handmade đan len móc len thú bông bạn gái em gái mẹ" },
  { query: "bộ con dấu sáp niêm phong thư cổ điển hộp quà", category: "Thủ Công & Handmade", tags: "đồ thủ công handmade con dấu sáp niêm phong thư vintage sáng tạo bạn gái học sinh" },
  { query: "giấy gấp origami nhật bản họa tiết nghệ thuật", category: "Thủ Công & Handmade", tags: "đồ thủ công handmade gấp giấy origami nghệ thuật trẻ em học sinh người lớn tuổi" },
  { query: "bộ đổ nhựa resin epoxy làm móc khóa trang sức diy", category: "Thủ Công & Handmade", tags: "đồ thủ công handmade resin diy móc khóa sáng tạo học sinh sinh viên" },

  // ==================== 5. TRỒNG CÂY & LÀM VƯỜN (GARDENING / PLANTS) ====================
  { query: "chậu cây gốm sứ mini trang trí bàn làm việc", category: "Trồng Cây & Làm Vườn", tags: "trồng cây làm vườn chậu cây sứ mini sen đá decor văn phòng mẹ bố người lớn tuổi" },
  { query: "bộ dụng cụ làm vườn mini chăm sóc cây cảnh hộp quà", category: "Trồng Cây & Làm Vườn", tags: "trồng cây làm vườn dụng cụ chăm cây bonsai bố mẹ ông bà người lớn tuổi" },
  { query: "bình tưới cây phun sương thủy tinh phong cách cổ điển", category: "Trồng Cây & Làm Vườn", tags: "trồng cây làm vườn bình tưới cây decor ban công mẹ chị gái bạn gái" },
  { query: "chậu cây tự tưới thông minh trồng cây để bàn", category: "Trồng Cây & Làm Vườn", tags: "trồng cây làm vườn chậu tự tưới thông minh văn phòng đồng nghiệp người lớn tuổi" },
  { query: "bộ tiểu cảnh terrarium chậu thủy tinh trồng sen đá", category: "Trồng Cây & Làm Vườn", tags: "trồng cây làm vườn terrarium sen đá tiểu cảnh để bàn bạn bè đồng nghiệp tân gia" },

  // ==================== 6. YÊU THÚ CƯNG (PET LOVERS - CHÓ / MÈO) ====================
  { query: "đèn ngủ hình mèo silicon cảm ứng đổi màu dễ thương", category: "Thú Cưng & Pet Lovers", tags: "thú cưng yêu mèo yêu chó đèn ngủ mèo dễ thương bạn gái bé gái em gái" },
  { query: "cốc sứ hình mèo nắp tai mèo dễ thương hộp quà", category: "Thú Cưng & Pet Lovers", tags: "thú cưng yêu mèo cốc sứ mèo văn phòng bạn gái bạn bè đồng nghiệp" },
  { query: "gối ôm hình mèo hoàng thượng chó corgi mềm mịn", category: "Thú Cưng & Pet Lovers", tags: "thú cưng yêu mèo yêu chó gối ôm mèo corgi gấu bông bạn gái bé gái" },
  { query: "bát ăn gốm sứ chống gù cao cấp cho chó mèo", category: "Thú Cưng & Pet Lovers", tags: "thú cưng nuôi mèo nuôi chó bát ăn gốm sứ quà tặng người yêu thú cưng" },
  { query: "đồ chơi thông minh tự động cho mèo chó giải trí", category: "Thú Cưng & Pet Lovers", tags: "thú cưng nuôi mèo nuôi chó đồ chơi cho mèo bạn bè nuôi thú cưng" },

  // ==================== 7. CẮM TRẠI, DÃ NGOẠI & PHƯỢT (CAMPING / OUTDOOR) ====================
  { query: "đèn lều cắm trại cổ điển retro sạc pin dã ngoại", category: "Cắm Trại & Dã Ngoại", tags: "cắm trại dã ngoại camping phượt đèn lều retro bạn trai bạn bè du lịch" },
  { query: "ghế xếp cắm trại dã ngoại gấp gọn chịu lực", category: "Cắm Trại & Dã Ngoại", tags: "cắm trại dã ngoại camping câu cá ghế xếp gấp gọn bố bạn trai người lớn tuổi" },
  { query: "thảm picnic dã ngoại chống thấm gấp gọn đẹp", category: "Cắm Trại & Dã Ngoại", tags: "cắm trại dã ngoại picnic du lịch gia đình bạn gái nhóm bạn" },
  { query: "bộ nồi dã ngoại cắm trại gấp gọn hợp kim nhôm", category: "Cắm Trại & Dã Ngoại", tags: "cắm trại dã ngoại phượt nấu ăn ngoài trời bạn trai đam mê du lịch" },
  { query: "bình giữ nhiệt dã ngoại dung tích lớn có quai xách", category: "Cắm Trại & Dã Ngoại", tags: "cắm trại dã ngoại du lịch thể thao bình giữ nhiệt bạn trai anh trai bố" },

  // ==================== 8. THIỀN, SPA & CHĂM SÓC BẢN THÂN (MINDFULNESS / WELLNESS) ====================
  { query: "thác khói trầm hương gốm sứ thiền định thư giãn", category: "Thiền & Chăm Sóc Bản Thân", tags: "thiền trầm hương thư giãn tâm linh người lớn tuổi bố mẹ sếp tân gia" },
  { query: "chuông xoay tây tạng đồng thiền định chữa lành", category: "Thiền & Chăm Sóc Bản Thân", tags: "thiền yoga chữa lành chuông xoay âm thanh thư giãn bạn gái mẹ người lớn tuổi" },
  { query: "set bom tắm bath bomb muối tắm thảo dược thư giãn", category: "Thiền & Chăm Sóc Bản Thân", tags: "spa thư giãn chăm sóc bản thân muối tắm bath bomb bạn gái vợ chị gái 20/10 8/3" },
  { query: "bịt mắt ngủ lụa tơ tằm kèm túi chườm mắt thảo dược", category: "Thiền & Chăm Sóc Bản Thân", tags: "ngủ ngon thư giãn lụa tơ tằm chườm mắt thảo dược mẹ bà văn phòng bạn gái" },
  { query: "bộ thanh lăn đá ngọc bích gua sha massage mặt", category: "Thiền & Chăm Sóc Bản Thân", tags: "spa làm đẹp thư giãn đá gua sha massage mặt bạn gái mẹ chị gái" },

  // ==================== 9. ĐIỆN ẢNH, ANIME & SƯU TẦM (CINEMA / ANIME / DECOR) ====================
  { query: "máy chiếu mini xem phim tại nhà kết nối điện thoại", category: "Công Nghệ & Giải Trí", tags: "xem phim điện ảnh máy chiếu mini giải trí tại nhà bạn trai bạn gái gia đình sinh nhật" },
  { query: "đèn hoàng hôn sunset lamp chiếu phòng ngủ decor", category: "Đèn Decor & Gaming", tags: "chụp ảnh decor phòng điện ảnh đèn hoàng hôn bạn gái em gái học sinh sinh viên" },
  { query: "hộp mù blindbox pop mart mô hình sưu tầm dễ thương", category: "Đồ Chơi & Mô Hình", tags: "sưu tầm anime blindbox pop mart dễ thương bạn gái em gái giới trẻ" },
  { query: "mô hình nhân vật anime one piece naruto trưng bày", category: "Đồ Chơi & Mô Hình", tags: "anime manga sưu tầm mô hình one piece naruto bạn trai em trai học sinh" },

  // ==================== 10. BOARD GAME, CỜ & TRÍ TUỆ (PUZZLES / CHESS / BOARD GAMES) ====================
  { query: "tranh ghép hình puzzle 1000 mảnh nghệ thuật phong cảnh", category: "Giải Trí & Board Game", tags: "trí tuệ ghép hình puzzle thư giãn gia đình bạn bè cặp đôi người lớn tuổi" },
  { query: "bộ cờ vua gỗ cao cấp nam châm giải trí trí tuệ", category: "Giải Trí & Board Game", tags: "cờ vua trí tuệ board game bố ông người lớn tuổi bé trai học sinh bạn bè" },
  { query: "bộ cờ tướng gỗ hương cao cấp hộp quà tặng ông bố", category: "Giải Trí & Board Game", tags: "cờ tướng trí tuệ bố ông người lớn tuổi trung niên tết ngày của cha" },
  { query: "board game catan splendor ma sói nhóm bạn vui nhộn", category: "Giải Trí & Board Game", tags: "board game gaming giải trí nhóm bạn sinh viên đồng nghiệp sinh nhật" },
  { query: "khối rubik tốc độ nam châm moyu gan thi đấu", category: "Giải Trí & Board Game", tags: "rubik trí tuệ giải trí học sinh bé trai em trai bạn bè" },

  // ==================== 11. CHẠY BỘ, ĐẠP XE, BƠI LỘI & GYM (FITNESS / OUTDOOR SPORTS) ====================
  { query: "kính bơi chống sương chống tia uv cao cấp chính hãng", category: "Thể Thao & Sức Khỏe", tags: "bơi lội thể thao kính bơi vận động nam nữ trẻ em sinh nhật" },
  { query: "đai chạy bộ đựng điện thoại bình nước thể thao", category: "Thể Thao & Sức Khỏe", tags: "chạy bộ marathon thể thao gym nam nữ bạn trai bạn gái đồng nghiệp" },
  { query: "đèn xe đạp sạc usb siêu sáng phụ kiện đạp xe", category: "Thể Thao & Sức Khỏe", tags: "đạp xe thể thao dã ngoại phụ kiện xe đạp nam giới bố bạn trai người lớn tuổi" },
  { query: "bộ dây kháng lực tập gym yoga tại nhà", category: "Thể Thao & Sức Khỏe", tags: "tập gym yoga thể thao sức khỏe bạn gái bạn trai mẹ văn phòng" },
  { query: "súng massage giãn cơ mini cầm tay cho người tập thể thao", category: "Sức Khỏe & Gia Đình", tags: "thể thao gym chạy bộ sức khỏe súng massage giãn cơ bố bạn trai người lớn tuổi" },

  // ==================== 12. VIẾT LÁCH, SỔ TAY & BULLET JOURNAL (STATIONERY) ====================
  { query: "sổ tay bullet journal chấm dot giấy dày chống thấm mực", category: "Sổ Tay & Bullet Journal", tags: "viết lách ghi chép bullet journal sổ tay học sinh sinh viên bạn gái đồng nghiệp" },
  { query: "bộ bút brush pen pastel highlight trang trí sổ tay", category: "Sổ Tay & Bullet Journal", tags: "viết lách bullet journal vẽ chữ bút màu pastel học sinh em gái bạn gái" },
  { query: "set sticker washi tape vintage trang trí nhật ký", category: "Sổ Tay & Bullet Journal", tags: "bullet journal thủ công nhật ký sticker washi tape bé gái em gái học sinh" },
  { query: "bút máy cao cấp ngòi êm kèm lọ mực hộp quà tặng", category: "Quà Công Sở & Tri Ân", tags: "viết lách bút máy thầy cô sếp nhà văn người lớn tuổi 20/11" },

  // ==================== 13. THIÊN VĂN, KHOA HỌC & KHÁM PHÁ (ASTRONOMY / SCIENCE) ====================
  { query: "kính thiên văn ngắm sao cho người mới trẻ em", category: "Khoa Học & Khám Phá", tags: "thiên văn khoa học khám phá kính thiên văn trẻ em bé trai học sinh bạn trai" },
  { query: "quả địa cầu phát sáng đèn ngủ để bàn làm việc", category: "Khoa Học & Khám Phá", tags: "khoa học địa lý khám phá quả địa cầu đèn ngủ học sinh sếp đồng nghiệp" },
  { query: "kính hiển vi mini học sinh khám phá khoa học", category: "Khoa Học & Khám Phá", tags: "khoa học stem khám phá kính hiển vi trẻ em bé trai bé gái học sinh" },
  { query: "con lắc newton đồng hồ cát từ tính trang trí bàn làm việc", category: "Khoa Học & Khám Phá", tags: "khoa học vật lý decor bàn làm việc đồng hồ cát sếp đồng nghiệp bạn trai" },

  // ==================== 14. CÂU CÁ & THÚ VUI NGOÀI TRỜI (FISHING) ====================
  { query: "cần câu cá gấp gọn mini bộ đầy đủ phụ kiện", category: "Câu Cá & Ngoài Trời", tags: "câu cá ngoài trời giải trí bố ông người lớn tuổi anh trai bạn trai" },
  { query: "hộp đựng phụ kiện mồi câu cá nhiều ngăn tiện lợi", category: "Câu Cá & Ngoài Trời", tags: "câu cá phụ kiện câu cá bố ông chú người lớn tuổi đam mê câu cá" },
  { query: "mũ rộng vành chống nắng câu cá dã ngoại thoáng khí", category: "Câu Cá & Ngoài Trời", tags: "câu cá dã ngoại cắm trại mũ chống nắng bố ông người lớn tuổi du lịch" },
];

const JUNK_FILTER = [
  "tã bỉm",
  "bỉm dán",
  "bỉm quần",
  "sữa bột",
  "giấy vệ sinh",
  "nước giặt",
  "bột giặt",
  "lau sàn",
  "rửa chén",
  "thuốc trừ",
  "phân bón",
  "máy nhắc chữ",
  "teleprompter",
  "quà tặng ngẫu nhiên không bán",
];

async function fetchTikiDirect(query, limit = 20) {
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
    if (!res.ok) return { items: [], status: res.status };
    const ct = res.headers.get("content-type") || "";
    if (!ct.includes("application/json")) return { items: [], status: "non-json" };
    const data = await res.json();
    return { items: Array.isArray(data?.data) ? data.data : [], status: 200 };
  } catch (err) {
    return { items: [], status: err.message };
  } finally {
    clearTimeout(timer);
  }
}

async function runHobbyCrawler() {
  const startArg = process.argv.find((a) => a.startsWith("--start="));
  const endArg = process.argv.find((a) => a.startsWith("--end="));
  const startIdx = Math.max(0, (startArg ? Number(startArg.split("=")[1]) : 1) - 1);
  const endIdx = Math.min(
    HOBBY_TOPICS.length,
    endArg ? Number(endArg.split("=")[1]) : HOBBY_TOPICS.length
  );

  const conn = await pool.getConnection();
  try {
    const [[{ startCount }]] = await conn.query(
      "SELECT COUNT(*) as startCount FROM scraped_products"
    );
    console.log(`=== 14-HOBBY EXPANSION CRAWLER START ===`);
    console.log(
      `Current DB: ${startCount} | Range: ${startIdx + 1}..${endIdx} / ${HOBBY_TOPICS.length}`
    );

    let processed = 0;
    let skipped = 0;
    let consecutiveLimited = 0;

    for (let i = startIdx; i < endIdx; i++) {
      const topic = HOBBY_TOPICS[i];
      let res = await fetchTikiDirect(topic.query, 20);

      // Nếu bị rate-limit tạm thời, dừng lịch sự để tránh gây tải lên máy chủ nguồn
      if (res.items.length === 0 && (res.status === 429 || res.status === "non-json")) {
        consecutiveLimited++;
        if (consecutiveLimited >= 2) {
          console.log(
            `  [Stopped politely due to rate-limit at topic ${i + 1}. Resume later with --start=${i}]`
          );
          break;
        }
        console.log(`  [Rate-limit backoff 25s at topic ${i + 1}]`);
        await sleep(25000);
        res = await fetchTikiDirect(topic.query, 20);
      }

      if (res.items.length === 0) {
        skipped++;
        console.log(`[${i + 1}/${HOBBY_TOPICS.length}] ⚠ "${topic.query}" -> 0 (${res.status})`);
        await sleep(2200);
        continue;
      }

      consecutiveLimited = 0;
      const rows = [];
      for (const item of res.items) {
        if (!item || !item.name || !item.price || item.price < 20000) continue;
        let image = item.thumbnail_url || "";
        if (!image || !image.startsWith("http") || image.includes("placeholder")) continue;
        image = image.replace("/cache/280x280/", "/cache/450x450/");

        const productUrl = item.url_path
          ? `https://tiki.vn/${String(item.url_path).replace(/^\//, "")}`
          : "";
        if (!productUrl) continue;

        const nameLower = normalizeKeyword(item.name);
        if (JUNK_FILTER.some((j) => nameLower.includes(j))) continue;

        const enrichedKeyword = normalizeKeyword(
          `${topic.query} | ${topic.category} | ${topic.tags}`
        ).slice(0, 490);
        const prodKey = createProductKey("Tiki", productUrl, item.name).slice(0, 490);
        const rating = item.rating_average ? Number(item.rating_average) : 4.8;
        const score = Math.min(98, Math.max(82, Math.round(rating * 19)));

        rows.push([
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
          enrichedKeyword,
          score,
          `Gợi ý quà tặng đúng sở thích: ${topic.category}`,
        ]);
      }

      if (rows.length > 0) {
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
          [rows]
        );
        processed += rows.length;
      }

      if ((i + 1) % 5 === 0 || i === endIdx - 1) {
        const [[{ curCount }]] = await conn.query(
          "SELECT COUNT(*) as curCount FROM scraped_products"
        );
        console.log(
          `[${i + 1}/${HOBBY_TOPICS.length}] Saved batch (${rows.length}) | Total in DB: ${curCount}`
        );
      }

      // Pacing lịch sự: 2.2s mỗi request
      await sleep(2200);
    }

    const [[{ finalCount }]] = await conn.query(
      "SELECT COUNT(*) as finalCount FROM scraped_products"
    );
    const [catBreakdown] = await conn.query(
      "SELECT category, COUNT(*) as cnt FROM scraped_products GROUP BY category ORDER BY cnt DESC LIMIT 35"
    );

    console.log(`\n================================================`);
    console.log(`DONE! Processed ${processed} hobby items (skipped: ${skipped})`);
    console.log(`DB grew from ${startCount} -> ${finalCount} products!`);
    console.log(`================================================`);
    console.table(catBreakdown);
  } finally {
    conn.release();
    await pool.end();
  }
}

if (require.main === module) {
  runHobbyCrawler()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error("Hobby crawler fatal error:", err);
      process.exit(1);
    });
}
