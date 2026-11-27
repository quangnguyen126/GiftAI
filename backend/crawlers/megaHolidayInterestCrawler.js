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
// BỘ CHỦ ĐỀ MỞ RỘNG ĐA DẠNG DỊP LỄ & SỞ THÍCH (MỤC TIÊU >= 4,000 SẢN PHẨM)
// =========================================================================
const MEGA_TOPICS = [
  // ==================== 1. GIÁNG SINH / NOEL (CHRISTMAS) ====================
  { query: "cây thông noel mini để bàn trang trí giáng sinh", category: "Quà Giáng Sinh & Lưu Niệm", tags: "giáng sinh noel christmas cây thông mini để bàn quà tặng bạn gái bạn bè đồng nghiệp" },
  { query: "hộp nhạc giáng sinh quả cầu tuyết noel", category: "Quà Giáng Sinh & Lưu Niệm", tags: "giáng sinh noel christmas hộp nhạc quả cầu tuyết phát nhạc lãng mạn bạn gái trẻ em" },
  { query: "gấu bông ông già noel tuần lộc giáng sinh", category: "Quà Giáng Sinh & Lưu Niệm", tags: "giáng sinh noel christmas gấu bông ông già noel tuần lộc bé gái bé trai bạn gái" },
  { query: "cốc sứ giáng sinh ly giữ nhiệt noel hộp quà", category: "Quà Giáng Sinh & Lưu Niệm", tags: "giáng sinh noel christmas cốc sứ ly sứ giữ nhiệt bạn bè đồng nghiệp văn phòng" },
  { query: "nến thơm giáng sinh tinh dầu thông quế hộp quà", category: "Quà Giáng Sinh & Lưu Niệm", tags: "giáng sinh noel christmas nến thơm tinh dầu thư giãn bạn gái người yêu đồng nghiệp" },
  { query: "khăn choàng len giáng sinh màu đỏ ấm áp", category: "Quà Giáng Sinh & Lưu Niệm", tags: "giáng sinh noel christmas khăn len khăn choàng ấm áp bạn gái bạn trai mẹ ông bà" },
  { query: "set tất vớ giáng sinh noel hộp quà tặng", category: "Quà Giáng Sinh & Lưu Niệm", tags: "giáng sinh noel christmas tất vớ len hộp quà dưới 200k bạn bè đồng nghiệp" },
  { query: "đèn trang trí giáng sinh dây đèn led ông già noel", category: "Quà Giáng Sinh & Lưu Niệm", tags: "giáng sinh noel christmas đèn trang trí đèn ngủ decor phòng" },
  { query: "bờm cài tóc sừng tuần lộc giáng sinh noel", category: "Quà Giáng Sinh & Lưu Niệm", tags: "giáng sinh noel christmas bờm tuần lộc cài tóc bé gái bạn gái dễ thương" },
  { query: "đồ chơi lego xếp hình giáng sinh ông già noel", category: "Quà Giáng Sinh & Lưu Niệm", tags: "giáng sinh noel christmas lego xếp hình đồ chơi bé trai bé gái thiếu nhi" },
  { query: "áo len giáng sinh sweater noel nam nữ", category: "Quà Giáng Sinh & Lưu Niệm", tags: "giáng sinh noel christmas áo len thời trang bạn gái bạn trai cặp đôi" },
  { query: "bánh quy bơ hộp thiếc quà giáng sinh noel", category: "Quà Giáng Sinh & Lưu Niệm", tags: "giáng sinh noel christmas bánh quy socola hộp quà gia đình đồng nghiệp" },

  // ==================== 2. LỄ PHỤC SINH (EASTER) ====================
  { query: "trứng phục sinh đồ chơi trang trí lễ phục sinh", category: "Quà Phục Sinh & Lễ Hội", tags: "phục sinh easter trứng phục sinh lễ phục sinh đồ chơi bé gái bé trai trẻ em" },
  { query: "gấu bông thỏ trắng thỏ hồng dễ thương phục sinh", category: "Quà Phục Sinh & Lễ Hội", tags: "phục sinh easter thỏ phục sinh gấu bông thỏ tai dài dễ thương bé gái bạn gái" },
  { query: "socola trứng kinder bất ngờ quà phục sinh cho bé", category: "Quà Phục Sinh & Lễ Hội", tags: "phục sinh easter socola trứng kinder đồ chơi bất ngờ trẻ em bé gái bé trai" },
  { query: "bộ tô màu vẽ trứng thủ công sáng tạo cho bé", category: "Quà Phục Sinh & Lễ Hội", tags: "phục sinh easter tô màu trứng sáng tạo handmade trẻ em học sinh tiểu học" },
  { query: "đèn ngủ hình thỏ dễ thương quà tặng phục sinh", category: "Quà Phục Sinh & Lễ Hội", tags: "phục sinh easter đèn ngủ hình thỏ dễ thương trang trí phòng ngủ bé gái bạn gái" },
  { query: "cốc sứ hình thỏ dễ thương quà tặng phục sinh", category: "Quà Phục Sinh & Lễ Hội", tags: "phục sinh easter cốc sứ hình thỏ dễ thương quà tặng bạn bè đồng nghiệp" },
  { query: "bánh kẹo socola thỏ phục sinh hộp quà ngọt ngào", category: "Quà Phục Sinh & Lễ Hội", tags: "phục sinh easter socola bánh kẹo ngọt ngào hộp quà trẻ em gia đình" },

  // ==================== 3. HALLOWEEN ====================
  { query: "đồ hóa trang halloween trẻ em phù thủy siêu nhân", category: "Quà Halloween & Hóa Trang", tags: "halloween hóa trang cosplay trẻ em bé trai bé gái phù thủy áo choàng" },
  { query: "mặt nạ halloween phát sáng đèn led kinh dị", category: "Quà Halloween & Hóa Trang", tags: "halloween mặt nạ led hóa trang nam nữ bạn bè độc lạ" },
  { query: "đèn bí ngô halloween trang trí bàn tiệc", category: "Quà Halloween & Hóa Trang", tags: "halloween đèn bí ngô trang trí lễ hội độc lạ" },
  { query: "kẹo dẻo mắt trolli kẹo mút halloween hộp quà", category: "Quà Halloween & Hóa Trang", tags: "halloween kẹo dẻo kẹo mút trẻ em bạn bè vui nhộn" },
  { query: "gấu bông halloween bí ngô ma dễ thương", category: "Quà Halloween & Hóa Trang", tags: "halloween gấu bông bí ngô dễ thương bạn gái bé gái" },
  { query: "cốc sứ hình bí ngô halloween quà tặng", category: "Quà Halloween & Hóa Trang", tags: "halloween cốc sứ bí ngô quà tặng văn phòng bạn bè" },

  // ==================== 4. BOY'S DAY (NGÀY CỦA CON TRAI 19/11 & 6/4) ====================
  { query: "mô hình lắp ráp gundam bandai chính hãng", category: "Đồ Chơi & Mô Hình", tags: "boy day ngày nam giới 19/11 mô hình gundam lắp ráp con trai bạn trai em trai anh trai gaming" },
  { query: "mô hình siêu xe kim loại tỉ lệ 1:24 trưng bày", category: "Đồ Chơi & Mô Hình", tags: "boy day ngày nam giới 19/11 mô hình xe hơi siêu xe trưng bày bạn trai em trai bố sếp" },
  { query: "đồng hồ thể thao nam casio g-shock chống nước", category: "Đồng Hồ & Phụ Kiện Nam", tags: "boy day ngày nam giới 19/11 đồng hồ nam thể thao bạn trai em trai anh trai chồng sinh nhật" },
  { query: "bật lửa zippo cao cấp khắc tên quà tặng nam", category: "Phụ Kiện Nam", tags: "boy day ngày nam giới 19/11 bật lửa phụ kiện nam lịch lãm chồng bạn trai bố anh trai" },
  { query: "kính mát nam phân cực chống tia uv thời trang", category: "Đồng Hồ & Phụ Kiện Nam", tags: "boy day ngày nam giới 19/11 kính mát nam thời trang bạn trai chồng anh trai bố" },
  { query: "túi đeo chéo nam da chống nước thời trang", category: "Phụ Kiện Nam", tags: "boy day ngày nam giới 19/11 túi đeo chéo nam bạn trai em trai anh trai sinh nhật" },
  { query: "giày sneaker thể thao nam năng động", category: "Thời Trang Nam", tags: "boy day ngày nam giới 19/11 giày thể thao nam thời trang bạn trai em trai anh trai" },
  { query: "nước hoa nam chính hãng chiết lưu hương lâu", category: "Nước Hoa Nam", tags: "boy day ngày nam giới 19/11 nước hoa nam lịch lãm bạn trai chồng anh trai sinh nhật" },
  { query: "dây chuyền nam bạc titan cá tính", category: "Phụ Kiện Nam", tags: "boy day ngày nam giới 19/11 dây chuyền nam vòng tay nam phụ kiện bạn trai em trai" },
  { query: "bộ dụng cụ sửa chữa đa năng bỏ túi cho nam", category: "Phụ Kiện Nam", tags: "boy day ngày nam giới 19/11 dụng cụ đa năng thiết thực bố chồng anh trai bạn trai" },

  // ==================== 5. VALENTINE (14/2 & VALENTINE TRẮNG 14/3) ====================
  { query: "hộp quà socola tươi nama chocolate valentine", category: "Quà Valentine & Kỷ Niệm", tags: "valentine 14/2 14/3 socola tươi nama ngọt ngào người yêu bạn gái bạn trai vợ chồng" },
  { query: "socola ferrero rocher hộp quà trái tim valentine", category: "Quà Valentine & Kỷ Niệm", tags: "valentine 14/2 14/3 socola ferrero hộp quà tình nhân người yêu kỷ niệm" },
  { query: "nhẫn đôi bạc 925 tình nhân khắc tên", category: "Quà Valentine & Kỷ Niệm", tags: "valentine 14/2 kỷ niệm nhẫn đôi bạc tình nhân người yêu bạn gái bạn trai" },
  { query: "vòng tay đôi nam châm cặp đôi tình yêu", category: "Quà Valentine & Kỷ Niệm", tags: "valentine 14/2 kỷ niệm vòng tay đôi cặp đôi người yêu bạn gái bạn trai" },
  { query: "đèn ngủ 3d mica khắc hình tình yêu kỷ niệm", category: "Quà Valentine & Kỷ Niệm", tags: "valentine 14/2 kỷ niệm đèn ngủ 3d lãng mạn người yêu bạn gái bạn trai" },
  { query: "hộp quà hoa hồng vĩnh cửu trong lồng kính đèn led", category: "Hoa & Quà Lãng Mạn", tags: "valentine 14/2 20/10 8/3 hoa hồng lồng kính lãng mạn bạn gái vợ người yêu" },
  { query: "cốc đôi tình nhân ly sứ cặp đôi hộp quà", category: "Quà Valentine & Kỷ Niệm", tags: "valentine 14/2 14/3 kỷ niệm cốc đôi cặp đôi người yêu vợ chồng" },
  { query: "album ảnh tự dán scrapbook kỷ niệm tình yêu", category: "Quà Lưu Niệm & Kỷ Niệm", tags: "valentine 14/2 kỷ niệm album ảnh handmade khung ảnh người yêu bạn thân" },
  { query: "set quà tặng gấu bông kèm hoa sáp hộp sang trọng", category: "Hoa & Quà Lãng Mạn", tags: "valentine 14/2 20/10 8/3 sinh nhật hộp quà gấu bông hoa sáp bạn gái người yêu" },
  { query: "bánh quy macaron hộp quà ngọt ngào valentine trắng", category: "Quà Valentine & Kỷ Niệm", tags: "valentine trắng 14/3 bánh ngọt hộp quà người yêu bạn gái bạn trai" },

  // ==================== 6. GAMING & CÔNG NGHỆ (CHO MỌI LỨA TUỔI - KỂ CẢ NGƯỜI LỚN TUỔI THÍCH GAMING!) ====================
  { query: "tay cầm chơi game không dây bluetooth pc điện thoại", category: "Gaming & Công Nghệ", tags: "gaming chơi game tay cầm gamepad pc console người lớn tuổi bạn trai em trai sinh nhật" },
  { query: "máy chơi game cầm tay retro 400 trò chơi cổ điển", category: "Gaming & Công Nghệ", tags: "gaming máy chơi game cầm tay retro tuổi thơ cổ điển người lớn tuổi trung niên bạn trai em trai trẻ em" },
  { query: "bàn phím cơ không dây gõ êm công thái học", category: "Gaming & Công Nghệ", tags: "gaming công nghệ bàn phím cơ không dây công thái học gõ êm người lớn tuổi văn phòng bạn trai em trai" },
  { query: "chuột gaming không dây siêu nhẹ pin trâu", category: "Gaming & Công Nghệ", tags: "gaming công nghệ chuột không dây pin trâu người lớn tuổi bạn trai em trai sinh nhật" },
  { query: "tai nghe chụp tai gaming âm thanh vòm êm tai", category: "Gaming & Công Nghệ", tags: "gaming âm nhạc tai nghe chụp tai êm tai chống ồn người lớn tuổi bạn trai em trai" },
  { query: "lót chuột cỡ lớn led rgb gaming bàn làm việc", category: "Gaming & Công Nghệ", tags: "gaming bàn làm việc lót chuột led rgb bàn phím bạn trai em trai đồng nghiệp" },
  { query: "ghế tựa lưng đệm ngồi công thái học cho game thủ", category: "Gaming & Công Nghệ", tags: "gaming sức khỏe gối tựa lưng đệm ngồi công thái học người lớn tuổi thích gaming văn phòng" },
  { query: "loa thanh soundbar gaming máy tính đèn led", category: "Gaming & Công Nghệ", tags: "gaming âm nhạc loa máy tính soundbar người lớn tuổi bạn trai em trai" },
  { query: "quạt tản nhiệt điện thoại sò lạnh chơi game", category: "Gaming & Công Nghệ", tags: "gaming công nghệ tản nhiệt điện thoại chơi game bạn trai em trai" },
  { query: "máy đọc sách kindle bao da phụ kiện công nghệ", category: "Công Nghệ & Phụ Kiện", tags: "công nghệ sách máy đọc sách đèn đọc sách người lớn tuổi bạn bè sếp" },

  // ==================== 7. ÂM NHẠC (MUSIC LOVERS) ====================
  { query: "loa bluetooth mini chính hãng jbl sony âm bass mạnh", category: "Công Nghệ & Âm Thanh", tags: "âm nhạc công nghệ loa bluetooth jbl sony nghe nhạc bạn trai bạn gái người lớn tuổi sinh nhật" },
  { query: "đàn kalimba 17 phím gỗ nguyên khối dễ chơi", category: "Âm Nhạc & Nhạc Cụ", tags: "âm nhạc nhạc cụ đàn kalimba thư giãn bạn gái em gái học sinh sinh viên sinh nhật" },
  { query: "đàn ukulele gỗ soprano kèm phụ kiện cho người mới", category: "Âm Nhạc & Nhạc Cụ", tags: "âm nhạc nhạc cụ đàn ukulele học sinh sinh viên bạn gái bạn trai em gái em trai" },
  { query: "tai nghe bluetooth chống ồn chụp tai sony edifier", category: "Công Nghệ & Âm Thanh", tags: "âm nhạc công nghệ tai nghe chụp tai chống ồn nghe nhạc bạn trai bạn gái đồng nghiệp người lớn tuổi" },
  { query: "đài radio cổ điển kết nối bluetooth cho người lớn tuổi", category: "Công Nghệ & Âm Thanh", tags: "âm nhạc radio cổ điển bluetooth nghe nhạc người lớn tuổi ông bà bố mẹ" },
  { query: "micro karaoke bluetooth không dây hát tại nhà", category: "Công Nghệ & Âm Thanh", tags: "âm nhạc micro karaoke giải trí gia đình bố mẹ người lớn tuổi bạn bè tiệc sinh nhật" },

  // ==================== 8. THỂ THAO & VẬN ĐỘNG (SPORTS - MỌI ĐỘ TUỔI) ====================
  { query: "vợt pickleball carbon chính hãng kèm bóng", category: "Thể Thao & Sức Khỏe", tags: "thể thao pickleball vợt thể thao vận động bạn trai bạn gái bố mẹ người lớn tuổi đồng nghiệp" },
  { query: "vợt cầu lông chính hãng yonex lining nhẹ bền", category: "Thể Thao & Sức Khỏe", tags: "thể thao cầu lông vợt cầu lông học sinh bạn trai bạn gái bố mẹ người lớn tuổi" },
  { query: "bóng đá size 5 chính hãng động lực cho nam trẻ em", category: "Thể Thao & Sức Khỏe", tags: "thể thao bóng đá bé trai con trai nhỏ tuổi em trai bạn trai boy day" },
  { query: "thảm tập yoga tpe cao cấp chống trượt 2 lớp", category: "Thể Thao & Sức Khỏe", tags: "thể thao yoga sức khỏe mẹ chị gái bạn gái phụ nữ trung niên người lớn tuổi" },
  { query: "dây nhảy thể thao thông minh đếm số vòng tập gym", category: "Thể Thao & Sức Khỏe", tags: "thể thao gym dây nhảy giảm cân bạn trai bạn gái học sinh dưới 200k" },
  { query: "túi trống thể thao đi tập gym du lịch chống nước", category: "Thể Thao & Sức Khỏe", tags: "thể thao gym du lịch túi trống nam nữ bạn trai anh trai boy day" },
  { query: "bộ dụng cụ tập tay bóp cơ giảm stress thể thao", category: "Thể Thao & Sức Khỏe", tags: "thể thao sức khỏe bóp tay tập cơ nam giới người lớn tuổi phục hồi" },
  { query: "đồng hồ thông minh thể thao đo nhịp tim chạy bộ", category: "Công Nghệ & Thể Thao", tags: "thể thao công nghệ smartwatch đo nhịp tim sức khỏe bạn trai bạn gái bố mẹ người lớn tuổi" },

  // ==================== 9. NGHỆ THUẬT / THỦ CÔNG / DIY ====================
  { query: "tranh tô màu theo số hóa khung gỗ tự vẽ nghệ thuật", category: "Nghệ Thuật & DIY", tags: "nghệ thuật diy vẽ tranh số hóa thư giãn bạn gái em gái chị gái mẹ người lớn tuổi" },
  { query: "mô hình nhà gỗ diy tự lắp ráp có đèn led", category: "Nghệ Thuật & DIY", tags: "nghệ thuật diy mô hình nhà gỗ lắp ráp tỉ mỉ bạn gái em gái học sinh sinh nhật" },
  { query: "bộ xếp hình hoa lego bó hoa trang trí để bàn", category: "Nghệ Thuật & DIY", tags: "nghệ thuật diy lego hoa bó hoa lắp ráp bạn gái em gái 20/10 8/3 valentine sinh nhật" },
  { query: "bộ dụng cụ đan len móc len handmade cho người mới", category: "Nghệ Thuật & DIY", tags: "nghệ thuật diy đan len móc len handmade bạn gái em gái mẹ phụ nữ" },
  { query: "bộ màu nước hộp thiếc vẽ tranh chuyên nghiệp", category: "Học Tập & Mỹ Thuật", tags: "nghệ thuật mỹ thuật màu nước vẽ tranh học sinh bé gái em gái sinh viên" },
  { query: "tranh đính đá tự làm khung để bàn nghệ thuật", category: "Nghệ Thuật & DIY", tags: "nghệ thuật diy tranh đính đá thư giãn mẹ bà người lớn tuổi bé gái em gái" },

  // ==================== 10. CAFE, TRÀ ĐẠO & NẤU ĂN ====================
  { query: "máy pha cà phê espresso mini cầm tay du lịch", category: "Văn Phòng & Cafe", tags: "cafe cà phê máy pha cà phê công nghệ bạn trai sếp đồng nghiệp bố du lịch" },
  { query: "bộ phin pha cà phê inox cao cấp kèm cà phê nguyên chất", category: "Văn Phòng & Cafe", tags: "cafe cà phê phin pha cà phê hộp quà bố ông sếp đồng nghiệp nam" },
  { query: "ấm rót cà phê cổ ngỗng pour over v60", category: "Văn Phòng & Cafe", tags: "cafe cà phê pour over pha chế bạn trai bạn gái đồng nghiệp đam mê cafe" },
  { query: "hộp quà trà sen tây hồ trà thái nguyên cao cấp", category: "Trà & Sức Khỏe", tags: "trà đạo trà sen trà thái nguyên biếu bố mẹ ông bà người lớn tuổi sếp tết 20/11" },
  { query: "bộ dao làm bếp nhật bản hộp quà nấu ăn", category: "Quà Tân Gia & Gia Dụng", tags: "nấu ăn bếp núc gia dụng tân gia mẹ vợ bố đam mê nấu ăn" },
  { query: "máy làm sữa hạt máy xay sinh tố mini cầm tay", category: "Quà Tân Gia & Gia Dụng", tags: "nấu ăn sức khỏe máy xay mini gia dụng bạn gái vợ mẹ tân gia" },
  { query: "nồi lẩu điện mini đa năng cho sinh viên văn phòng", category: "Quà Tân Gia & Gia Dụng", tags: "nấu ăn gia dụng sinh viên bạn bè tân gia dưới 500k" },

  // ==================== 11. DU LỊCH & CHỤP ẢNH ====================
  { query: "máy ảnh chụp lấy liền fujifilm instax mini chính hãng", category: "Công Nghệ & Nhiếp Ảnh", tags: "chụp ảnh nhiếp ảnh du lịch máy ảnh instax bạn gái em gái sinh nhật kỷ niệm" },
  { query: "gối cổ chữ u cao su non đi máy bay du lịch", category: "Du Lịch & Đời Sống", tags: "du lịch gối cổ cao su non văn phòng đồng nghiệp bạn bè người lớn tuổi" },
  { query: "túi đựng mỹ phẩm đồ cá nhân đi du lịch chống nước", category: "Du Lịch & Đời Sống", tags: "du lịch túi mỹ phẩm phụ kiện bạn gái chị gái mẹ đồng nghiệp dưới 200k" },
  { query: "gậy chụp ảnh tripod bluetooth có đèn trợ sáng", category: "Công Nghệ & Nhiếp Ảnh", tags: "chụp ảnh du lịch công nghệ gậy tripod bạn gái em gái gia đình" },
  { query: "bình giữ nhiệt lock&lock chính hãng du lịch thể thao", category: "Văn Phòng & Đời Sống", tags: "du lịch thể thao văn phòng bình giữ nhiệt lock&lock bạn bè đồng nghiệp thầy cô học sinh" },

  // ==================== 12. SÁCH HAY & TRUYỆN ĐA DẠNG LỨA TUỔI ====================
  { query: "sách đắc nhân tâm nhà giả kim hộp quà tặng", category: "Sách & Tri Thức", tags: "sách tri thức đắc nhân tâm nhà giả kim bạn bè đồng nghiệp học sinh sinh viên thầy cô" },
  { query: "truyện tranh doraemon bộ tập mới nhất cho thiếu nhi", category: "Sách & Truyện Thiếu Nhi", tags: "sách truyện tranh doraemon thiếu nhi bé trai bé gái con nhỏ tuổi sinh nhật 1/6" },
  { query: "sách chăm sóc sức khỏe dưỡng sinh cho người lớn tuổi", category: "Sách & Tri Thức", tags: "sách sức khỏe dưỡng sinh người lớn tuổi ông bà bố mẹ" },
  { query: "sách nấu ăn gia đình công thức làm bánh ngon", category: "Sách & Tri Thức", tags: "sách nấu ăn làm bánh mẹ vợ chị gái bạn gái đam mê ẩm thực" },
  { query: "bộ sách bách khoa tri thức khám phá khoa học cho bé", category: "Sách & Truyện Thiếu Nhi", tags: "sách khoa học bách khoa thiếu nhi bé trai bé gái tiểu học học sinh sinh nhật" },

  // ==================== 13. CỜ TƯỚNG / CỜ VUA / BOARD GAME (GIA ĐÌNH & NGƯỜI LỚN TUỔI) ====================
  { query: "bộ cờ tướng gỗ cao cấp hộp quà cho bố ông", category: "Sức Khỏe & Gia Đình", tags: "cờ tướng giải trí trí tuệ gaming bố ông người lớn tuổi trung niên ngày của cha tết" },
  { query: "bộ cờ vua nam châm gỗ cao cấp phát triển trí tuệ", category: "Đồ Chơi & Mô Hình", tags: "cờ vua board game trí tuệ trẻ em bé trai bé gái học sinh gia đình người lớn tuổi" },
  { query: "board game mèo nổ uno rút gỗ vui nhộn nhóm bạn", category: "Đồ Chơi & Mô Hình", tags: "board game gaming giải trí bạn bè sinh viên học sinh tiệc sinh nhật dưới 200k" },

  // ==================== 14. QUÀ 20/10, 8/3, TẾT, KHAI TRƯƠNG, TỐT NGHIỆP MỞ RỘNG ====================
  { query: "hộp quà tết cao cấp hạt dinh dưỡng rượu vang không cồn", category: "Quà Tết & Sức Khỏe", tags: "tết năm mới hộp quà tết hạt dinh dưỡng biếu bố mẹ ông bà sếp đối tác" },
  { query: "set quà tặng 20/10 8/3 nến thơm sổ tay bình giữ nhiệt", category: "Quà 20/10 & 8/3", tags: "20/10 8/3 phụ nữ hộp quà sang trọng bạn gái đồng nghiệp nữ cô giáo mẹ" },
  { query: "máy rửa mặt foreo halio làm sạch sâu chăm sóc da", category: "Mỹ Phẩm & Làm Đẹp", tags: "làm đẹp mỹ phẩm máy rửa mặt bạn gái vợ chị gái 20/10 8/3 sinh nhật" },
  { query: "nước hoa hồng toner serum dưỡng da chính hãng", category: "Mỹ Phẩm & Làm Đẹp", tags: "làm đẹp mỹ phẩm skincare dưỡng da bạn gái vợ chị gái mẹ 20/10 8/3" },
  { query: "tượng phong thủy kỳ lân tỳ hưu mạ vàng khai trương", category: "Quà Khai Trương & Phong Thủy", tags: "khai trương thăng chức phong thủy sếp đối tác tân gia" },
  { query: "bó hoa hướng dương tốt nghiệp kèm gấu bông cử nhân", category: "Quà Tốt Nghiệp", tags: "tốt nghiệp ra trường cử nhân hoa hướng dương gấu tốt nghiệp bạn bè em gái em trai" },
  { query: "bút ký parker picasso chính hãng khắc tên hộp quà", category: "Quà Công Sở & Tri Ân", tags: "20/11 thầy cô sếp thăng chức bút ký cao cấp văn phòng đồng nghiệp" },
  { query: "đồng hồ nữ chính hãng dây da mảnh thanh lịch", category: "Trang Sức & Phụ Kiện Nữ", tags: "thời trang nữ đồng hồ nữ thanh lịch bạn gái vợ chị gái cô giáo 20/10 8/3 sinh nhật" },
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

async function fetchTikiDirect(query, limit = 24) {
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
      return { items: [], status: res.status };
    }
    const ct = res.headers.get("content-type") || "";
    if (!ct.includes("application/json")) {
      return { items: [], status: "non-json" };
    }
    const data = await res.json();
    return { items: Array.isArray(data?.data) ? data.data : [], status: 200 };
  } catch (err) {
    return { items: [], status: err.message };
  } finally {
    clearTimeout(timer);
  }
}

async function runMegaCrawler() {
  const conn = await pool.getConnection();
  try {
    const [[{ startCount }]] = await conn.query(
      "SELECT COUNT(*) as startCount FROM scraped_products"
    );
    console.log(`=== MEGA HOLIDAY & INTEREST CRAWLER START ===`);
    console.log(`Current DB count: ${startCount} | Topics to fetch: ${MEGA_TOPICS.length}`);

    let totalInsertedOrUpdated = 0;
    let skippedTopics = 0;

    for (let i = 0; i < MEGA_TOPICS.length; i++) {
      const topic = MEGA_TOPICS[i];
      let res = await fetchTikiDirect(topic.query, 24);

      // Nếu bị rate-limit nhẹ (non-json hoặc 429), nghỉ 2.5s rồi thử lại 1 lần
      if (res.items.length === 0 && (res.status === 429 || res.status === "non-json")) {
        await sleep(2500);
        res = await fetchTikiDirect(topic.query, 24);
      }

      if (res.items.length === 0) {
        skippedTopics++;
        console.log(`[${i + 1}/${MEGA_TOPICS.length}] ⚠ "${topic.query}" -> 0 items (${res.status})`);
        await sleep(600);
        continue;
      }

      const rowsToInsert = [];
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

        rowsToInsert.push([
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
          `Gợi ý nổi bật cho chủ đề ${topic.category}`,
        ]);
      }

      if (rowsToInsert.length > 0) {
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
          [rowsToInsert]
        );
        totalInsertedOrUpdated += rowsToInsert.length;
      }

      if ((i + 1) % 10 === 0 || i === MEGA_TOPICS.length - 1) {
        const [[{ curCount }]] = await conn.query(
          "SELECT COUNT(*) as curCount FROM scraped_products"
        );
        console.log(
          `[${i + 1}/${MEGA_TOPICS.length}] Saved batch (${rowsToInsert.length}) | Total in DB: ${curCount}`
        );
      }

      // Nghỉ 450ms giữa mỗi request để tránh WAF chặn
      await sleep(450);
    }

    const [[{ finalCount }]] = await conn.query(
      "SELECT COUNT(*) as finalCount FROM scraped_products"
    );
    const [catBreakdown] = await conn.query(
      "SELECT category, COUNT(*) as cnt FROM scraped_products GROUP BY category ORDER BY cnt DESC LIMIT 30"
    );

    console.log(`\n================================================`);
    console.log(`DONE! Processed ${totalInsertedOrUpdated} items (skipped topics: ${skippedTopics})`);
    console.log(`DB grew from ${startCount} -> ${finalCount} products!`);
    console.log(`================================================`);
    console.table(catBreakdown);
  } finally {
    conn.release();
    await pool.end();
  }
}

if (require.main === module) {
  runMegaCrawler()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error("Mega crawler fatal error:", err);
      process.exit(1);
    });
}
