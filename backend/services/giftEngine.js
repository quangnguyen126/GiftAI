const crypto = require("crypto");
const pool = require("../db/mysql");

// =====================================================
// TEXT & URL NORMALIZATION UTILITIES
// =====================================================

function normalizeKeyword(value) {
  return String(value || "")
    .normalize("NFC")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

function stripDiacritics(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D");
}

// Bảng phục hồi cụm từ tiếng Việt KHÔNG DẤU -> CÓ DẤU an toàn theo ngữ cảnh (ưu tiên cụm dài trước, tránh nhầm đồng âm như "cho"/"chó", "me"/"mẹ"/"mê", "bo"/"bố"/"bộ")
const NO_ACCENT_PHRASE_MAP = [
  // Cụm văn hóa / dân tộc / quốc tịch / vùng miền (ưu tiên dài trước)
  ["nguoi phuong tay", "người phương tây"],
  ["khach nuoc ngoai", "khách nước ngoài"],
  ["nguoi nuoc ngoai", "người nước ngoài"],
  ["ban nuoc ngoai", "bạn nước ngoài"],
  ["sep nuoc ngoai", "sếp nước ngoài"],
  ["doi tac nuoc ngoai", "đối tác nước ngoài"],
  ["nguoi ngoai quoc", "người ngoại quốc"],
  ["dan toc thieu so", "dân tộc thiểu số"],
  ["ban nguoi tay", "bạn người tày"],
  ["dan toc tay", "dân tộc tày"],
  ["nguoi tay", "người tày"],
  ["nguoi nung", "người nùng"],
  ["dan toc nung", "dân tộc nùng"],
  ["nguoi thai", "người thái"],
  ["dan toc thai", "dân tộc thái"],
  ["nguoi mong", "người mông"],
  ["dan toc mong", "dân tộc mông"],
  ["nguoi muong", "người mường"],
  ["nguoi dao", "người dao"],
  ["nguoi e de", "người ê đê"],
  ["nguoi cham", "người chăm"],
  ["nguoi nhat ban", "người nhật bản"],
  ["ban nguoi nhat", "bạn người nhật"],
  ["sep nguoi nhat", "sếp người nhật"],
  ["nguoi nhat", "người nhật"],
  ["nhat ban", "nhật bản"],
  ["ban nhat", "bạn nhật"],
  ["sep nhat", "sếp nhật"],
  ["doi tac nhat", "đối tác nhật"],
  ["o nhat", "ở nhật"],
  ["nguoi han quoc", "người hàn quốc"],
  ["ban nguoi han", "bạn người hàn"],
  ["sep nguoi han", "sếp người hàn"],
  ["nguoi han", "người hàn"],
  ["han quoc", "hàn quốc"],
  ["ban han", "bạn hàn"],
  ["sep han", "sếp hàn"],
  ["doi tac han", "đối tác hàn"],
  ["o han", "ở hàn"],
  ["nguoi trung quoc", "người trung quốc"],
  ["nguoi trung", "người trung"],
  ["trung quoc", "trung quốc"],
  ["dai loan", "đài loan"],
  ["nguoi hoa", "người hoa"],
  ["nguoi chau au", "người châu âu"],
  ["nguoi my", "người mỹ"],
  ["nguoi anh", "người anh"],
  ["nguoi phap", "người pháp"],
  ["nguoi duc", "người đức"],
  ["nguoi uc", "người úc"],
  ["o my", "ở mỹ"],
  ["o chau au", "ở châu âu"],
  ["o uc", "ở úc"],
  ["mien nui", "miền núi"],
  ["vung cao", "vùng cao"],
  ["tay bac", "tây bắc"],
  ["dong bac", "đông bắc"],
  ["tay nguyen", "tây nguyên"],
  ["mien bac", "miền bắc"],
  ["mien trung", "miền trung"],
  ["mien nam", "miền nam"],
  ["mien tay", "miền tây"],
  ["ha noi", "hà nội"],
  ["hai phong", "hải phòng"],
  ["quang ninh", "quảng ninh"],
  ["ngoai bac", "ngoài bắc"],
  ["cao bang", "cao bằng"],
  ["lang son", "lạng sơn"],
  ["ha giang", "hà giang"],
  ["lao cai", "lào cai"],
  ["son la", "sơn la"],
  ["dien bien", "điện biên"],
  ["yen bai", "yên bái"],
  ["bac kan", "bắc kạn"],
  ["tuyen quang", "tuyên quang"],
  ["thai nguyen", "thái nguyên"],
  ["da nang", "đà nẵng"],
  ["hoi an", "hội an"],
  ["quang nam", "quảng nam"],
  ["quy nhon", "quy nhơn"],
  ["nghe an", "nghệ an"],
  ["thanh hoa", "thanh hóa"],
  ["sai gon", "sài gòn"],
  ["ho chi minh", "hồ chí minh"],
  ["can tho", "cần thơ"],
  ["vung tau", "vũng tàu"],
  ["binh duong", "bình dương"],
  ["dong nai", "đồng nai"],
  ["mua dong", "mùa đông"],
  ["troi lanh", "trời lạnh"],
  ["o hue", "ở huế"],

  // Mối quan hệ & Độ tuổi (tránh nhầm "me" với "mê", "bo" với "bộ", "cho" với "chó")
  ["nguoi yeu cu", "người yêu cũ"],
  ["nguoi yeu", "người yêu"],
  ["nguoi lon tuoi", "người lớn tuổi"],
  ["nguoi cao tuoi", "người cao tuổi"],
  ["nguoi gia", "người già"],
  ["trung nien", "trung niên"],
  ["con gai nho tuoi", "con gái nhỏ tuổi"],
  ["con trai nho tuoi", "con trai nhỏ tuổi"],
  ["nho tuoi", "nhỏ tuổi"],
  ["ban gai", "bạn gái"],
  ["ban trai", "bạn trai"],
  ["ban than", "bạn thân"],
  ["dong nghiep", "đồng nghiệp"],
  ["vo yeu", "vợ yêu"],
  ["chong yeu", "chồng yêu"],
  ["em gai", "em gái"],
  ["chi gai", "chị gái"],
  ["con gai", "con gái"],
  ["be gai", "bé gái"],
  ["be trai", "bé trai"],
  ["tre em", "trẻ em"],
  ["thieu nhi", "thiếu nhi"],
  ["bo me", "bố mẹ"],
  ["ba me", "ba mẹ"],
  ["ong ba", "ông bà"],
  ["ong noi", "ông nội"],
  ["ong ngoai", "ông ngoại"],
  ["ba noi", "bà nội"],
  ["ba ngoai", "bà ngoại"],
  ["thay giao", "thầy giáo"],
  ["co giao", "cô giáo"],
  ["thay co", "thầy cô"],
  ["sep nam", "sếp nam"],
  ["sep nu", "sếp nữ"],
  ["tang sep", "tặng sếp"],
  ["cho sep", "cho sếp"],
  ["doi tac", "đối tác"],
  ["hoc sinh", "học sinh"],
  ["sinh vien", "sinh viên"],
  ["ngay cua me", "ngày của mẹ"],
  ["ngay cua cha", "ngày của cha"],
  ["ngay cua bo", "ngày của bố"],
  ["tang me", "tặng mẹ"],
  ["cho me", "cho mẹ"],
  ["me chong", "mẹ chồng"],
  ["me vo", "mẹ vợ"],
  ["me toi", "mẹ tôi"],
  ["tang bo", "tặng bố"],
  ["cho bo", "cho bố"],
  ["bo chong", "bố chồng"],
  ["bo vo", "bố vợ"],
  ["bo toi", "bố tôi"],
  ["tang vo", "tặng vợ"],
  ["cho vo", "cho vợ"],
  ["tang chong", "tặng chồng"],
  ["cho chong", "cho chồng"],
  ["tang ong", "tặng ông"],
  ["cho ong", "cho ông"],
  ["tang ba", "tặng bà"],
  ["cho ba", "cho bà"],
  ["cho ban", "cho bạn"],
  ["tang ban", "tặng bạn"],
  ["nguoi dan ong", "người đàn ông"],
  ["dan ong", "đàn ông"],
  ["phu nu viet nam", "phụ nữ việt nam"],
  ["quoc te phu nu", "quốc tế phụ nữ"],
  ["quoc te nam gioi", "quốc tế nam giới"],
  ["ngay cua con trai", "ngày của con trai"],
  ["phu nu", "phụ nữ"],
  ["nam gioi", "nam giới"],
  ["phai manh", "phái mạnh"],
  ["phai dep", "phái đẹp"],

  // Dịp lễ
  ["sinh nhat", "sinh nhật"],
  ["giang sinh", "giáng sinh"],
  ["phuc sinh", "phục sinh"],
  ["tot nghiep", "tốt nghiệp"],
  ["ra truong", "ra trường"],
  ["cu nhan", "cử nhân"],
  ["tan gia", "tân gia"],
  ["nha moi", "nhà mới"],
  ["khai truong", "khai trương"],
  ["ky niem", "kỷ niệm"],
  ["ki niem", "kỷ niệm"],
  ["nha giao", "nhà giáo"],
  ["qua tet", "quà tết"],
  ["bieu tet", "biếu tết"],
  ["ngay tet", "ngày tết"],
  ["dip tet", "dịp tết"],
  ["nam moi", "năm mới"],
  ["le tinh nhan", "lễ tình nhân"],
  ["valentine trang", "valentine trắng"],
  ["xin loi", "xin lỗi"],
  ["lam lanh", "làm lành"],
  ["hoa giai", "hòa giải"],
  ["chua lanh", "chữa lành"],
  ["thang chuc", "thăng chức"],
  ["ngay cuoi", "ngày cưới"],
  ["hoa trang", "hóa trang"],
  ["bi ngo", "bí ngô"],

  // Ngân sách
  ["khong qua", "không quá"],
  ["toi da", "tối đa"],
  ["toi thieu", "tối thiểu"],
  ["tro len", "trở lên"],
  ["gia re", "giá rẻ"],
  ["tiet kiem", "tiết kiệm"],
  ["kinh phi", "kinh phí"],
  ["ngan sach", "ngân sách"],
  ["binh dan", "bình dân"],
  ["dat tien", "đắt tiền"],
  ["hang hieu", "hàng hiệu"],
  ["tam gia", "tầm giá"],
  ["duoi", "dưới"],
  ["tren", "trên"],
  ["khoang", "khoảng"],
  ["trieu", "triệu"],
  ["nghin", "nghìn"],
  ["ngan", "ngàn"],

  // Chơi đàn & Nhạc cụ & Âm nhạc
  ["choi dan", "chơi đàn"],
  ["danh dan", "đánh đàn"],
  ["tap dan", "tập đàn"],
  ["hoc dan", "học đàn"],
  ["thich dan", "thích đàn"],
  ["me dan", "mê đàn"],
  ["nhac cu", "nhạc cụ"],
  ["trong cajon", "trống cajon"],
  ["danh trong", "đánh trống"],
  ["choi trong", "chơi trống"],
  ["thoi sao", "thổi sáo"],
  ["sao truc", "sáo trúc"],
  ["nghe nhac", "nghe nhạc"],
  ["am nhac", "âm nhạc"],
  ["thich nhac", "thích nhạc"],
  ["me nhac", "mê nhạc"],
  ["ca hat", "ca hát"],
  ["dia than", "đĩa than"],
  ["may nghe nhac", "máy nghe nhạc"],

  // Thú cưng & Động vật (xử lý tinh tế "cho"/"chó" và "me"/"mê"!)
  ["thich meo", "thích mèo"],
  ["yeu meo", "yêu mèo"],
  ["nuoi meo", "nuôi mèo"],
  ["me meo", "mê mèo"],
  ["con meo", "con mèo"],
  ["hinh meo", "hình mèo"],
  ["meo con", "mèo con"],
  ["meo hoang thuong", "mèo hoàng thượng"],
  ["meo than tai", "mèo thần tài"],
  ["meo no", "mèo nổ"],
  ["cu meo", "cú mèo"],
  ["thich cho", "thích chó"],
  ["yeu cho", "yêu chó"],
  ["nuoi cho", "nuôi chó"],
  ["me cho", "mê chó"],
  ["con cho", "con chó"],
  ["cho cung", "chó cưng"],
  ["cun cung", "cún cưng"],
  ["hinh cho", "hình chó"],
  ["cho meo", "chó mèo"],
  ["thu cung", "thú cưng"],
  ["nuoi thu", "nuôi thú"],
  ["dong vat", "động vật"],
  ["chuot hamster", "chuột hamster"],
  ["chuot lang nuoc", "chuột lang nước"],
  ["chuot lang", "chuột lang"],
  ["chuot bach", "chuột bạch"],
  ["bo u", "bọ ú"],
  ["nhim kieng", "nhím kiểng"],
  ["thich vit", "thích vịt"],
  ["yeu vit", "yêu vịt"],
  ["con vit", "con vịt"],
  ["vit vang", "vịt vàng"],
  ["vit con", "vịt con"],
  ["hinh vit", "hình vịt"],
  ["ga con", "gà con"],
  ["con ga", "con gà"],
  ["thich ga", "thích gà"],
  ["yeu ga", "yêu gà"],
  ["hinh ga", "hình gà"],
  ["con tho", "con thỏ"],
  ["thich tho", "thích thỏ"],
  ["yeu tho", "yêu thỏ"],
  ["nuoi tho", "nuôi thỏ"],
  ["tho bong", "thỏ bông"],
  ["gau truc", "gấu trúc"],
  ["con heo", "con heo"],
  ["heo hong", "heo hồng"],
  ["heo bong", "heo bông"],
  ["heo dat", "heo đất"],
  ["thich heo", "thích heo"],
  ["chim canh cut", "chim cánh cụt"],
  ["canh cut", "cánh cụt"],
  ["chim vet", "chim vẹt"],
  ["nuoi chim", "nuôi chim"],
  ["thich chim", "thích chim"],
  ["thich vet", "thích vẹt"],
  ["nuoi ca", "nuôi cá"],
  ["ca canh", "cá cảnh"],
  ["be ca", "bể cá"],
  ["ho ca", "hồ cá"],
  ["thuy sinh", "thủy sinh"],
  ["ca map", "cá mập"],
  ["rua bien", "rùa biển"],
  ["con rua", "con rùa"],
  ["nuoi rua", "nuôi rùa"],
  ["thich rua", "thích rùa"],
  ["bach tuoc", "bạch tuộc"],
  ["hai cau", "hải cẩu"],
  ["rai ca", "rái cá"],
  ["khung long", "khủng long"],
  ["con cao", "con cáo"],
  ["con soc", "con sóc"],
  ["ky lan", "kỳ lân"],

  // Các sở thích phổ biến
  ["do thu cong", "đồ thủ công"],
  ["thu cong", "thủ công"],
  ["theu tay", "thêu tay"],
  ["dan len", "đan len"],
  ["moc len", "móc len"],
  ["dat set", "đất sét"],
  ["tu lam nen", "tự làm nến"],
  ["con dau sap", "con dấu sáp"],
  ["gap giay", "gấp giấy"],
  ["kheo tay", "khéo tay"],
  ["nha go diy", "nhà gỗ diy"],
  ["ve tranh", "vẽ tranh"],
  ["thich ve", "thích vẽ"],
  ["me ve", "mê vẽ"],
  ["tap ve", "tập vẽ"],
  ["hoi hoa", "hội họa"],
  ["my thuat", "mỹ thuật"],
  ["to mau", "tô màu"],
  ["mau nuoc", "màu nước"],
  ["bang ve", "bảng vẽ"],
  ["gia ve", "giá vẽ"],
  ["so ve", "sổ vẽ"],
  ["tranh so hoa", "tranh số hóa"],
  ["tranh dinh da", "tranh đính đá"],
  ["doc sach", "đọc sách"],
  ["thich sach", "thích sách"],
  ["me sach", "mê sách"],
  ["doc truyen", "đọc truyện"],
  ["thich truyen", "thích truyện"],
  ["truyen tranh", "truyện tranh"],
  ["truyen co tich", "truyện cổ tích"],
  ["tieu thuyet", "tiểu thuyết"],
  ["the thao", "thể thao"],
  ["da bong", "đá bóng"],
  ["bong da", "bóng đá"],
  ["da banh", "đá banh"],
  ["cau long", "cầu lông"],
  ["bong ro", "bóng rổ"],
  ["bong ban", "bóng bàn"],
  ["bong chuyen", "bóng chuyền"],
  ["chay bo", "chạy bộ"],
  ["dap xe", "đạp xe"],
  ["boi loi", "bơi lội"],
  ["di boi", "đi bơi"],
  ["truot van", "trượt ván"],
  ["vo thuat", "võ thuật"],
  ["tap gym", "tập gym"],
  ["van dong", "vận động"],
  ["the duc", "thể dục"],
  ["cau ca", "câu cá"],
  ["di cau", "đi câu"],
  ["can cau", "cần câu"],
  ["cam trai", "cắm trại"],
  ["da ngoai", "dã ngoại"],
  ["leo nui", "leo núi"],
  ["di phuot", "đi phượt"],
  ["ngoai troi", "ngoài trời"],
  ["du lich", "du lịch"],
  ["trong cay", "trồng cây"],
  ["lam vuon", "làm vườn"],
  ["cay canh", "cây cảnh"],
  ["sen da", "sen đá"],
  ["chau cay", "chậu cây"],
  ["nau an", "nấu ăn"],
  ["lam banh", "làm bánh"],
  ["nha bep", "nhà bếp"],
  ["noi tro", "nội trợ"],
  ["an uong", "ăn uống"],
  ["an vat", "ăn vặt"],
  ["do an", "đồ ăn"],
  ["am thuc", "ẩm thực"],
  ["banh keo", "bánh kẹo"],
  ["trai cay say", "trái cây sấy"],
  ["dac san", "đặc sản"],
  ["ca phe", "cà phê"],
  ["pha che", "pha chế"],
  ["tra dao", "trà đạo"],
  ["uong tra", "uống trà"],
  ["thich tra", "thích trà"],
  ["chup anh", "chụp ảnh"],
  ["chup hinh", "chụp hình"],
  ["nhiep anh", "nhiếp ảnh"],
  ["may anh", "máy ảnh"],
  ["dien anh", "điện ảnh"],
  ["phim anh", "phim ảnh"],
  ["may chieu", "máy chiếu"],
  ["choi game", "chơi game"],
  ["thich game", "thích game"],
  ["me game", "mê game"],
  ["game thu", "game thủ"],
  ["cong nghe", "công nghệ"],
  ["ghep hinh", "ghép hình"],
  ["co vua", "cờ vua"],
  ["co tuong", "cờ tướng"],
  ["danh co", "đánh cờ"],
  ["choi co", "chơi cờ"],
  ["xep hinh", "xếp hình"],
  ["lap rap", "lắp ráp"],
  ["tri tue", "trí tuệ"],
  ["ma soi", "ma sói"],
  ["lam dep", "làm đẹp"],
  ["my pham", "mỹ phẩm"],
  ["trang diem", "trang điểm"],
  ["cham soc da", "chăm sóc da"],
  ["cham soc ban than", "chăm sóc bản thân"],
  ["thoi trang", "thời trang"],
  ["phoi do", "phối đồ"],
  ["mac dep", "mặc đẹp"],
  ["nen thom", "nến thơm"],
  ["tinh dau", "tinh dầu"],
  ["thu gian", "thư giãn"],
  ["tram huong", "trầm hương"],
  ["chuong xoay", "chuông xoay"],
  ["muoi tam", "muối tắm"],
  ["gau bong", "gấu bông"],
  ["thu bong", "thú bông"],
  ["thien van", "thiên văn"],
  ["khoa hoc", "khoa học"],
  ["kham pha", "khám phá"],
  ["vu tru", "vũ trụ"],
  ["ngam sao", "ngắm sao"],
  ["kinh thien van", "kính thiên văn"],
  ["kinh hien vi", "kính hiển vi"],
  ["viet lach", "viết lách"],
  ["nhat ky", "nhật ký"],
  ["so tay", "sổ tay"],
  ["ghi chep", "ghi chép"],
  ["thu phap", "thư pháp"],

  // Tên món đồ cụ thể (Explicit items)
  ["son moi", "son môi"],
  ["son kem", "son kem"],
  ["son duong", "son dưỡng"],
  ["nuoc hoa", "nước hoa"],
  ["hoa sap", "hoa sáp"],
  ["hoa hong", "hoa hồng"],
  ["bo hoa", "bó hoa"],
  ["day chuyen", "dây chuyền"],
  ["vong tay", "vòng tay"],
  ["lac tay", "lắc tay"],
  ["bong tai", "bông tai"],
  ["trang suc", "trang sức"],
  ["tui xach", "túi xách"],
  ["vi da", "ví da"],
  ["vi nu", "ví nữ"],
  ["vi nam", "ví nam"],
  ["that lung", "thắt lưng"],
  ["dong ho", "đồng hồ"],
  ["may rua mat", "máy rửa mặt"],
  ["kem duong", "kem dưỡng"],
  ["sua tam", "sữa tắm"],
  ["may say toc", "máy sấy tóc"],
  ["guong trang diem", "gương trang điểm"],
  ["kep toc", "kẹp tóc"],
  ["tui chuom", "túi chườm"],
  ["may cao rau", "máy cạo râu"],
  ["ao polo", "áo polo"],
  ["ao so mi", "áo sơ mi"],
  ["ca vat", "cà vạt"],
  ["ban phim", "bàn phím"],
  ["chuot gaming", "chuột gaming"],
  ["tay cam choi game", "tay cầm chơi game"],
  ["sac du phong", "sạc dự phòng"],
  ["may massage", "máy massage"],
  ["goi massage", "gối massage"],
  ["bon ngam chan", "bồn ngâm chân"],
  ["may do huyet ap", "máy đo huyết áp"],
  ["yen sao", "yến sào"],
  ["hong sam", "hồng sâm"],
  ["nhan sam", "nhân sâm"],
  ["tra hoa", "trà hoa"],
  ["tra o long", "trà ô long"],
  ["am chen", "ấm chén"],
  ["khan choang", "khăn choàng"],
  ["khan lua", "khăn lụa"],
  ["khan len", "khăn len"],
  ["cai ao", "cài áo"],
  ["but ky", "bút ký"],
  ["binh giu nhiet", "bình giữ nhiệt"],
  ["cap da", "cặp da"],
  ["coc su", "cốc sứ"],
  ["goi tua lung", "gối tựa lưng"],
  ["bat dia", "bát đĩa"],
  ["noi chien", "nồi chiên"],
  ["qua cau tuyet", "quả cầu tuyết"],
  ["hop nhac", "hộp nhạc"],
  ["khung anh", "khung ảnh"],
  ["tham tap yoga", "thảm tập yoga"],
  ["vot cau long", "vợt cầu lông"],
  ["den ban", "đèn bàn"],
  ["den ngu", "đèn ngủ"],
  ["bup be", "búp bê"],
  ["xe dieu khien", "xe điều khiển"],
  ["bo qua", "bộ quà"],
  ["hop qua", "hộp quà"],
  ["tim qua", "tìm quà"],
  ["qua tang", "quà tặng"],
  ["tang qua", "tặng quà"],
  ["mua qua", "mua quà"],
  ["goi y", "gợi ý"],
  ["thich", "thích"],
  ["tuoi", "tuổi"],
  ["meo", "mèo"],
];

const NO_ACCENT_REGEX_LIST = NO_ACCENT_PHRASE_MAP.map(([plain, accented]) => ({
  plain,
  accented,
  re: new RegExp(
    `(^|[\\s,.;:!?()/\\\\-])${plain.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?=[\\s,.;:!?()/\\\\-]|$)`,
    "g"
  ),
}));

function restoreVietnameseDiacriticsForNLU(value) {
  let text = normalizeKeyword(value);
  if (!text) return "";
  // Xử lý "tam 300k" / "tam 1 trieu" mà không ảnh hưởng "sua tam" / "muoi tam"
  text = text.replace(/(^|\s)tam(?=\s+\d)/g, "$1tầm");
  // Chỉ áp dụng các quy tắc thay thế cho các cụm ASCII không dấu, hoàn toàn giữ nguyên các từ đã có dấu chuẩn
  for (let i = 0; i < NO_ACCENT_REGEX_LIST.length; i++) {
    const item = NO_ACCENT_REGEX_LIST[i];
    if (!text.includes(item.plain)) continue;
    text = text.replace(item.re, `$1${item.accented}`);
  }
  return text.replace(/\s+/g, " ").trim();
}

function normalizeUrl(value) {
  if (!value) return "";
  let url = String(value).trim();
  if (url.startsWith("//")) url = `https:${url}`;
  if (url.startsWith("/")) url = `https://www.lazada.vn${url}`;
  return url;
}

function normalizeImageUrl(value) {
  if (!value) return "";
  let image = String(value).trim();
  if (image.startsWith("data:")) return "";
  if (image.startsWith("//")) image = `https:${image}`;
  if (image.startsWith("/")) image = `https://www.lazada.vn${image}`;
  if (image.includes("placeholder") || image.includes("default-product")) return "";
  if (image.match(/_[0-9]+x[0-9]+q[0-9]+$/i)) image = `${image}.jpg`;
  return image;
}

function createStableId(platform, url, name) {
  return crypto
    .createHash("sha1")
    .update(`${platform}|${url || ""}|${name || ""}`)
    .digest("hex");
}

function createProductKey(product) {
  const platform = normalizeKeyword(product.platform || "unknown");
  const url = normalizeUrl(product.url || "");
  const name = normalizeKeyword(product.name || "");
  if (url) return `${platform}|${url}`;
  return `${platform}|${name}`;
}

function hasWholeWord(text, word) {
  if (!text || !word) return false;
  const padded = ` ${String(text)
    .replace(/[.,!?;:()[\]{}"'/\\-]/g, " ")
    .replace(/\s+/g, " ")} `;
  return padded.includes(` ${word} `);
}

function getInterestText(interests) {
  if (!Array.isArray(interests)) return "";
  return interests.filter(Boolean).join(", ");
}

const GENERIC_GIFT_STOPWORDS = new Set([
  "quà",
  "quà tặng",
  "món quà",
  "tặng",
  "tặng quà",
  "dịp",
  "nhân dịp",
  "cho",
  "tìm",
  "tìm quà",
  "mua",
  "mua quà",
  "gợi ý",
  "sản phẩm",
  "đồ",
  "món đồ",
  "nhỏ xinh",
  "cute",
  "ý nghĩa",
  "thiết thực",
  "cao cấp",
  "sang trọng",
  "chính hãng",
  "hộp quà",
  "set quà",
]);

function isGenericStopword(term) {
  const norm = normalizeKeyword(term);
  return !norm || norm.length < 2 || GENERIC_GIFT_STOPWORDS.has(norm);
}

function parsePrice(value) {
  if (value === null || value === undefined) return null;
  if (typeof value === "number") {
    return Number.isFinite(value) && value > 0 ? value : null;
  }
  let text = String(value).toLowerCase().replace(/\s+/g, " ").trim();
  if (!text) return null;

  const kMatch = text.match(/([0-9]+(?:[.,][0-9]+)?)\s*(?:k|nghìn|ngàn)\b/i);
  if (kMatch) {
    const num = parseFloat(kMatch[1].replace(/,/g, "."));
    if (!Number.isNaN(num)) return Math.round(num * 1000);
  }
  const trMatch = text.match(/([0-9]+(?:[.,][0-9]+)?)\s*(?:tr|triệu|củ)\b/i);
  if (trMatch) {
    const num = parseFloat(trMatch[1].replace(/,/g, "."));
    if (!Number.isNaN(num)) return Math.round(num * 1000000);
  }

  text = text
    .replace(/-\s*\d+%/g, "")
    .replace(/\d+%\s*off/gi, "")
    .replace(/\d+%/g, "");

  const attachedCurrencyMatch =
    text.match(/(?:₫|đ|vnd|vnđ)\s*([0-9]{1,3}(?:[.,][0-9]{3})+|[0-9]+)/i) ||
    text.match(/([0-9]{1,3}(?:[.,][0-9]{3})+|[0-9]+)\s*(?:₫|đ|vnd|vnđ)/i);
  if (attachedCurrencyMatch && attachedCurrencyMatch[1]) {
    const number = Number(attachedCurrencyMatch[1].replace(/[.,]/g, ""));
    if (!Number.isNaN(number) && number >= 500) return number;
  }

  const thousandMatch = text.match(/\b([0-9]{1,3}(?:[.,][0-9]{3})+)\b/);
  if (thousandMatch && thousandMatch[1]) {
    const number = Number(thousandMatch[1].replace(/[.,]/g, ""));
    if (!Number.isNaN(number) && number >= 500) return number;
  }

  const directNumMatch = text.match(/^\s*([0-9]+)(?:\.[0-9]+)?\s*$/);
  if (directNumMatch) {
    const number = Number(directNumMatch[1]);
    if (!Number.isNaN(number) && number >= 500) return number;
  }
  return null;
}

function normalizeProduct(product = {}) {
  const platform = product.platform || product.source || "Unknown";
  const name = String(product.name || "Sản phẩm").normalize("NFC").trim();
  let price = product.price;

  if (typeof price === "string") {
    const trimmedPrice = price.trim();
    if (/^\d+\.\d+$/.test(trimmedPrice)) {
      price = parseFloat(trimmedPrice);
    } else {
      price = parsePrice(trimmedPrice);
    }
  }
  if (typeof price !== "number" || Number.isNaN(price) || price <= 0) {
    price = null;
  } else {
    price = Math.round(price);
  }

  let score = Number(product.score);
  if (Number.isNaN(score) || score < 0) score = 0;
  if (score > 100) score = 100;

  return {
    id: String(product.id || createStableId(platform, product.url, name)),
    name,
    price,
    currency: product.currency || "VND",
    image: normalizeImageUrl(product.image || ""),
    url: normalizeUrl(product.url || ""),
    condition: product.condition || product.condition_name || "New",
    shipping: product.shipping || "",
    shippingCurrency:
      product.shippingCurrency || product.shipping_currency || "VND",
    location: product.location || "Vietnam",
    category: product.category || "Product",
    score,
    reason: product.reason || "",
    platform,
    source: product.source || platform,
  };
}

function getTitleSignature(name) {
  const words = normalizeKeyword(name)
    .replace(/\[[^\]]*\]/g, " ")
    .replace(
      /[^a-z0-9àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ\s]/gi,
      " "
    )
    .split(/\s+/)
    .filter((w) => w.length > 1 && !GENERIC_GIFT_STOPWORDS.has(w));
  return words.slice(0, 5).join(" ");
}

function getProductSubType(nameNorm, categoryNorm) {
  if (nameNorm.includes("nước hoa")) return "nuoc_hoa";
  if (nameNorm.includes("dây chuyền") || nameNorm.includes("vòng cổ")) return "day_chuyen";
  if (nameNorm.includes("lắc tay") || nameNorm.includes("vòng tay")) return "vong_tay";
  if (nameNorm.includes("bông tai") || nameNorm.includes("hoa tai") || nameNorm.includes("khuyên tai")) return "bong_tai";
  if (nameNorm.includes("nhẫn")) return "nhan";
  if (nameNorm.includes("son ") || nameNorm.startsWith("son") || nameNorm.includes("lipstick")) return "son_moi";
  if (nameNorm.includes("búp bê") || nameNorm.includes("barbie")) return "bup_be";
  if (nameNorm.includes("nấu ăn") || nameNorm.includes("nhà bếp")) return "do_choi_nau_an";
  if (nameNorm.includes("hạt cườm") || nameNorm.includes("làm vòng")) return "handmade_be";
  if (nameNorm.includes("tô màu") || nameNorm.includes("sáp màu") || nameNorm.includes("bút chì màu") || nameNorm.includes("màu vẽ") || nameNorm.includes("màu sáp")) return "mau_ve";
  if (nameNorm.includes("bảng vẽ") || nameNorm.includes("bàn vẽ")) return "bang_ve";
  if (nameNorm.includes("hộp bút") || nameNorm.includes("hộp đựng bút") || nameNorm.includes("bóp viết")) return "hop_but";
  if (nameNorm.includes("kẹp tóc") || nameNorm.includes("cột tóc") || nameNorm.includes("bờm tóc") || nameNorm.includes("cài tóc")) return "kep_toc";
  if (nameNorm.includes("trụ cào móng") || nameNorm.includes("bàn cào móng") || nameNorm.includes("cào móng")) return "cao_mong_meo";
  if (nameNorm.includes("bể cá") || nameNorm.includes("hồ cá")) return "be_ca_mini";
  if (nameNorm.includes("hamster") && (nameNorm.includes("wheel") || nameNorm.includes("bánh xe") || nameNorm.includes("vòng xoay") || nameNorm.includes("đĩa chạy"))) return "hamster_wheel";
  if (nameNorm.includes("hamster") && (nameNorm.includes("lồng") || nameNorm.includes("chuồng") || nameNorm.includes("nhà ") || nameNorm.includes("biệt thự"))) return "hamster_house";
  if (nameNorm.includes("hamster") && (nameNorm.includes("cầu trượt") || nameNorm.includes("xích đu") || nameNorm.includes("bập bênh") || nameNorm.includes("đồ chơi") || nameNorm.includes("ống chui"))) return "hamster_toy";
  if (nameNorm.includes("đèn ngủ") || nameNorm.includes("đèn led") || nameNorm.includes("đèn bàn")) return "den_ngu";
  if (nameNorm.includes("móc khóa") || nameNorm.includes("móc khoá") || nameNorm.includes("keychain")) return "moc_khoa";
  if (nameNorm.includes("túi tote") || nameNorm.includes("túi vải")) return "tui_tote";
  if (nameNorm.includes("cốc sứ") || nameNorm.includes("ly sứ") || nameNorm.includes("ca sứ")) return "coc_su";
  if (nameNorm.includes("balo phi hành gia") || nameNorm.includes("túi vận chuyển")) return "balo_pet";
  if (nameNorm.includes("bát ăn") || nameNorm.includes("chén ăn")) return "bat_an_pet";
  if ((nameNorm.includes("nệm") || nameNorm.includes("ổ nằm") || nameNorm.includes("nhà cho mèo") || nameNorm.includes("nhà cho chó") || nameNorm.includes("nhà cây")) && (nameNorm.includes("mèo") || nameNorm.includes("chó") || nameNorm.includes("thú cưng"))) return "nha_nem_pet";
  if ((nameNorm.includes("đồ chơi") || nameNorm.includes("cần câu mèo") || nameNorm.includes("catnip")) && (nameNorm.includes("mèo") || nameNorm.includes("chó") || nameNorm.includes("thú cưng"))) return "do_choi_pet";
  if (nameNorm.includes("gối ôm")) return "goi_om";
  if (nameNorm.includes("balo") || nameNorm.includes("cặp sách")) return "balo";
  if (nameNorm.includes("đồng hồ")) return "dong_ho";
  if (nameNorm.includes("gấu bông") || nameNorm.includes("thú nhồi bông") || nameNorm.includes("thú bông") || nameNorm.includes("capybara")) return "gau_bong";
  if (nameNorm.includes("lego") || nameNorm.includes("xếp hình") || nameNorm.includes("lắp ráp") || nameNorm.includes("lắp ghép")) return "lap_rap";
  if (nameNorm.includes("xe điều khiển") || nameNorm.includes("ô tô điều khiển")) return "xe_dieu_khien";
  if (nameNorm.includes("khủng long") || nameNorm.includes("robot") || nameNorm.includes("siêu nhân")) return "robot_khung_long";
  if (nameNorm.includes("rubik")) return "rubik";
  if (nameNorm.includes("scooter") || nameNorm.includes("xe trượt")) return "scooter";
  if (nameNorm.includes("truyện") || nameNorm.includes("sách")) return "sach_truyen";
  if (nameNorm.includes("nến thơm") || nameNorm.includes("tinh dầu")) return "nen_tinh_dau";
  if (nameNorm.includes("hoa sáp") || nameNorm.includes("hoa hồng") || nameNorm.includes("bó hoa")) return "hoa_qua";
  if (nameNorm.includes("túi xách") || nameNorm.includes("túi đeo")) return "tui_xach";
  if (nameNorm.includes("ví da") || nameNorm.includes("ví nam") || nameNorm.includes("ví nữ") || nameNorm.includes("bóp")) return "vi_bop";
  if (nameNorm.includes("thắt lưng") || nameNorm.includes("dây nịt")) return "that_lung";
  if (nameNorm.includes("tai nghe")) return "tai_nghe";
  if (nameNorm.includes("bàn phím")) return "ban_phim";
  if (nameNorm.includes("chuột") && !nameNorm.includes("hamster") && !nameNorm.includes("chuột lang")) return "chuot";
  if (nameNorm.includes("máy massage") || nameNorm.includes("gối massage") || nameNorm.includes("đai massage")) return "massage";
  if (nameNorm.includes("bồn ngâm chân") || nameNorm.includes("chậu ngâm chân")) return "ngam_chan";
  if (nameNorm.includes("huyết áp")) return "huyet_ap";
  if (nameNorm.includes("yến sào") || nameNorm.includes("yến chưng") || nameNorm.includes("tổ yến")) return "yen_sao";
  if (nameNorm.includes("hồng sâm") || nameNorm.includes("nhân sâm") || nameNorm.includes("đông trùng")) return "sam_dong_trung";
  if (nameNorm.includes("ấm chén") || nameNorm.includes("bộ trà")) return "am_chen";
  if (nameNorm.includes("trà ")) return "tra";
  if (nameNorm.includes("khăn")) return "khan";
  if (nameNorm.includes("bút ký")) return "but_ky";
  if (nameNorm.includes("bút máy")) return "but_may";
  if (nameNorm.includes("thư pháp") || nameNorm.includes("calligraphy") || nameNorm.includes("brush pen")) return "calligraphy_pen";
  if (nameNorm.includes("washi tape") || nameNorm.includes("sticker")) return "washi_sticker";
  if (nameNorm.includes("sổ vẽ") || nameNorm.includes("sketch")) return "so_ve";
  if (nameNorm.includes("sổ tay") || nameNorm.includes("bullet journal")) return "so_tay";
  if (nameNorm.includes("bình giữ nhiệt") || nameNorm.includes("ly giữ nhiệt")) return "binh_giu_nhiet";
  if (nameNorm.includes("hộp cơm")) return "hop_com";
  if (nameNorm.includes("cạo râu")) return "cao_rau";
  if (nameNorm.includes("wacom") || nameNorm.includes("bảng vẽ điện tử")) return "wacom_ve";
  if (nameNorm.includes("marker") || nameNorm.includes("acrylic") || nameNorm.includes("gouache") || nameNorm.includes("màu nước")) return "mau_hoa_si";
  if (nameNorm.includes("giá vẽ") || nameNorm.includes("canvas")) return "gia_ve";
  if (nameNorm.includes("thêu tay") || nameNorm.includes("khung thêu")) return "theu_tay";
  if (nameNorm.includes("đất sét")) return "dat_set";
  if (nameNorm.includes("làm nến")) return "lam_nen";
  if (nameNorm.includes("móc len") || nameNorm.includes("đan len") || nameNorm.includes("amigurumi")) return "moc_len";
  if (nameNorm.includes("con dấu sáp")) return "dau_sap";
  if (nameNorm.includes("origami")) return "origami";
  if (nameNorm.includes("resin")) return "resin_diy";
  if (nameNorm.includes("chậu cây") || nameNorm.includes("terrarium")) return "chau_cay";
  if (nameNorm.includes("làm vườn")) return "dung_cu_vuon";
  if (nameNorm.includes("bình tưới")) return "binh_tuoi";
  if (nameNorm.includes("bát ăn") && (nameNorm.includes("chó") || nameNorm.includes("mèo"))) return "bat_an_pet";
  if (nameNorm.includes("đèn lều") || nameNorm.includes("lều cắm trại")) return "leu_camping";
  if (nameNorm.includes("ghế xếp")) return "ghe_xep";
  if (nameNorm.includes("thảm picnic")) return "tham_picnic";
  if (nameNorm.includes("nồi dã ngoại")) return "noi_da_ngoai";
  if (nameNorm.includes("trầm hương") || nameNorm.includes("thác khói")) return "tram_huong";
  if (nameNorm.includes("chuông xoay")) return "chuong_xoay";
  if (nameNorm.includes("bath bomb") || nameNorm.includes("bom tắm") || nameNorm.includes("muối tắm")) return "bath_bomb";
  if (nameNorm.includes("bịt mắt ngủ") || nameNorm.includes("chườm mắt")) return "bit_mat_ngu";
  if (nameNorm.includes("gua sha") || nameNorm.includes("lăn đá")) return "gua_sha";
  if (nameNorm.includes("máy chiếu")) return "may_chieu";
  if (nameNorm.includes("blindbox") || nameNorm.includes("pop mart")) return "blindbox";
  if (nameNorm.includes("ghép hình") || nameNorm.includes("puzzle")) return "puzzle";
  if (nameNorm.includes("cờ vua")) return "co_vua";
  if (nameNorm.includes("cờ tướng")) return "co_tuong";
  if (nameNorm.includes("board game") || nameNorm.includes("catan") || nameNorm.includes("ma sói") || nameNorm.includes("mèo nổ")) return "board_game";
  if (nameNorm.includes("kính thiên văn")) return "kinh_thien_van";
  if (nameNorm.includes("quả địa cầu")) return "qua_dia_cau";
  if (nameNorm.includes("kính hiển vi")) return "kinh_hien_vi";
  if (nameNorm.includes("con lắc") || nameNorm.includes("đồng hồ cát")) return "khoa_hoc_decor";
  if (nameNorm.includes("cần câu")) return "can_cau";
  if (nameNorm.includes("mồi câu") || nameNorm.includes("hộp đựng phụ kiện")) return "phu_kien_cau";
  if (nameNorm.includes("harmonica")) return "harmonica";
  if (nameNorm.includes("kalimba")) return "kalimba";
  if (nameNorm.includes("ukulele")) return "ukulele";
  if (nameNorm.includes("guitar") || nameNorm.includes("ghi ta")) {
    if (nameNorm.includes("capo") || nameNorm.includes("tuner") || nameNorm.includes("lên dây") || nameNorm.includes("bao đàn") || nameNorm.includes("giá đỡ")) {
      return "instrument_acc";
    }
    return "guitar";
  }
  if (nameNorm.includes("piano") || nameNorm.includes("organ") || nameNorm.includes("melodion")) return "piano_organ";
  if (nameNorm.includes("violin")) return "violin";
  if (nameNorm.includes("cajon") || nameNorm.includes("sáo trúc") || nameNorm.includes("sáo recorder") || nameNorm.includes("xylophone")) return "drum_flute";
  if (nameNorm.includes("capo") || nameNorm.includes("máy lên dây") || nameNorm.includes("tuner") || nameNorm.includes("giá đỡ đàn") || nameNorm.includes("bao đàn") || nameNorm.includes("metronome")) return "instrument_acc";
  if (nameNorm.includes("đĩa than") || nameNorm.includes("vinyl")) return "dia_than";
  if (nameNorm.includes("máy nghe nhạc")) return "may_nghe_nhac";
  if (nameNorm.includes("matcha") || nameNorm.includes("chasen")) return "matcha";
  if (nameNorm.includes("trái cây sấy") || nameNorm.includes("hạt dinh dưỡng")) return "trai_cay_say";
  if (nameNorm.includes("bánh") || nameNorm.includes("mochi") || nameNorm.includes("kẹo")) return "banh_keo";
  if (nameNorm.includes("kính bơi")) return "kinh_boi";
  if (nameNorm.includes("đai chạy bộ")) return "dai_chay_bo";
  if (nameNorm.includes("đèn xe đạp")) return "den_xe_dap";
  if (nameNorm.includes("dây kháng lực")) return "day_khang_luc";
  return categoryNorm || "other";
}

// =====================================================
// 1. PRODUCT CLASSIFIER (ĐÚNG QUÀ - BAO GỒM CẢ TRẺ EM / BÉ GÁI / BÉ TRAI / NGƯỜI LỚN TUỔI)
// =====================================================

const KNOWN_GOOD_DB_CATEGORIES = new Set([
  "Đồ Chơi Bé Gái & Búp Bê",
  "Đồ Chơi & Mô Hình",
  "Học Tập & Mỹ Thuật",
  "Đồ Dùng & Phụ Kiện Bé",
  "Sách & Truyện Thiếu Nhi",
  "Gấu Bông & Quà Cute",
  "Quà Phục Sinh & Lễ Hội",
  "Âm Nhạc & Nhạc Cụ",
  "Nghệ Thuật & DIY",
  "Du Lịch & Đời Sống",
  "Quà Khai Trương & Phong Thủy",
  "Quà Tết & Sức Khỏe",
  "Quà Sức Khỏe Cao Cấp",
  "Sức Khỏe & Gia Đình",
  "Chăm Sóc Sức Khỏe",
  "Quà Tốt Nghiệp",
  "Quà Valentine & Kỷ Niệm",
  "Hoa & Quà Lãng Mạn",
  "Nến Thơm & Thư Giãn",
  "Nước Hoa Nam",
  "Nước Hoa & Làm Đẹp",
  "Mỹ Phẩm & Làm Đẹp",
  "Thời Trang & Quà Mẹ",
  "Trang Sức & Phụ Kiện Nữ",
  "Thời Trang Nữ",
  "Chăm Sóc Nam Giới",
  "Đồng Hồ & Phụ Kiện Nam",
  "Phụ Kiện Nam",
  "Thời Trang Nam",
  "Công Nghệ & Thể Thao",
  "Công Nghệ & Âm Thanh",
  "Công Nghệ & Phụ Kiện",
  "Công Nghệ & Nhiếp Ảnh",
  "Quà Công Sở & Tri Ân",
  "Văn Phòng & Đời Sống",
  "Văn Phòng & Cafe",
  "Gia Dụng & Trà Đạo",
  "Trà & Sức Khỏe",
  "Quà Tân Gia & Gia Dụng",
  "Sách & Tri Thức",
  "Thể Thao & Sức Khỏe",
  "Thời Trang & Phụ Kiện",
  "Quà Giáng Sinh & Lưu Niệm",
  "Quà Halloween & Hóa Trang",
  "Quà Lưu Niệm & Kỷ Niệm",
  "Quà 20/10 & 8/3",
  "Đèn Decor & Gaming",
  "Gaming & Công Nghệ",
  "Lễ Hội & Sự Kiện",
  "Thủ Công & Handmade",
  "Cắm Trại & Dã Ngoại",
  "Trồng Cây & Làm Vườn",
  "Thú Cưng & Pet Lovers",
  "Thiền & Chăm Sóc Bản Thân",
  "Ẩm Thực & Ăn Vặt",
  "Sổ Tay & Bullet Journal",
  "Khoa Học & Khám Phá",
  "Giải Trí & Board Game",
  "Công Nghệ & Giải Trí",
  "Câu Cá & Ngoài Trời",
]);

function classifyGiftProductByTitle(name, price = null, existingCategory = "") {
  const n = normalizeKeyword(name);
  if (!n || n.length < 4) {
    return { valid: false, reason: "empty_name" };
  }

  const isHalloweenItem =
    n.includes("halloween") ||
    n.includes("bí ngô") ||
    n.includes("hóa trang") ||
    n.includes("ma cà rồng") ||
    n.includes("phù thủy") ||
    n.includes("đầu lâu") ||
    (n.includes("bí ") &&
      (n.includes("đèn") || n.includes("treo") || n.includes("cầm tay")));

  const isKidsSmallGift =
    n.includes("bé gái") ||
    n.includes("bé trai") ||
    n.includes("cho bé") ||
    n.includes("trẻ em") ||
    n.includes("bút sáp") ||
    n.includes("kẹp tóc") ||
    n.includes("rubik") ||
    n.includes("truyện") ||
    n.includes("washi") ||
    n.includes("sticker") ||
    n.includes("origami") ||
    n.includes("đất sét") ||
    n.includes("thêu tay") ||
    n.includes("móc len") ||
    n.includes("resin") ||
    n.includes("mồi câu") ||
    n.includes("hạt giống") ||
    n.includes("chậu cây") ||
    n.includes("bánh") ||
    n.includes("kẹo");

  const priceNum = Number(price);
  const minPriceAllowed = isHalloweenItem ? 15000 : isKidsSmallGift ? 20000 : 30000;
  if (price !== null && (!Number.isFinite(priceNum) || priceNum < minPriceAllowed)) {
    return { valid: false, reason: "price_too_low" };
  }

  // 1. Chặn hoàn toàn hàng tạp hóa, khử mùi, tã bỉm sơ sinh, phụ kiện rác, vỏ hộp rỗng
  // (ĐÃ BỎ "cho bé" và "trẻ em" khỏi danh sách chặn để không khóa nhầm quà thiếu nhi!)
  const JUNK_OR_NONGIFT_PATTERNS = [
    "sáp thơm phòng",
    "pure aroma",
    "sáp thơm hando",
    "sáp thơm wiachnn",
    "lọ sáp thơm",
    "sáp khử mùi",
    "khử mùi",
    "xịt phòng",
    "túi thơm",
    "long não",
    "đuổi muỗi",
    "nước giặt",
    "bột giặt",
    "nước xả",
    "lau sàn",
    "rửa chén",
    "giấy vệ sinh",
    "khăn giấy",
    "băng vệ sinh",
    "tã bỉm",
    "tã dán",
    "bỉm dán",
    "bỉm quần",
    "sữa bột",
    "bình sữa",
    "núm ti",
    "đầy tháng",
    "sơ sinh",
    "cọ môi",
    "túi giấy",
    "vỏ hộp",
    "hộp rỗng",
    "hộp không",
    "hộp đựng quà",
    "túi đựng quà",
    "dây thay thế",
    "ngòi bút",
    "ruột sổ",
    "ốp lưng",
    "miếng dán",
    "cường lực",
    "cáp sạc",
    "củ sạc",
    "combo 20 bút",
    "combo 10 bút",
    "bút lông bảng",
    "bút xóa",
    "vở học sinh",
    "máy tính khoa học",
    "thức ăn cho",
    "hạt cho chó",
    "hạt cho mèo",
    "cát vệ sinh",
    "quần lót",
    "đồ lót",
    "sịp",
    "vớ ngón",
    "thuốc trừ",
    "phân bón",
    "ốc vít",
    "mũi khoan",
    "cờ lê",
    "tua vít",
    "băng keo",
    "đèn chùm",
    "đèn ốp trần",
    "đèn led trồng cây",
    "đèn led trồng hoa",
    "quà tặng ngẫu nhiên không bán",
    "mặt nạ đất sét",
    "mặt nạ giấy",
    "máy nhắc chữ",
    "teleprompter",
    "máy hút bụi",
    "lấy ráy tai",
    "ngoáy tai",
    "tưới nhỏ giọt",
    "béc tưới",
    "dây tưới",
    "đầu phun",
    "máy may",
    "lọc nước",
    "mỏ hàn",
    "xe lăn",
    "bột canh",
    "kính ô tô",
    "dây thoát hiểm",
    "tạo ren",
    "khui tháo",
    "mở nắp lon",
    "mắt xích xe",
    "làm móng",
    "vòm ánh sáng",
    "ánh sáng sinh học",
    "xi đánh giày",
    "wax lông",
    "dây đồng hồ",
    "dây da thay thế",
    "bong bóng bay",
    "bóng bay",
    "bộ kim chỉ",
    "lọ nhựa",
    "đồ bộ mặc nhà",
    "bộ đũi trung niên",
    "bộ quần dài",
    "ga gối",
    "cuộn sushi",
    "bi cầu thạch anh",
    "quả cầu thạch anh",
    "thạch anh hồng",
    "tượng cô gái",
    "bộ ba chú tiểu",
    "tranh cổ động",
    "tranh slogan",
    "sologan",
    "bàn thờ",
    "thờ cúng",
    "phụ kiện - lưỡi dao",
    "lưỡi dao cạo râu",
    "phím đàn kalimba thay thế",
    "que mây khuếch tán",
    "que khuếch tán",
    "vỏ chai",
    "nước hoa quần áo",
    "bơ lạt",
    "nhân trung thu",
    "hộp đựng bánh",
    "dây móc treo phụ kiện",
    "set 100c",
    "set 50c",
    "set 50-100",
    "- miếng lót chuột",
    "ốp điện thoại",
    "bột mì",
    "bột nở",
    "đường bột",
    "màu thực phẩm",
    "hương liệu làm bánh",
    "túi bắt kem",
    "đui bắt kem",
    "vệ sinh giày",
    "lót giày",
    "dây giày",
    "dây cáp âm thanh",
    "cáp âm thanh",
    "jack chuyển",
    "dây tín hiệu",
    "cáp tín hiệu",
    "cáp micro",
    "dây nối micro",
    "cáp nối âm thanh",
  ];

  for (const pat of JUNK_OR_NONGIFT_PATTERNS) {
    if (n.includes(pat)) {
      return { valid: false, reason: `junk:${pat}` };
    }
  }

  // 1.4. Nhóm Quà Phục Sinh & Lễ Hội (Easter)
  if (
    n.includes("phục sinh") ||
    n.includes("easter") ||
    n.includes("trứng phục sinh") ||
    n.includes("thỏ phục sinh") ||
    (n.includes("trứng") && (n.includes("kinder") || n.includes("tô màu") || n.includes("vẽ trứng"))) ||
    existingCategory === "Quà Phục Sinh & Lễ Hội"
  ) {
    return {
      valid: true,
      category: "Quà Phục Sinh & Lễ Hội",
      tags: "phục sinh easter trứng phục sinh thỏ phục sinh socola trứng tô màu trẻ em gia đình",
    };
  }

  // 1.4b. Nhóm Quà Giáng Sinh & Lưu Niệm (ưu tiên nhận diện sớm các món Giáng sinh/Noel)
  if (
    n.includes("giáng sinh") ||
    n.includes("noel") ||
    n.includes("cây thông") ||
    n.includes("tuần lộc") ||
    n.includes("quả cầu tuyết") ||
    n.includes("tất len giáng sinh") ||
    existingCategory === "Quà Giáng Sinh & Lưu Niệm"
  ) {
    return {
      valid: true,
      category: "Quà Giáng Sinh & Lưu Niệm",
      tags: "giáng sinh noel christmas cây thông quả cầu tuyết tuần lộc hộp nhạc khăn len lưu niệm",
    };
  }

  // 1.5. Ưu tiên nhận diện Sách & Truyện Thiếu Nhi sớm để sách về búp bê/gấu không bị xếp nhầm sang đồ chơi/gấu bông
  if (
    n.includes("truyện tranh") ||
    n.includes("truyện cổ tích") ||
    n.includes("sách thiếu nhi") ||
    n.includes("truyện thiếu nhi") ||
    n.includes("sách cho bé") ||
    n.includes("truyện cho bé") ||
    n.includes("sách dán hình") ||
    n.includes("sách nói song ngữ") ||
    n.includes("ehon") ||
    n.includes("kính vạn hoa") ||
    (n.startsWith("sách") && (n.includes("cho bé") || n.includes("bé gái") || n.includes("bé trai") || n.includes("thiếu nhi"))) ||
    (n.includes("cổ tích") && (n.includes("truyện") || n.includes("sách") || n.includes("bé")))
  ) {
    return {
      valid: true,
      category: "Sách & Truyện Thiếu Nhi",
      tags: "truyện tranh cổ tích sách thiếu nhi bé gái bé trai con gái nhỏ tuổi con trai nhỏ tuổi học sinh sinh nhật",
    };
  }

  // 2. Nhóm Đồ Chơi Bé Gái & Búp Bê (Ưu tiên trước Trang sức / Thời trang để không bị phân nhầm)
  if (
    !isHalloweenItem &&
    !n.startsWith("sách") &&
    (n.includes("búp bê") ||
      n.includes("barbie") ||
      n.includes("đồ chơi nấu ăn") ||
      n.includes("đồ chơi nhà bếp") ||
      n.includes("nhà búp bê") ||
      n.includes("lego friend") ||
      n.includes("hạt cườm") ||
      n.includes("làm vòng tay") ||
      (n.includes("đồ chơi") && (n.includes("bé gái") || n.includes("công chúa") || n.includes("trang điểm"))) ||
      (n.includes("lắp ráp") && n.includes("bé gái")))
  ) {
    return {
      valid: true,
      category: "Đồ Chơi Bé Gái & Búp Bê",
      tags: "búp bê barbie công chúa đồ chơi nấu ăn hạt cườm bé gái con gái nhỏ tuổi trẻ em thiếu nhi sinh nhật",
    };
  }

  // 3. Nhóm Đồ Dùng & Phụ Kiện Bé (Balo bé gái/bé trai, đồng hồ trẻ em, kẹp tóc bé gái, giày/váy công chúa, scooter)
  if (
    !isHalloweenItem &&
    (n.includes("đồng hồ trẻ em") ||
      n.includes("đồng hồ cho bé") ||
      (n.includes("đồng hồ") && (n.includes("bé gái") || n.includes("bé trai") || n.includes("trẻ em"))) ||
      (n.includes("balo") && (n.includes("bé gái") || n.includes("bé trai") || n.includes("tiểu học") || n.includes("mầm non") || n.includes("cho bé") || n.includes("kuromi") || n.includes("công chúa") || n.includes("siêu nhân") || n.includes("khủng long"))) ||
      n.includes("xe trượt") ||
      n.includes("scooter") ||
      (n.includes("giày") && (n.includes("bé gái") || n.includes("bé trai") || n.includes("cho bé"))) ||
      ((n.includes("váy") || n.includes("đầm")) && (n.includes("bé gái") || n.includes("công chúa") || n.includes("cho bé"))) ||
      ((n.includes("kẹp tóc") || n.includes("cột tóc") || n.includes("bờm tóc")) &&
        (n.includes("bé gái") || n.includes("cho bé") || n.includes("công chúa") || n.includes("kuromi") || n.includes("trẻ em"))))
  ) {
    return {
      valid: true,
      category: "Đồ Dùng & Phụ Kiện Bé",
      tags: "balo bé gái balo bé trai đồng hồ trẻ em kẹp tóc bé gái scooter con gái nhỏ tuổi con trai nhỏ tuổi thiếu nhi sinh nhật",
    };
  }

  // 3.5. Nhóm Thủ Công & Handmade (Thêu tay, đất sét, tự làm nến, móc len, con dấu sáp, origami, resin, thiệp xoắn, handmade)
  if (
    !n.includes("phễu") &&
    !n.includes("dripper") &&
    !n.includes("pour over") &&
    !n.includes("chậu trồng") &&
    !n.includes("chậu cây") &&
    (n.includes("thêu tay") ||
      n.includes("khung thêu") ||
      n.includes("thêu nổi") ||
      n.includes("punch needle") ||
      n.includes("đất sét") ||
      n.includes("đất nặn") ||
      n.includes("tự làm nến") ||
      n.includes("nguyên liệu làm nến") ||
      n.includes("amigurumi") ||
      n.includes("móc len") ||
      n.includes("đan len") ||
      n.includes("con dấu sáp") ||
      n.includes("sáp đóng dấu") ||
      n.includes("sáp niêm phong") ||
      n.includes("niêm phong thư") ||
      n.includes("origami") ||
      n.includes("gấp giấy") ||
      n.includes("xếp giấy") ||
      n.includes("thiệp giấy xoắn") ||
      n.includes("quilling") ||
      n.includes("papercraft") ||
      n.includes("mô hình giấy") ||
      n.includes("scrapbook") ||
      n.includes("handmade") ||
      n.includes("thủ công") ||
      n.includes("resin epoxy") ||
      (n.includes("resin") && (n.includes("diy") || n.includes("khuôn") || n.includes("thủ công"))) ||
      existingCategory === "Thủ Công & Handmade")
  ) {
    return {
      valid: true,
      category: "Thủ Công & Handmade",
      tags: "đồ thủ công handmade thêu tay đất sét nặn tự khô làm nến móc len con dấu sáp origami gấp giấy resin sáng tạo",
    };
  }

  // 3.6. Nhóm Sổ Tay & Bullet Journal (Bullet journal, washi tape, brush pen, thư pháp calligraphy)
  if (
    n.includes("bullet journal") ||
    n.includes("chấm dot") ||
    n.includes("washi tape") ||
    n.includes("brush pen") ||
    n.includes("thư pháp") ||
    n.includes("calligraphy") ||
    (n.includes("sticker") && (n.includes("vintage") || n.includes("nhật ký") || n.includes("trang trí sổ"))) ||
    existingCategory === "Sổ Tay & Bullet Journal"
  ) {
    return {
      valid: true,
      category: "Sổ Tay & Bullet Journal",
      tags: "bullet journal sổ tay viết lách washi tape sticker brush pen thư pháp calligraphy văn phòng phẩm",
    };
  }

  // 3.7. Nhóm Trồng Cây & Làm Vườn (Chậu cây mini, dụng cụ làm vườn, bình tưới cây, terrarium)
  if (
    n.includes("chậu cây") ||
    n.includes("chậu trồng cây") ||
    n.includes("chậu sen đá") ||
    n.includes("làm vườn") ||
    n.includes("bình tưới cây") ||
    n.includes("bình xịt tưới") ||
    n.includes("terrarium") ||
    n.includes("chậu tự tưới") ||
    n.includes("tiểu cảnh") ||
    n.includes("cây thủy sinh") ||
    n.includes("cây thuỷ sinh") ||
    n.includes("cây để bàn") ||
    n.includes("cây cảnh") ||
    n.includes("bonsai") ||
    existingCategory === "Trồng Cây & Làm Vườn" ||
    existingCategory === "Cây Cảnh & Không Gian"
  ) {
    return {
      valid: true,
      category: "Trồng Cây & Làm Vườn",
      tags: "trồng cây làm vườn chậu cây gốm sứ bình tưới cây terrarium sen đá bonsai bố mẹ người lớn tuổi văn phòng",
    };
  }

  // 3.8. Nhóm Thú Cưng & Pet Lovers (Đồ chơi/phụ kiện mèo, chó, hamster, cá cảnh & quà decor hình thú đa loài)
  const isPlushTitle =
    n.includes("gấu bông") ||
    n.includes("thú nhồi bông") ||
    n.includes("thú bông");
  const cleanForAnimalTitle = n.replace(
    /chăm\s*sóc|báo\s*cáo|quảng\s*cáo|cảnh\s*cáo|kèm\s*theo|mang\s*theo|theo\s*tiêu\s*chuẩn|1\s*thỏi|mèo\s*nổ|mèo\s*thần\s*tài/g,
    " "
  );
  const hasAnimalThemeInTitle =
    cleanForAnimalTitle.includes("hình mèo") ||
    cleanForAnimalTitle.includes("tai mèo") ||
    cleanForAnimalTitle.includes("mèo con") ||
    cleanForAnimalTitle.includes("mèo xám") ||
    cleanForAnimalTitle.includes("mèo trắng") ||
    cleanForAnimalTitle.includes("mèo đen") ||
    cleanForAnimalTitle.includes("mèo vàng") ||
    cleanForAnimalTitle.includes("mèo hoàng thượng") ||
    cleanForAnimalTitle.includes("kitty") ||
    cleanForAnimalTitle.includes("corgi") ||
    cleanForAnimalTitle.includes("shiba") ||
    cleanForAnimalTitle.includes("husky") ||
    cleanForAnimalTitle.includes("poodle") ||
    cleanForAnimalTitle.includes("hamster") ||
    cleanForAnimalTitle.includes("chuột lang") ||
    cleanForAnimalTitle.includes("bọ ú") ||
    cleanForAnimalTitle.includes("capybara") ||
    cleanForAnimalTitle.includes("gấu trúc") ||
    cleanForAnimalTitle.includes("panda") ||
    cleanForAnimalTitle.includes("cánh cụt") ||
    cleanForAnimalTitle.includes("cú mèo") ||
    cleanForAnimalTitle.includes("chim vẹt") ||
    cleanForAnimalTitle.includes("cá mập") ||
    cleanForAnimalTitle.includes("rùa biển") ||
    cleanForAnimalTitle.includes("con rùa") ||
    cleanForAnimalTitle.includes("bạch tuộc") ||
    cleanForAnimalTitle.includes("khủng long") ||
    cleanForAnimalTitle.includes("kỳ lân") ||
    cleanForAnimalTitle.includes("unicorn") ||
    cleanForAnimalTitle.includes("thú cưng") ||
    hasWholeWord(cleanForAnimalTitle, "mèo") ||
    hasWholeWord(cleanForAnimalTitle, "chó") ||
    hasWholeWord(cleanForAnimalTitle, "cún") ||
    hasWholeWord(cleanForAnimalTitle, "vịt") ||
    hasWholeWord(cleanForAnimalTitle, "gà") ||
    hasWholeWord(cleanForAnimalTitle, "thỏ") ||
    hasWholeWord(cleanForAnimalTitle, "heo") ||
    hasWholeWord(cleanForAnimalTitle, "lợn");
  if (
    !isPlushTitle &&
    !n.includes("mèo thần tài") &&
    !n.includes("mèo nổ") &&
    (n.includes("hamster") ||
      n.includes("chuột lang") ||
      n.includes("bọ ú") ||
      n.includes("trụ cào móng") ||
      n.includes("bàn cào móng") ||
      n.includes("cào móng") ||
      n.includes("cần câu mèo") ||
      n.includes("catnip") ||
      n.includes("nhà cho mèo") ||
      n.includes("nhà cho chó") ||
      n.includes("nệm cho chó") ||
      n.includes("nệm cho mèo") ||
      n.includes("ổ nằm cho") ||
      n.includes("balo phi hành gia") ||
      n.includes("bể cá mini") ||
      n.includes("hồ cá mini") ||
      n.includes("bể cá để bàn") ||
      n.includes("hồ cá để bàn") ||
      n.includes("bể cá thủy sinh") ||
      ((n.includes("bát ăn") ||
        n.includes("chén ăn") ||
        n.includes("đồ chơi") ||
        n.includes("vòng cổ") ||
        n.includes("yếm") ||
        n.includes("nhà cây") ||
        n.includes("lồng")) &&
        (hasWholeWord(n, "chó") ||
          hasWholeWord(n, "mèo") ||
          n.includes("thú cưng") ||
          hasWholeWord(n, "cún"))) ||
      ((n.includes("đèn ngủ") ||
        n.includes("cốc sứ") ||
        n.includes("ly sứ") ||
        n.includes("túi tote") ||
        n.includes("túi vải") ||
        n.includes("móc khóa") ||
        n.includes("móc khoá") ||
        n.includes("bình nước") ||
        n.includes("gối ôm") ||
        n.includes("gối cổ")) &&
        hasAnimalThemeInTitle) ||
      existingCategory === "Thú Cưng & Pet Lovers")
  ) {
    return {
      valid: true,
      category: "Thú Cưng & Pet Lovers",
      tags: "thú cưng pet yêu mèo yêu chó corgi shiba hamster vịt gà thỏ capybara gấu trúc panda heo cánh cụt cú mèo bể cá mini đèn ngủ hình thú cốc sứ hình thú móc khóa túi tote",
    };
  }

  // 3.9. Nhóm Cắm Trại & Dã Ngoại (Đèn lều, ghế xếp, thảm picnic, nồi dã ngoại)
  if (
    n.includes("cắm trại") ||
    n.includes("dã ngoại") ||
    n.includes("picnic") ||
    n.includes("camping") ||
    n.includes("đèn lều") ||
    n.includes("lều cắm trại") ||
    n.includes("ghế xếp") ||
    existingCategory === "Cắm Trại & Dã Ngoại"
  ) {
    return {
      valid: true,
      category: "Cắm Trại & Dã Ngoại",
      tags: "cắm trại dã ngoại camping picnic phượt đèn lều ghế xếp thảm picnic nồi dã ngoại du lịch",
    };
  }

  // 3.10. Nhóm Câu Cá & Ngoài Trời
  if (
    n.includes("cần câu") ||
    n.includes("máy câu") ||
    n.includes("mồi câu") ||
    n.includes("câu cá") ||
    n.includes("ghế câu") ||
    n.includes("thùng câu") ||
    n.includes("túi đựng cần") ||
    n.includes("phao câu") ||
    n.includes("vợt cá") ||
    n.includes("mũ rộng vành") ||
    existingCategory === "Câu Cá & Ngoài Trời"
  ) {
    return {
      valid: true,
      category: "Câu Cá & Ngoài Trời",
      tags: "câu cá cần câu mồi câu ngoài trời dã ngoại bố ông người lớn tuổi anh trai bạn trai",
    };
  }

  // 3.11. Nhóm Thiền, Spa & Chăm Sóc Bản Thân
  if (
    n.includes("thác khói") ||
    n.includes("trầm hương") ||
    n.includes("chuông xoay") ||
    n.includes("bath bomb") ||
    n.includes("bom tắm") ||
    n.includes("muối tắm") ||
    n.includes("bịt mắt ngủ") ||
    n.includes("chườm mắt") ||
    n.includes("gua sha") ||
    n.includes("lăn đá ngọc") ||
    existingCategory === "Thiền & Chăm Sóc Bản Thân"
  ) {
    return {
      valid: true,
      category: "Thiền & Chăm Sóc Bản Thân",
      tags: "thiền trầm hương chuông xoay spa bath bomb muối tắm bịt mắt ngủ gua sha thư giãn chữa lành",
    };
  }

  // 3.12. Nhóm Khoa Học & Khám Phá (Kính thiên văn, quả địa cầu, kính hiển vi, con lắc Newton)
  if (
    n.includes("kính thiên văn") ||
    n.includes("quả địa cầu") ||
    n.includes("kính hiển vi") ||
    n.includes("con lắc newton") ||
    n.includes("đồng hồ cát từ tính") ||
    existingCategory === "Khoa Học & Khám Phá"
  ) {
    return {
      valid: true,
      category: "Khoa Học & Khám Phá",
      tags: "khoa học thiên văn khám phá kính thiên văn quả địa cầu kính hiển vi con lắc newton stem học sinh",
    };
  }

  // 3.13. Nhóm Công Nghệ & Giải Trí (Máy chiếu mini xem phim)
  if (
    n.includes("máy chiếu mini") ||
    n.includes("máy chiếu phim") ||
    n.includes("máy chiếu ") ||
    n.includes("projector") ||
    existingCategory === "Công Nghệ & Giải Trí"
  ) {
    return {
      valid: true,
      category: "Công Nghệ & Giải Trí",
      tags: "máy chiếu mini xem phim điện ảnh rạp phim tại nhà giải trí công nghệ",
    };
  }

  // 3.14. Nhóm Ẩm Thực & Ăn Vặt (Bánh kẹo nhập khẩu, mochi, trái cây sấy, matcha)
  if (
    n.includes("bánh kẹo") ||
    n.includes("mochi") ||
    n.includes("trái cây sấy") ||
    n.includes("matcha") ||
    n.includes("chasen") ||
    n.includes("đồ ăn vặt") ||
    n.includes("bánh quy hộp") ||
    (n.includes("đặc sản") && (n.includes("hộp quà") || n.includes("ăn vặt") || n.includes("set"))) ||
    existingCategory === "Ẩm Thực & Ăn Vặt"
  ) {
    return {
      valid: true,
      category: "Ẩm Thực & Ăn Vặt",
      tags: "ăn uống ăn vặt ẩm thực bánh kẹo mochi trái cây sấy matcha hộp quà bạn bè đồng nghiệp",
    };
  }

  // 4. Nhóm Học Tập & Mỹ Thuật (Bút sáp màu, tô màu, bảng vẽ, hộp bút cute, wacom, marker, acrylic, sổ vẽ)
  if (
    n.includes("bút sáp") ||
    n.includes("sáp màu") ||
    n.includes("màu sáp") ||
    n.includes("bút chì màu") ||
    n.includes("màu vẽ") ||
    n.includes("màu nước") ||
    n.includes("màu acrylic") ||
    n.includes("gouache") ||
    n.includes("bút màu marker") ||
    n.includes("touchliit") ||
    n.includes("bộ màu") ||
    n.includes("hộp màu") ||
    n.includes("tô màu") ||
    n.includes("vẽ tranh") ||
    n.includes("bảng vẽ") ||
    n.includes("wacom") ||
    n.includes("bàn vẽ") ||
    n.includes("sổ vẽ") ||
    n.includes("sketch") ||
    n.includes("hộp bút") ||
    n.includes("hộp đựng bút") ||
    n.includes("bóp viết") ||
    n.includes("khuôn gỗ vẽ")
  ) {
    return {
      valid: true,
      category: "Học Tập & Mỹ Thuật",
      tags: "vẽ hội họa bộ tô màu bút sáp màu màu nước marker acrylic bảng vẽ wacom sổ vẽ hộp bút học sinh mỹ thuật",
    };
  }

  // 5. Nhóm Sách & Truyện Thiếu Nhi
  if (
    n.includes("truyện tranh") ||
    n.includes("truyện cổ tích") ||
    n.includes("sách thiếu nhi") ||
    n.includes("truyện thiếu nhi") ||
    n.includes("sách cho bé") ||
    n.includes("truyện cho bé") ||
    n.includes("ehon") ||
    (n.includes("cổ tích") && (n.includes("truyện") || n.includes("sách") || n.includes("bé")))
  ) {
    return {
      valid: true,
      category: "Sách & Truyện Thiếu Nhi",
      tags: "truyện tranh cổ tích sách thiếu nhi bé gái bé trai con gái nhỏ tuổi con trai nhỏ tuổi học sinh sinh nhật",
    };
  }

  // 5.5. Nhóm Nghệ Thuật & DIY (Tranh số hóa, nhà gỗ DIY, book nook, giá vẽ canvas, tranh đính đá, tranh cạo, LEGO hoa)
  if (
    n.includes("tranh số hóa") ||
    n.includes("tô màu theo số") ||
    n.includes("nhà gỗ diy") ||
    n.includes("mô hình tự lắp ráp") ||
    n.includes("mô hình gỗ") ||
    n.includes("book nook") ||
    n.includes("booknook") ||
    n.includes("tự lắp ráp") ||
    n.includes("thế giới tí hon") ||
    n.includes("giá vẽ") ||
    n.includes("khung canvas") ||
    n.includes("tranh vẽ tay") ||
    n.includes("tranh cạo") ||
    n.includes("dụng cụ vẽ") ||
    n.includes("phác thảo") ||
    n.includes("tranh đính đá") ||
    (n.includes("hoa") && (n.includes("lego") || n.includes("xếp hình"))) ||
    existingCategory === "Nghệ Thuật & DIY"
  ) {
    return {
      valid: true,
      category: "Nghệ Thuật & DIY",
      tags: "nghệ thuật diy vẽ tranh số hóa mô hình gỗ tự lắp ráp book nook giá vẽ canvas tranh đính đá handmade sáng tạo",
    };
  }

  // 5.6. Nhóm Âm Nhạc & Nhạc Cụ
  if (
    !n.includes("tai nghe") &&
    !n.includes("dây cáp") &&
    (n.includes("kalimba") ||
      n.includes("ukulele") ||
      n.includes("harmonica") ||
      n.includes("xylophone") ||
      n.includes("đàn organ") ||
      n.includes("melodion") ||
      n.includes("đàn piano") ||
      n.includes("piano điện") ||
      n.includes("đàn violin") ||
      n.includes("trống cajon") ||
      n.includes("trống điện tử") ||
      n.includes("sáo trúc") ||
      n.includes("sáo recorder") ||
      n.includes("capo") ||
      n.includes("máy lên dây") ||
      n.includes("giá đỡ đàn") ||
      n.includes("bao đàn") ||
      n.includes("metronome") ||
      n.includes("máy đếm nhịp") ||
      n.includes("đĩa than") ||
      n.includes("vinyl") ||
      n.includes("micro karaoke") ||
      n.includes("nhạc cụ") ||
      n.includes("đàn guitar") ||
      n.includes("guitar acoustic") ||
      n.includes("guitar classic") ||
      existingCategory === "Âm Nhạc & Nhạc Cụ")
  ) {
    return {
      valid: true,
      category: "Âm Nhạc & Nhạc Cụ",
      tags: "âm nhạc chơi đàn đánh đàn nhạc cụ guitar ukulele kalimba harmonica piano organ violin trống cajon sáo capo tuner thư giãn",
    };
  }

  // 5.7. Nhóm Giải Trí & Board Game (Puzzle, Cờ vua, Cờ tướng, Board game, Rubik tốc độ)
  if (
    n.includes("tranh ghép hình") ||
    n.includes("puzzle") ||
    n.includes("cờ vua") ||
    n.includes("cờ tướng") ||
    n.includes("board game") ||
    n.includes("catan") ||
    n.includes("splendor") ||
    n.includes("ma sói") ||
    n.includes("mèo nổ") ||
    n.includes("rút gỗ") ||
    n.includes("rubik") ||
    existingCategory === "Giải Trí & Board Game"
  ) {
    return {
      valid: true,
      category: "Giải Trí & Board Game",
      tags: "board game giải trí trí tuệ tranh ghép hình puzzle cờ vua cờ tướng rubik nhóm bạn gia đình người lớn tuổi",
    };
  }

  // 6. Nhóm Đồ Chơi & Mô Hình (LEGO, xếp hình, xe điều khiển, robot, khủng long, gundam, anime, blindbox)
  if (
    !isHalloweenItem &&
    !isPlushTitle &&
    (n.includes("đồ chơi") ||
      n.includes("lego") ||
      n.includes("xếp hình") ||
      n.includes("lắp ráp") ||
      n.includes("lắp ghép") ||
      n.includes("gundam") ||
      n.includes("bandai") ||
      n.includes("one piece") ||
      n.includes("naruto") ||
      n.includes("anime") ||
      n.includes("xe điều khiển") ||
      n.includes("ô tô điều khiển") ||
      n.includes("khủng long") ||
      n.includes("siêu nhân") ||
      n.includes("robot") ||
      n.includes("đường đua") ||
      n.includes("xe đua") ||
      n.includes("siêu xe") ||
      n.includes("qman") ||
      n.includes("toonykids") ||
      n.includes("carbot") ||
      n.includes("gigo toys") ||
      (n.includes("mô hình") && !n.includes("genshin") && !n.includes("honkai")))
  ) {
    return {
      valid: true,
      category: "Đồ Chơi & Mô Hình",
      tags: "đồ chơi lego xếp hình lắp ráp gundam anime mô hình xe điều khiển robot khủng long bé trai trẻ em sưu tầm",
    };
  }

  // 7. Gấu bông & Thú nhồi bông (Ưu tiên trước Halloween trừ khi có chữ halloween/bí ngô)
  if (
    !isHalloweenItem &&
    (isPlushTitle ||
      n.includes("gấu trúc bông") ||
      n.includes("thỏ bông") ||
      n.includes("vịt bông") ||
      n.includes("gà bông") ||
      n.includes("mèo bông") ||
      n.includes("chó bông") ||
      n.includes("heo bông") ||
      n.includes("capybara") ||
      n.includes("gối ôm") ||
      n.includes("kuromi") ||
      n.includes("cinnamoroll") ||
      n.includes("melody") ||
      n.includes("kỳ lân") ||
      n.includes("unicorn") ||
      n.includes("stitch") ||
      n.includes("shiba") ||
      n.includes("corgi"))
  ) {
    return {
      valid: true,
      category: "Gấu Bông & Quà Cute",
      tags: "gấu bông thú nhồi bông mèo chó corgi shiba hamster vịt gà thỏ capybara gấu trúc panda heo cánh cụt cú mèo khủng long cá mập dễ thương bé gái em gái bạn gái sinh nhật 1/6",
    };
  }

  // 8. Nhóm Halloween (chỉ nhận kẹo có yếu tố Halloween/mắt/trolli/bí ngô, tránh nhầm kẹo hồng sâm/canxi)
  if (
    isHalloweenItem ||
    n.includes("nhện giả") ||
    ((n.includes("kẹo mút") || n.includes("kẹo dẻo")) &&
      (n.includes("halloween") || n.includes("trolli") || n.includes("mắt") || n.includes("bí ngô") || n.includes("ma ")))
  ) {
    return {
      valid: true,
      category: "Quà Halloween & Hóa Trang",
      tags: "quà halloween bí ngô hóa trang mặt nạ áo choàng kẹo quà tặng độc lạ",
    };
  }

  // 9. Nhóm Đèn ngủ / Đèn bàn / Đèn LED
  if (
    n.includes("đèn ngủ") ||
    n.includes("đèn bàn") ||
    n.includes("đèn học") ||
    n.includes("đèn led") ||
    n.includes("thanh đèn") ||
    n.includes("bóng đèn") ||
    n.includes("đèn kẹp") ||
    n.includes("đèn đọc sách") ||
    n.includes("đèn trang trí") ||
    n.includes("đèn decor") ||
    n.includes("đèn neon") ||
    n.includes("đèn lồng") ||
    n.includes("lồng đèn") ||
    n.includes("nến điện tử") ||
    n.includes("đèn pixar")
  ) {
    if (n.includes("trung thu") || n.includes("lồng đèn") || n.includes("đèn lồng")) {
      return {
        valid: true,
        category: "Lễ Hội & Sự Kiện",
        tags: "lồng đèn trung thu thiếu nhi 1/6 trẻ em bé gái bé trai",
      };
    }
    return {
      valid: true,
      category: "Đèn Decor & Gaming",
      tags: "đèn ngủ đèn bàn đèn led decor",
    };
  }

  // 10. Nhóm Gaming & Công Nghệ
  if (
    n.includes("minecraft") ||
    n.includes("blindbox") ||
    n.includes("blind box") ||
    n.includes("pop mart") ||
    n.includes("genshin") ||
    n.includes("honkai") ||
    n.includes("standee") ||
    n.includes("máy chơi game") ||
    n.includes("tay cầm chơi game") ||
    n.includes("gamepad") ||
    n.includes("chuột gaming") ||
    n.includes("chuột không dây gaming") ||
    n.includes("chuột cơ gaming") ||
    n.includes("chuột led rgb") ||
    n.includes("gaming mouse") ||
    n.includes("bàn phím cơ") ||
    n.includes("bàn phím gaming") ||
    n.includes("bàn phím game") ||
    n.includes("tai nghe gaming") ||
    n.includes("nghe chụp đầu gaming") ||
    n.includes("lót chuột") ||
    n.includes("soundbar") ||
    n.includes("sò lạnh") ||
    n.includes("tản nhiệt điện thoại") ||
    n.includes("game thủ") ||
    existingCategory === "Gaming & Công Nghệ"
  ) {
    return {
      valid: true,
      category: "Gaming & Công Nghệ",
      tags: "gaming công nghệ bàn phím cơ chuột gaming tay cầm chơi game máy chơi game retro game thủ",
    };
  }

  // 11. Quà Khai Trương & Phong Thủy
  if (
    n.includes("mèo thần tài") ||
    n.includes("thuận buồm xuôi gió") ||
    n.includes("phong thủy") ||
    n.includes("khai trương")
  ) {
    return {
      valid: true,
      category: "Quà Khai Trương & Phong Thủy",
      tags: "mèo thần tài thuận buồm xuôi gió phong thủy khai trương sếp đối tác tân gia",
    };
  }

  // 12. Quà Tết & Hạt dinh dưỡng
  if (
    n.includes("quà tết") ||
    n.includes("giỏ quà tết") ||
    n.includes("hộp quà tết") ||
    n.includes("hạt dinh dưỡng") ||
    n.includes("hạt macca") ||
    n.includes("hạt điều") ||
    n.includes("hạt óc chó")
  ) {
    return {
      valid: true,
      category: "Quà Tết & Sức Khỏe",
      tags: "quà tết hạt dinh dưỡng macca giỏ quà tết bố mẹ ông bà sếp gia đình",
    };
  }

  // 13. Quà Sức Khỏe Cao Cấp & Gia Đình (Tách riêng máy massage MẶT sang Mỹ Phẩm!)
  if (
    n.includes("yến sào") ||
    n.includes("yến chưng") ||
    n.includes("tổ yến") ||
    n.includes("hồng sâm") ||
    n.includes("nhân sâm") ||
    n.includes("đông trùng hạ thảo") ||
    n.includes("linh chi") ||
    n.includes("bổ khí")
  ) {
    return {
      valid: true,
      category: "Quà Sức Khỏe Cao Cấp",
      tags: "yến sào hồng sâm nhân sâm đông trùng hạ thảo sức khỏe bố mẹ ông bà người lớn tuổi sếp tết",
    };
  }

  if (
    (n.includes("massage mặt") || n.includes("nâng cơ") || n.includes("máy đẩy tinh chất")) &&
    !n.includes("cổ vai gáy")
  ) {
    return {
      valid: true,
      category: "Mỹ Phẩm & Làm Đẹp",
      tags: "máy massage mặt chăm sóc da làm đẹp phụ nữ bạn gái mẹ chị gái",
    };
  }

  if (
    n.includes("máy massage") ||
    n.includes("gối massage") ||
    n.includes("đai massage") ||
    n.includes("đai mát xa") ||
    n.includes("mát xa cổ") ||
    n.includes("massage cổ") ||
    n.includes("massage mắt") ||
    n.includes("bồn ngâm chân") ||
    n.includes("chậu ngâm chân") ||
    n.includes("ngâm chân") ||
    n.includes("chậu ngâm massage") ||
    n.includes("bồn ngâm") ||
    n.includes("máy đo huyết áp") ||
    n.includes("súng massage") ||
    n.includes("gối cao su non") ||
    n.includes("cờ tướng")
  ) {
    return {
      valid: true,
      category: "Sức Khỏe & Gia Đình",
      tags: "máy massage cổ vai gáy bồn ngâm chân máy đo huyết áp gối cao su non cờ tướng sức khỏe bố mẹ ông bà người lớn tuổi",
    };
  }

  if (n.includes("túi chườm") || n.includes("đai chườm") || n.includes("sưởi ấm bụng")) {
    return {
      valid: true,
      category: "Chăm Sóc Sức Khỏe",
      tags: "túi chườm ấm bụng bạn gái người yêu nữ chăm sóc sức khỏe",
    };
  }

  // 14. Hoa, Quà Tốt Nghiệp, Socola Valentine
  if (
    n.includes("tốt nghiệp") ||
    n.includes("cử nhân") ||
    (n.includes("hướng dương") && (n.includes("hoa") || n.includes("bó")))
  ) {
    return {
      valid: true,
      category: "Quà Tốt Nghiệp",
      tags: "hoa hướng dương gấu cử nhân quà tốt nghiệp ra trường bạn bè",
    };
  }

  if (
    n.includes("socola") ||
    n.includes("chocolate") ||
    n.includes("ferrero") ||
    n.includes("nhẫn đôi") ||
    n.includes("vòng tay đôi") ||
    n.includes("đồng hồ đôi") ||
    n.includes("cốc đôi") ||
    n.includes("ly đôi") ||
    n.includes("macaron")
  ) {
    return {
      valid: true,
      category: "Quà Valentine & Kỷ Niệm",
      tags: "socola valentine 14/2 14/3 nhẫn đôi vòng tay đôi cặp đôi quà tặng bạn gái bạn trai người yêu kỷ niệm",
    };
  }

  if (
    n.includes("hoa hồng sáp") ||
    n.includes("hoa sáp") ||
    n.includes("bó hoa") ||
    n.includes("hoa hồng mạ vàng") ||
    n.includes("hoa hồng dát vàng") ||
    n.includes("hộp hoa") ||
    n.includes("hoa len") ||
    n.includes("hoa lụa") ||
    n.includes("hoa khô")
  ) {
    return {
      valid: true,
      category: "Hoa & Quà Lãng Mạn",
      tags: "hoa hồng sáp bó hoa hộp quà lãng mạn bạn gái người yêu vợ 20/10 8/3 valentine sinh nhật",
    };
  }

  // 15. Nến thơm & Tinh dầu thư giãn
  if (
    n.includes("nến thơm") ||
    n.includes("tinh dầu") ||
    n.includes("máy xông") ||
    n.includes("khuếch tán")
  ) {
    return {
      valid: true,
      category: "Nến Thơm & Thư Giãn",
      tags: "nến thơm tinh dầu thư giãn quà tặng bạn gái người yêu nữ sinh nhật tân gia",
    };
  }

  // 16. Nước hoa (Nam vs Nữ)
  if (n.includes("nước hoa")) {
    const isExplicitFemale =
      n.includes("women") || n.includes("for her") || n.includes("nữ") || n.includes("bạn gái");
    if (
      !isExplicitFemale &&
      (hasWholeWord(n, "nam") ||
        hasWholeWord(n, "men") ||
        n.includes("for him") ||
        n.includes("pour homme") ||
        hasWholeWord(n, "homme") ||
        n.includes("bạn trai") ||
        n.includes("phái mạnh") ||
        n.includes("sauvage") ||
        n.includes("bleu") ||
        n.includes("gentleman"))
    ) {
      return {
        valid: true,
        category: "Nước Hoa Nam",
        tags: "nước hoa nam lịch lãm bạn trai chồng nam giới sinh nhật kỷ niệm",
      };
    }
    return {
      valid: true,
      category: "Nước Hoa & Làm Đẹp",
      tags: "nước hoa nữ thơm lâu bạn gái người yêu vợ 20/10 8/3 valentine sinh nhật",
    };
  }

  // 17. Mỹ phẩm & Làm đẹp
  if (
    n.includes("son môi") ||
    n.includes("son kem") ||
    n.includes("son lì") ||
    n.includes("son thỏi") ||
    n.includes("son dưỡng") ||
    n.includes("son bóng") ||
    n.includes("son tint") ||
    n.includes("bộ son") ||
    n.includes("set son") ||
    n.includes("lipstick") ||
    n.includes("phấn mắt") ||
    n.includes("má hồng") ||
    n.includes("blush") ||
    n.includes("phấn phủ") ||
    n.includes("kem nền") ||
    n.includes("mascara") ||
    n.includes("phấn nước") ||
    n.includes("cushion") ||
    n.includes("trang điểm") ||
    n.includes("makeup") ||
    n.includes("máy rửa mặt") ||
    n.includes("máy sấy tóc") ||
    n.includes("kem dưỡng") ||
    n.includes("kem đêm") ||
    n.includes("sữa dưỡng") ||
    n.includes("dưỡng da") ||
    n.includes("chống lão hóa") ||
    n.includes("chống lão hoá") ||
    n.includes("ngăn lão hóa") ||
    n.includes("skincare") ||
    n.includes("serum") ||
    n.includes("sữa tắm") ||
    n.includes("gel tắm") ||
    n.includes("cọ trang điểm") ||
    n.includes("gương trang điểm")
  ) {
    return {
      valid: true,
      category: "Mỹ Phẩm & Làm Đẹp",
      tags: "son môi mỹ phẩm làm đẹp dưỡng da quà tặng bạn gái người yêu vợ nữ 20/10 8/3 sinh nhật",
    };
  }

  // 18. Thời trang & Quà tặng Mẹ / Trung niên / Ông bà
  if (
    n.includes("cài áo") ||
    (n.includes("khăn") &&
      (n.includes("lụa") ||
        n.includes("choàng") ||
        n.includes("quàng") ||
        n.includes("len")) &&
      (n.includes("mẹ") ||
        n.includes("trung niên") ||
        n.includes("bà") ||
        n.includes("ông") ||
        n.includes("lớn tuổi") ||
        n.includes("lụa") ||
        n.includes("cashmere"))) ||
    (n.includes("túi xách") && (n.includes("mẹ") || n.includes("trung niên")))
  ) {
    return {
      valid: true,
      category: "Thời Trang & Quà Mẹ",
      tags: "khăn choàng lụa khăn ấm cài áo túi xách tặng mẹ ông bà người lớn tuổi trung niên cô giáo",
    };
  }

  // 19. Trang sức & Phụ kiện Nữ
  if (
    n.includes("dây chuyền") ||
    n.includes("vòng cổ") ||
    n.includes("lắc tay") ||
    n.includes("lắc chân") ||
    n.includes("vòng tay") ||
    n.includes("bông tai") ||
    n.includes("hoa tai") ||
    n.includes("khuyên tai") ||
    n.includes("nhẫn") ||
    n.includes("trang sức") ||
    n.includes("kẹp tóc") ||
    n.includes("cài tóc") ||
    n.includes("bờm tóc") ||
    (n.includes("đồng hồ") && n.includes("nữ") && !n.includes("nam"))
  ) {
    return {
      valid: true,
      category: "Trang Sức & Phụ Kiện Nữ",
      tags: "dây chuyền bạc lắc tay bông tai nhẫn trang sức nữ đồng hồ nữ bạn gái người yêu vợ",
    };
  }

  // 20. Túi xách & Ví nữ
  if (
    (n.includes("túi xách") ||
      n.includes("túi đeo chéo") ||
      n.includes("túi tote") ||
      n.includes("ví nữ") ||
      n.includes("ví da nữ") ||
      n.includes("ví cầm tay nữ") ||
      n.includes("ví dài cầm tay nữ") ||
      (n.includes("ví ") && n.includes("nữ"))) &&
    !hasWholeWord(n, "nam")
  ) {
    return {
      valid: true,
      category: "Thời Trang Nữ",
      tags: "túi xách nữ ví nữ thời trang nữ quà tặng bạn gái vợ chị gái sinh nhật",
    };
  }

  // 21. Quà tặng Nam giới
  if (n.includes("cạo râu") || n.includes("tông đơ") || n.includes("sáp vuốt tóc")) {
    return {
      valid: true,
      category: "Chăm Sóc Nam Giới",
      tags: "máy cạo râu chăm sóc nam giới bạn trai chồng bố anh trai sinh nhật",
    };
  }

  if (
    n.includes("đồng hồ nam") ||
    n.includes("đồng hồ đeo tay nam") ||
    n.includes("kính mát nam") ||
    n.includes("kính râm nam")
  ) {
    return {
      valid: true,
      category: "Đồng Hồ & Phụ Kiện Nam",
      tags: "đồng hồ nam kính mát nam lịch lãm bạn trai chồng nam giới sinh nhật",
    };
  }

  if (
    n.includes("ví da") ||
    n.includes("ví nam") ||
    n.includes("ví mini nam") ||
    n.includes("bóp da") ||
    n.includes("bóp nam") ||
    n.includes("thắt lưng") ||
    n.includes("dây nịt") ||
    n.includes("cà vạt") ||
    n.includes("bật lửa") ||
    n.includes("zippo") ||
    n.includes("túi đeo chéo nam") ||
    n.includes("túi đeo ngực") ||
    (n.includes("túi đeo chéo") && n.includes("nam")) ||
    n.includes("dây chuyền nam") ||
    n.includes("dụng cụ sửa chữa đa năng")
  ) {
    return {
      valid: true,
      category: "Phụ Kiện Nam",
      tags: "ví da nam thắt lưng da cà vạt bật lửa túi đeo chéo nam phụ kiện nam boy day bạn trai chồng bố sếp sinh nhật",
    };
  }

  if (
    n.includes("áo polo") ||
    n.includes("áo sơ mi nam") ||
    n.includes("áo hoodie") ||
    n.includes("áo thun nam") ||
    (n.includes("áo sơ mi") && !n.includes("nữ"))
  ) {
    return {
      valid: true,
      category: "Thời Trang Nam",
      tags: "áo polo nam áo sơ mi nam thời trang nam bạn trai chồng bố anh trai sinh nhật",
    };
  }

  // 22. Công nghệ & Âm thanh
  if (
    n.includes("đồng hồ thông minh") ||
    n.includes("smartwatch") ||
    n.includes("smart watch") ||
    n.includes("vòng đeo tay thông minh") ||
    n.includes("smartband") ||
    n.includes("smart band") ||
    n.includes("mi band")
  ) {
    return {
      valid: true,
      category: "Công Nghệ & Thể Thao",
      tags: "đồng hồ thông minh smartwatch vòng đeo tay thông minh công nghệ thể thao bạn trai bạn gái sinh nhật",
    };
  }

  if (
    n.includes("tai nghe") ||
    n.includes("loa bluetooth") ||
    n.includes("loa không dây") ||
    n.includes("loa mini") ||
    n.includes("loa karaoke") ||
    n.includes("mic karaoke") ||
    n.includes("máy nghe nhạc") ||
    n.includes("mp3") ||
    n.includes("hi-res")
  ) {
    return {
      valid: true,
      category: "Công Nghệ & Âm Thanh",
      tags: "tai nghe bluetooth loa bluetooth micro karaoke máy nghe nhạc âm nhạc công nghệ bạn trai bạn gái sinh nhật",
    };
  }

  if (
    n.includes("sạc dự phòng") ||
    n.includes("pin dự phòng") ||
    n.includes("chuột không dây") ||
    n.includes("giá đỡ laptop") ||
    n.includes("túi chống sốc")
  ) {
    return {
      valid: true,
      category: "Công Nghệ & Phụ Kiện",
      tags: "sạc dự phòng chuột không dây giá đỡ laptop túi chống sốc công nghệ thiết thực bạn trai bạn bè đồng nghiệp",
    };
  }

  if (
    n.includes("máy ảnh") ||
    n.includes("máy chụp ảnh") ||
    n.includes("máy chụp hình") ||
    n.includes("camera") ||
    n.includes("instax") ||
    n.includes("tripod") ||
    n.includes("chân máy ảnh") ||
    n.includes("gậy chụp ảnh")
  ) {
    return {
      valid: true,
      category: "Công Nghệ & Nhiếp Ảnh",
      tags: "máy ảnh chụp lấy liền instax tripod gậy chụp ảnh kỷ niệm du lịch em gái bạn gái bạn trai sinh nhật",
    };
  }

  // 23. Quà Công sở, Thầy cô, Văn phòng
  if (
    n.includes("bút ký") ||
    n.includes("bút máy") ||
    n.includes("sổ tay") ||
    n.includes("cặp da") ||
    n.includes("cặp công sở")
  ) {
    return {
      valid: true,
      category: "Quà Công Sở & Tri Ân",
      tags: "bút ký cao cấp bút máy sổ tay bìa da cặp da công sở quà tặng thầy cô 20/11 sếp đồng nghiệp",
    };
  }

  if (
    n.includes("bình giữ nhiệt") ||
    n.includes("ly giữ nhiệt") ||
    n.includes("hộp cơm giữ nhiệt") ||
    n.includes("hộp đựng cơm") ||
    n.includes("gối tựa lưng") ||
    n.includes("đệm ngồi")
  ) {
    return {
      valid: true,
      category: "Văn Phòng & Đời Sống",
      tags: "bình giữ nhiệt hộp cơm giữ nhiệt gối tựa lưng văn phòng quà tặng đồng nghiệp thầy cô bạn bè",
    };
  }

  if (
    n.includes("cốc sứ") ||
    n.includes("ly sứ") ||
    n.includes("hâm nóng") ||
    n.includes("cà phê") ||
    n.includes("coffee") ||
    n.includes("pha cà phê")
  ) {
    return {
      valid: true,
      category: "Văn Phòng & Cafe",
      tags: "cốc sứ giữ nhiệt đế hâm nóng cà phê văn phòng bạn bè đồng nghiệp",
    };
  }

  // 24. Trà đạo & Tân gia & Gia dụng
  if (
    n.includes("ấm chén") ||
    n.includes("bộ trà") ||
    n.includes("ấm pha trà") ||
    n.includes("ấm tử sa") ||
    n.includes("ấm trà") ||
    n.includes("khay trà")
  ) {
    return {
      valid: true,
      category: "Gia Dụng & Trà Đạo",
      tags: "bộ ấm chén trà gốm sứ quà tặng bố ông người lớn tuổi sếp tân gia tết",
    };
  }

  if (n.includes("trà ") || n.startsWith("trà") || n.includes("hộp trà") || n.includes("set trà")) {
    return {
      valid: true,
      category: "Trà & Sức Khỏe",
      tags: "trà hoa thảo mộc trà ô long quà biếu bố mẹ ông bà người lớn tuổi thầy cô sếp tết",
    };
  }

  if (
    n.includes("bát đĩa") ||
    n.includes("chén dĩa") ||
    n.includes("bát sứ") ||
    n.includes("bình cốc thủy tinh") ||
    n.includes("bộ bình ly") ||
    n.includes("bộ ly") ||
    n.includes("nồi chiên") ||
    n.includes("máy ép") ||
    n.includes("ấm siêu tốc") ||
    n.includes("máy nướng bánh") ||
    n.includes("khuôn nướng bánh") ||
    n.includes("khuôn làm bánh") ||
    n.includes("dụng cụ làm bánh")
  ) {
    return {
      valid: true,
      category: "Quà Tân Gia & Gia Dụng",
      tags: "bộ bát đĩa gốm sứ bình cốc thủy tinh nồi chiên máy nướng bánh khuôn làm bánh quà tân gia nhà mới gia đình",
    };
  }

  // 25. Sách, Thể thao, Balo, Giáng sinh, Lưu niệm
  if (
    n.includes("sách") ||
    n.includes("nhà giả kim") ||
    n.includes("đắc nhân tâm") ||
    n.includes("cây cam ngọt") ||
    n.includes("muôn kiếp nhân sinh") ||
    n.includes("hiểu về trái tim")
  ) {
    return {
      valid: true,
      category: "Sách & Tri Thức",
      tags: "sách hay tri thức quà tặng bạn bè thầy cô học sinh sinh nhật",
    };
  }

  if (
    n.includes("yoga") ||
    n.includes("cầu lông") ||
    n.includes("pickleball") ||
    n.includes("bóng đá") ||
    n.includes("dây nhảy") ||
    n.includes("tập gym") ||
    n.includes("tập tay") ||
    n.includes("thể thao") ||
    n.includes("kính bơi") ||
    n.includes("đai chạy bộ") ||
    n.includes("đèn xe đạp") ||
    n.includes("dây kháng lực") ||
    n.includes("bình nước")
  ) {
    return {
      valid: true,
      category: "Thể Thao & Sức Khỏe",
      tags: "thảm tập yoga vợt cầu lông vợt pickleball bóng đá dây nhảy kính bơi đai chạy bộ đèn xe đạp dây kháng lực tập gym sức khỏe",
    };
  }

  if (n.includes("gối cổ") || n.includes("túi đựng mỹ phẩm") || existingCategory === "Du Lịch & Đời Sống") {
    return {
      valid: true,
      category: "Du Lịch & Đời Sống",
      tags: "du lịch gối cổ chữ u túi đựng mỹ phẩm tiện ích văn phòng",
    };
  }

  if (n.includes("balo")) {
    return {
      valid: true,
      category: "Thời Trang & Phụ Kiện",
      tags: "balo laptop thời trang bạn trai bạn bè học sinh sinh viên tốt nghiệp sinh nhật",
    };
  }

  if (
    n.includes("quả cầu tuyết") ||
    n.includes("giáng sinh") ||
    n.includes("noel") ||
    n.includes("tất len")
  ) {
    return {
      valid: true,
      category: "Quà Giáng Sinh & Lưu Niệm",
      tags: "quả cầu tuyết khăn len giáng sinh noel lưu niệm",
    };
  }

  if (n.includes("khăn len") || n.includes("khăn choàng") || n.includes("khăn quàng")) {
    return {
      valid: true,
      category: "Thời Trang & Quà Mẹ",
      tags: "khăn choàng cổ ấm áp tặng mẹ ông bà người lớn tuổi bạn gái cô giáo giáng sinh",
    };
  }

  if (
    n.includes("khung ảnh") ||
    n.includes("khung hình") ||
    n.includes("album") ||
    n.includes("hộp nhạc") ||
    n.includes("tranh gạo") ||
    n.includes("tranh đông hồ") ||
    n.includes("tranh sơn mài") ||
    n.includes("sơn mài") ||
    n.includes("nón lá") ||
    n.includes("quạt lụa") ||
    n.includes("thổ cẩm")
  ) {
    return {
      valid: true,
      category: "Quà Lưu Niệm & Kỷ Niệm",
      tags: "khung ảnh kỷ niệm hộp nhạc tranh gạo tranh đông hồ sơn mài nón lá quạt lụa thổ cẩm quà lưu niệm việt nam người nước ngoài nhật hàn người tày",
    };
  }

  if (
    (n.includes("set quà") || n.includes("hộp quà") || n.includes("bộ quà")) &&
    (n.includes("20/10") ||
      n.includes("8/3") ||
      n.includes("bạn gái") ||
      n.includes("phụ nữ") ||
      n.includes("nữ"))
  ) {
    return {
      valid: true,
      category: "Quà 20/10 & 8/3",
      tags: "set quà 20/10 hộp quà 8/3 quà tặng bạn gái người yêu vợ phụ nữ",
    };
  }

  // Fallback: nếu DB đã gán một danh mục chuẩn đã kiểm định từ crawler
  if (existingCategory && KNOWN_GOOD_DB_CATEGORIES.has(existingCategory)) {
    return {
      valid: true,
      category: existingCategory,
      tags: normalizeKeyword(existingCategory),
    };
  }

  return { valid: false, reason: "unclassified_product" };
}

// =====================================================
// 2. BUDGET PARSER (HỖ TRỢ ĐẦY ĐỦ DROPDOWN + NGÔN NGỮ TỰ NHIÊN)
// =====================================================

function parseMoneyAmount(numStr, unitStr) {
  const num = parseFloat(String(numStr).replace(/,/g, "."));
  if (!Number.isFinite(num) || num <= 0) return null;
  const u = normalizeKeyword(unitStr);
  if (u === "k" || u === "nghìn" || u === "ngàn") return Math.round(num * 1000);
  if (u === "tr" || u === "triệu" || u === "củ") return Math.round(num * 1000000);
  if (num >= 10000) return Math.round(num);
  return null;
}

function parseBudgetRange(budNorm, fullText) {
  let minPrice = null;
  let maxPrice = null;

  // 1. Dropdown presets (ưu tiên nếu user chọn dropdown)
  if (budNorm) {
    if (budNorm.includes("dưới 100")) return { minPrice: null, maxPrice: 115000 };
    if (budNorm.includes("100.000") && budNorm.includes("300.000"))
      return { minPrice: 80000, maxPrice: 320000 };
    if (budNorm.includes("200") && budNorm.includes("500"))
      return { minPrice: 160000, maxPrice: 530000 };
    if (budNorm.includes("300.000") && budNorm.includes("500.000"))
      return { minPrice: 250000, maxPrice: 540000 };
    if (budNorm.includes("500.000") && budNorm.includes("1.000.000"))
      return { minPrice: 420000, maxPrice: 1080000 };
    if (budNorm.includes("trên 1.000.000") || budNorm.includes("trên 1 triệu"))
      return { minPrice: 900000, maxPrice: null };
  }

  // 2. Khoảng giá tự nhiên: "200k - 500k", "từ 100k đến 300k", "500k đến 1 triệu"
  const rangeRegex =
    /(?:từ\s*)?(\d+(?:[.,]\d+)?)\s*(k|nghìn|ngàn|tr|triệu|củ)\s*(?:-|–|đến|tới)\s*(\d+(?:[.,]\d+)?)\s*(k|nghìn|ngàn|tr|triệu|củ)/i;
  const rangeMatch = fullText.match(rangeRegex);
  if (rangeMatch) {
    const low = parseMoneyAmount(rangeMatch[1], rangeMatch[2]);
    const high = parseMoneyAmount(rangeMatch[3], rangeMatch[4]);
    if (low && high && high >= low) {
      return { minPrice: low, maxPrice: high };
    }
  }

  // 3. Mức trần: "dưới 200k", "tối đa 500k", "không quá 1 triệu"
  const maxRegex =
    /(?:dưới|tối đa|không quá|ít hơn|dưới mức|<=|under)\s*(\d+(?:[.,]\d+)?)\s*(k|nghìn|ngàn|tr|triệu|củ)/i;
  const maxMatch = fullText.match(maxRegex);
  if (maxMatch) {
    const val = parseMoneyAmount(maxMatch[1], maxMatch[2]);
    if (val) {
      return { minPrice: null, maxPrice: val };
    }
  }

  // 4. Mức sàn: "trên 500k", "trên 1 triệu", "từ 500k trở lên"
  const minRegex =
    /(?:trên|hơn|tối thiểu|từ|>=)\s*(\d+(?:[.,]\d+)?)\s*(k|nghìn|ngàn|tr|triệu|củ)(?:\s*trở lên)?/i;
  const minMatch = fullText.match(minRegex);
  if (minMatch) {
    const val = parseMoneyAmount(minMatch[1], minMatch[2]);
    if (val) {
      return { minPrice: val, maxPrice: null };
    }
  }

  // 5. Mức xấp xỉ: "khoảng 300k", "tầm 500k", "kinh phí 200k", "ngân sách 1tr"
  const approxRegex =
    /(?:khoảng|tầm|cỡ|quanh|kinh phí|ngân sách|giá|budget)\s*(?:khoảng|tầm)?\s*(\d+(?:[.,]\d+)?)\s*(k|nghìn|ngàn|tr|triệu|củ)/i;
  const approxMatch = fullText.match(approxRegex);
  if (approxMatch) {
    const val = parseMoneyAmount(approxMatch[1], approxMatch[2]);
    if (val) {
      return {
        minPrice: Math.max(30000, Math.round(val * 0.5)),
        maxPrice: Math.round(val * 1.25),
      };
    }
  }

  // 6. Số tiền đứng độc lập (vd: "quà sinh nhật 200k")
  const bareMoney = fullText.match(
    /\b(\d+(?:[.,]\d+)?)\s*(k|nghìn|ngàn|tr|triệu|củ)\b/i
  );
  if (bareMoney) {
    const val = parseMoneyAmount(bareMoney[1], bareMoney[2]);
    if (val && val >= 50000) {
      return {
        minPrice: Math.max(30000, Math.round(val * 0.45)),
        maxPrice: Math.round(val * 1.25),
      };
    }
  }

  // 7. Ngôn ngữ định tính về kinh phí
  if (
    fullText.includes("giá rẻ") ||
    fullText.includes("tiết kiệm") ||
    fullText.includes("kinh phí thấp") ||
    fullText.includes("kinh phí ít") ||
    fullText.includes("học sinh sinh viên") ||
    fullText.includes("bình dân")
  ) {
    return { minPrice: null, maxPrice: 250000 };
  }
  if (
    fullText.includes("kinh phí cao") ||
    fullText.includes("đắt tiền") ||
    fullText.includes("xa xỉ") ||
    fullText.includes("hàng hiệu")
  ) {
    return { minPrice: 500000, maxPrice: null };
  }

  return { minPrice, maxPrice };
}

// =====================================================
// 3. AGE & GENDER PARSER (PHÂN TÁCH RÕ NHỎ TUỔI / TEEN / TRẺ / TRUNG NIÊN / LỚN TUỔI)
// =====================================================

function detectAgeAndGender({ description = "", relationship = "", gender = "", age = "" }) {
  const descNorm = normalizeKeyword(description);
  const relNorm = normalizeKeyword(relationship);
  const genNorm = normalizeKeyword(gender);
  const ageNorm = normalizeKeyword(age);
  const combined = [descNorm, relNorm, genNorm, ageNorm].filter(Boolean).join(" ");

  // --- 3.1. AGE YEARS & AGE GROUP ---
  let ageYears = null;
  let ageGroup = "";
  let ageLabel = age || "";

  const ageNumMatch =
    combined.match(/\b(\d{1,2})\s*(?:tuổi|t\b)/i) ||
    combined.match(/tuổi\s*(\d{1,2})\b/i);
  if (ageNumMatch) {
    const parsed = parseInt(ageNumMatch[1], 10);
    if (parsed >= 1 && parsed <= 105) {
      ageYears = parsed;
      if (parsed <= 11) {
        ageGroup = "child";
        ageLabel = `${parsed} tuổi (Trẻ em)`;
      } else if (parsed <= 17) {
        ageGroup = "teen";
        ageLabel = `${parsed} tuổi (Học sinh / Teen)`;
      } else if (parsed <= 25) {
        ageGroup = "young_adult";
        ageLabel = `${parsed} tuổi`;
      } else if (parsed <= 35) {
        ageGroup = "adult";
        ageLabel = `${parsed} tuổi`;
      } else if (parsed <= 50) {
        ageGroup = "middle_aged";
        ageLabel = `${parsed} tuổi (Trung niên)`;
      } else {
        ageGroup = "senior";
        ageLabel = `${parsed} tuổi (Người lớn tuổi)`;
      }
    }
  }

  if (!ageGroup) {
    const isChildPhrase =
      ageNorm.includes("dưới 6") ||
      ageNorm.includes("6 - 11") ||
      ageNorm.includes("6-11") ||
      ageNorm.includes("trẻ em") ||
      ageNorm.includes("nhỏ tuổi") ||
      combined.includes("nhỏ tuổi") ||
      combined.includes("ít tuổi") ||
      combined.includes("còn nhỏ") ||
      combined.includes("bé gái") ||
      combined.includes("bé trai") ||
      combined.includes("trẻ em") ||
      combined.includes("trẻ nhỏ") ||
      combined.includes("con nhỏ") ||
      combined.includes("con nít") ||
      combined.includes("thiếu nhi") ||
      combined.includes("mầm non") ||
      combined.includes("mẫu giáo") ||
      combined.includes("tiểu học") ||
      combined.includes("cấp 1") ||
      /\blớp\s*[1-5]\b/.test(combined) ||
      relNorm.includes("trẻ em");

    const isTeenPhrase =
      ageNorm.includes("12 - 17") ||
      ageNorm.includes("12-17") ||
      ageNorm.includes("dưới 18") ||
      ageNorm.includes("teen") ||
      combined.includes("tuổi teen") ||
      combined.includes("thiếu niên") ||
      combined.includes("cấp 2") ||
      combined.includes("cấp 3") ||
      combined.includes("thcs") ||
      combined.includes("thpt") ||
      combined.includes("học sinh") ||
      /\blớp\s*(?:6|7|8|9|10|11|12)\b/.test(combined);

    const isSeniorPhrase =
      ageNorm.includes("trên 50") ||
      ageNorm.includes("trên 60") ||
      ageNorm.includes("lớn tuổi") ||
      ageNorm.includes("cao tuổi") ||
      combined.includes("lớn tuổi") ||
      combined.includes("cao tuổi") ||
      combined.includes("người già") ||
      combined.includes("cao niên") ||
      combined.includes("về hưu") ||
      combined.includes("ông nội") ||
      combined.includes("bà nội") ||
      combined.includes("ông ngoại") ||
      combined.includes("bà ngoại") ||
      combined.includes("ông bà") ||
      relNorm.includes("ông / bà");

    const isMiddleAgedPhrase =
      ageNorm.includes("36 - 50") ||
      ageNorm.includes("36-50") ||
      combined.includes("trung niên") ||
      combined.includes("u40") ||
      combined.includes("u50");

    const isAdultPhrase =
      ageNorm.includes("26 - 35") ||
      ageNorm.includes("26-35") ||
      combined.includes("dân văn phòng");

    const isYoungAdultPhrase =
      ageNorm.includes("18 - 25") ||
      ageNorm.includes("18-25") ||
      combined.includes("sinh viên") ||
      combined.includes("đại học") ||
      combined.includes("trẻ tuổi") ||
      combined.includes("gen z");

    if (isChildPhrase) {
      ageGroup = "child";
      if (!ageLabel) ageLabel = "Nhỏ tuổi / Trẻ em";
    } else if (isSeniorPhrase) {
      ageGroup = "senior";
      if (!ageLabel) ageLabel = "Người lớn tuổi";
    } else if (isTeenPhrase) {
      ageGroup = "teen";
      if (!ageLabel) ageLabel = "Tuổi teen / Học sinh";
    } else if (isMiddleAgedPhrase) {
      ageGroup = "middle_aged";
      if (!ageLabel) ageLabel = "Trung niên (36-50)";
    } else if (isAdultPhrase) {
      ageGroup = "adult";
      if (!ageLabel) ageLabel = "Trưởng thành (26-35)";
    } else if (isYoungAdultPhrase) {
      ageGroup = "young_adult";
      if (!ageLabel) ageLabel = "Thanh niên (18-25)";
    }
  }

  // --- 3.2. GENDER ---
  let effectiveGender = "";
  if (genNorm.includes("nữ")) {
    effectiveGender = "Nữ";
  } else if (genNorm.includes("nam")) {
    effectiveGender = "Nam";
  } else {
    const hasFemaleHint =
      combined.includes("con gái") ||
      combined.includes("bé gái") ||
      combined.includes("em gái") ||
      combined.includes("chị gái") ||
      combined.includes("bạn gái") ||
      combined.includes("bạn nữ") ||
      combined.includes("nữ sinh") ||
      combined.includes("phụ nữ") ||
      combined.includes("thiếu nữ") ||
      combined.includes("cô giáo") ||
      combined.includes("cô gái") ||
      hasWholeWord(combined, "nữ") ||
      hasWholeWord(combined, "vợ") ||
      hasWholeWord(combined, "mẹ") ||
      hasWholeWord(combined, "má") ||
      hasWholeWord(combined, "bà") ||
      hasWholeWord(combined, "nàng");

    const hasMaleHint =
      combined.includes("con trai") ||
      combined.includes("bé trai") ||
      combined.includes("em trai") ||
      combined.includes("anh trai") ||
      combined.includes("bạn trai") ||
      combined.includes("bạn nam") ||
      combined.includes("nam sinh") ||
      combined.includes("nam giới") ||
      combined.includes("đàn ông") ||
      combined.includes("thầy giáo") ||
      hasWholeWord(combined, "nam") ||
      hasWholeWord(combined, "chồng") ||
      hasWholeWord(combined, "bố") ||
      hasWholeWord(combined, "cha") ||
      hasWholeWord(combined, "ông") ||
      hasWholeWord(combined, "chàng");

    if (hasFemaleHint && !hasMaleHint) effectiveGender = "Nữ";
    else if (hasMaleHint && !hasFemaleHint) effectiveGender = "Nam";
  }

  return { ageYears, ageGroup, ageLabel, effectiveGender };
}

// =====================================================
// 4. SEGMENT PROFILES & STRICT ISOLATION RULES
// =====================================================

const SEGMENT_ISOLATION = {
  child_girl: {
    blockedCategories: new Set([
      "nước hoa & làm đẹp",
      "nước hoa nam",
      "mỹ phẩm & làm đẹp",
      "trang sức & phụ kiện nữ",
      "thời trang nữ",
      "thời trang & quà mẹ",
      "phụ kiện nam",
      "đồng hồ & phụ kiện nam",
      "chăm sóc nam giới",
      "thời trang nam",
      "quà sức khỏe cao cấp",
      "sức khỏe & gia đình",
      "chăm sóc sức khỏe",
      "gia dụng & trà đạo",
      "trà & sức khỏe",
      "quà công sở & tri ân",
      "quà valentine & kỷ niệm",
      "hoa & quà lãng mạn",
      "nến thơm & thư giãn",
      "quà tân gia & gia dụng",
      "quà 20/10 & 8/3",
      "quà khai trương & phong thủy",
      "quà tết & sức khỏe",
      "văn phòng & cafe",
      "văn phòng & đời sống",
      "quà tốt nghiệp",
      "sách & tri thức",
      "công nghệ & thể thao",
      "công nghệ & nhiếp ảnh",
      "công nghệ & âm thanh",
      "công nghệ & phụ kiện",
      "thể thao & sức khỏe",
      "gaming & công nghệ",
    ]),
    blockedWords: [
      "nước hoa",
      "son môi",
      "son kem",
      "son lì",
      "son dưỡng",
      "mỹ phẩm",
      "trang điểm người lớn",
      "dây chuyền",
      "bông tai",
      "khuyên tai",
      "nhẫn",
      "lắc tay bạc",
      "lắc chân",
      "trang sức",
      "ví da",
      "ví nam",
      "ví nữ",
      "thắt lưng",
      "cạo râu",
      "cà vạt",
      "áo polo",
      "áo sơ mi",
      "bạn trai",
      "bạn gái",
      "người yêu",
      "valentine",
      "tình nhân",
      "lãng mạn",
      "trung niên",
      "cao tuổi",
      "người già",
      "tặng mẹ",
      "huyết áp",
      "yến sào",
      "hồng sâm",
      "đông trùng",
      "bút ký",
      "công sở",
      "massage",
      "cà phê",
      "bé trai",
      "em trai",
      "trẻ em trai",
      "nam sinh",
      "siêu nhân",
      "xe tăng",
      "xe tank",
      "chiến đấu",
      "bạo động",
      "bọc thép",
      "swat",
      "chườm bụng",
      "cài áo",
      "khăn lụa",
      "cử nhân",
      "tốt nghiệp",
      "nến thơm",
      "tinh dầu",
      "rượu",
      "giày cao gót",
    ],
  },
  child_boy: {
    blockedCategories: new Set([
      "nước hoa & làm đẹp",
      "nước hoa nam",
      "mỹ phẩm & làm đẹp",
      "trang sức & phụ kiện nữ",
      "đồ chơi bé gái & búp bê",
      "thời trang nữ",
      "thời trang & quà mẹ",
      "phụ kiện nam",
      "đồng hồ & phụ kiện nam",
      "chăm sóc nam giới",
      "thời trang nam",
      "quà sức khỏe cao cấp",
      "sức khỏe & gia đình",
      "chăm sóc sức khỏe",
      "gia dụng & trà đạo",
      "trà & sức khỏe",
      "quà công sở & tri ân",
      "quà valentine & kỷ niệm",
      "hoa & quà lãng mạn",
      "nến thơm & thư giãn",
      "quà tân gia & gia dụng",
      "quà 20/10 & 8/3",
      "quà khai trương & phong thủy",
      "quà tết & sức khỏe",
      "văn phòng & cafe",
      "văn phòng & đời sống",
      "quà tốt nghiệp",
      "sách & tri thức",
      "công nghệ & thể thao",
      "công nghệ & nhiếp ảnh",
      "công nghệ & âm thanh",
      "công nghệ & phụ kiện",
      "thể thao & sức khỏe",
    ]),
    blockedWords: [
      "búp bê",
      "barbie",
      "công chúa",
      "bé gái",
      "em gái",
      "trẻ em gái",
      "nữ sinh",
      "kuromi",
      "melody",
      "kẹp tóc",
      "cột tóc",
      "hạt cườm",
      "nước hoa",
      "son môi",
      "son dưỡng",
      "mỹ phẩm",
      "dây chuyền",
      "bông tai",
      "lắc tay",
      "nhẫn",
      "ví da",
      "thắt lưng",
      "cạo râu",
      "cà vạt",
      "áo polo",
      "áo sơ mi",
      "bạn gái",
      "người yêu",
      "valentine",
      "trung niên",
      "người già",
      "huyết áp",
      "yến sào",
      "hồng sâm",
      "bút ký",
      "công sở",
      "massage",
      "nến thơm",
      "tinh dầu",
      "váy",
      "đầm",
      "vườn hoa",
      "hoa hồng",
      "hoa tulip",
      "hoa lily",
      "lối hoa",
      "biển hoa",
      "cánh đồng hoa",
      "hoa cỏ",
      "hoa khô",
      "hoa len",
      "bình hoa",
      "hoa hướng dương",
      "thiệp giấy xoắn",
      "thiệp sinh nhật",
      "tố nữ",
      "tiệc trà",
      "móc len",
      "đan len",
      "thêu tay",
      "phong thủy",
      "bục gỗ",
    ],
  },
  kids: {
    blockedCategories: new Set([
      "nước hoa & làm đẹp",
      "nước hoa nam",
      "mỹ phẩm & làm đẹp",
      "trang sức & phụ kiện nữ",
      "thời trang nữ",
      "thời trang & quà mẹ",
      "phụ kiện nam",
      "đồng hồ & phụ kiện nam",
      "chăm sóc nam giới",
      "thời trang nam",
      "quà sức khỏe cao cấp",
      "sức khỏe & gia đình",
      "chăm sóc sức khỏe",
      "gia dụng & trà đạo",
      "trà & sức khỏe",
      "quà công sở & tri ân",
      "quà valentine & kỷ niệm",
      "hoa & quà lãng mạn",
      "nến thơm & thư giãn",
      "quà tân gia & gia dụng",
      "quà 20/10 & 8/3",
      "quà khai trương & phong thủy",
      "quà tết & sức khỏe",
      "văn phòng & cafe",
      "văn phòng & đời sống",
      "quà tốt nghiệp",
      "sách & tri thức",
      "công nghệ & thể thao",
      "công nghệ & nhiếp ảnh",
      "công nghệ & âm thanh",
      "công nghệ & phụ kiện",
    ]),
    blockedWords: [
      "nước hoa",
      "son môi",
      "mỹ phẩm",
      "dây chuyền",
      "bông tai",
      "nhẫn",
      "ví da",
      "thắt lưng",
      "cạo râu",
      "cà vạt",
      "valentine",
      "tình nhân",
      "trung niên",
      "người già",
      "huyết áp",
      "yến sào",
      "hồng sâm",
      "bút ký",
      "massage",
      "rượu",
      "nến thơm",
    ],
  },
  teen_girl: {
    blockedCategories: new Set([
      "phụ kiện nam",
      "đồng hồ & phụ kiện nam",
      "nước hoa nam",
      "chăm sóc nam giới",
      "thời trang nam",
      "quà sức khỏe cao cấp",
      "sức khỏe & gia đình",
      "thời trang & quà mẹ",
      "gia dụng & trà đạo",
      "quà tân gia & gia dụng",
      "quà khai trương & phong thủy",
    ]),
    blockedWords: [
      "cạo râu",
      "ví da nam",
      "thắt lưng nam",
      "đồng hồ nam",
      "nước hoa nam",
      "áo polo",
      "trung niên",
      "cao tuổi",
      "người già",
      "tặng mẹ",
      "chống lão hóa",
      "huyết áp",
      "yến sào",
      "hồng sâm",
      "nhẫn đôi",
      "bạn trai",
      "bé trai",
      "em trai",
      "trẻ em trai",
      "nam sinh",
      "siêu nhân",
      "xe tank",
    ],
  },
  teen_boy: {
    blockedCategories: new Set([
      "quà 20/10 & 8/3",
      "mỹ phẩm & làm đẹp",
      "trang sức & phụ kiện nữ",
      "đồ chơi bé gái & búp bê",
      "nước hoa & làm đẹp",
      "thời trang nữ",
      "thời trang & quà mẹ",
      "hoa & quà lãng mạn",
      "quà sức khỏe cao cấp",
      "sức khỏe & gia đình",
      "chăm sóc sức khỏe",
      "gia dụng & trà đạo",
      "quà tân gia & gia dụng",
      "quà khai trương & phong thủy",
    ]),
    blockedWords: [
      "son môi",
      "mỹ phẩm",
      "búp bê",
      "barbie",
      "công chúa",
      "bé gái",
      "kẹp tóc",
      "bông tai",
      "dây chuyền nữ",
      "lắc tay",
      "túi xách nữ",
      "nước hoa nữ",
      "váy",
      "đầm",
      "trung niên",
      "người già",
      "huyết áp",
      "yến sào",
      "hồng sâm",
      "chườm bụng",
      "hoa hồng sáp",
      "vườn hoa",
      "hoa hồng",
      "hoa tulip",
      "hoa lily",
      "lối hoa",
      "biển hoa",
      "cánh đồng hoa",
      "hoa cỏ",
      "hoa khô",
      "hoa len",
      "bình hoa",
      "hoa hướng dương",
      "thiệp giấy xoắn",
      "thiệp sinh nhật",
      "tố nữ",
      "tiệc trà",
      "móc len",
      "đan len",
      "thêu tay",
      "phong thủy",
      "bục gỗ",
    ],
  },
  senior_female: {
    blockedCategories: new Set([
      "đồ chơi bé gái & búp bê",
      "đồ chơi & mô hình",
      "học tập & mỹ thuật",
      "đồ dùng & phụ kiện bé",
      "sách & truyện thiếu nhi",
      "gấu bông & quà cute",
      "gaming & công nghệ",
      "đèn decor & gaming",
      "quà valentine & kỷ niệm",
      "quà tốt nghiệp",
      "phụ kiện nam",
      "đồng hồ & phụ kiện nam",
      "nước hoa nam",
      "chăm sóc nam giới",
      "thời trang nam",
      "chăm sóc sức khỏe",
    ]),
    blockedWords: [
      "búp bê",
      "đồ chơi",
      "lego",
      "gấu bông",
      "capybara",
      "kuromi",
      "gaming",
      "bàn phím",
      "chuột gaming",
      "bạn gái",
      "bạn trai",
      "valentine",
      "nhẫn đôi",
      "cạo râu",
      "ví nam",
      "thắt lưng nam",
      "kẹp tóc",
      "son kem lì",
      "chườm bụng kinh",
      "cho bé",
      "trẻ em",
      "học sinh",
    ],
  },
  senior_male: {
    blockedCategories: new Set([
      "đồ chơi bé gái & búp bê",
      "đồ chơi & mô hình",
      "học tập & mỹ thuật",
      "đồ dùng & phụ kiện bé",
      "sách & truyện thiếu nhi",
      "gấu bông & quà cute",
      "gaming & công nghệ",
      "đèn decor & gaming",
      "quà valentine & kỷ niệm",
      "quà tốt nghiệp",
      "quà 20/10 & 8/3",
      "hoa & quà lãng mạn",
      "mỹ phẩm & làm đẹp",
      "trang sức & phụ kiện nữ",
      "nước hoa & làm đẹp",
      "thời trang nữ",
      "nến thơm & thư giãn",
      "chăm sóc sức khỏe",
    ]),
    blockedWords: [
      "búp bê",
      "đồ chơi",
      "lego",
      "gấu bông",
      "gaming",
      "bàn phím",
      "son môi",
      "mỹ phẩm",
      "dây chuyền nữ",
      "bông tai",
      "túi xách nữ",
      "nước hoa nữ",
      "bạn gái",
      "valentine",
      "váy",
      "đầm",
      "cài áo",
      "tặng mẹ",
      "cho bé",
      "trẻ em",
      "chườm bụng",
    ],
  },
  senior: {
    blockedCategories: new Set([
      "đồ chơi bé gái & búp bê",
      "đồ chơi & mô hình",
      "học tập & mỹ thuật",
      "đồ dùng & phụ kiện bé",
      "sách & truyện thiếu nhi",
      "gấu bông & quà cute",
      "gaming & công nghệ",
      "đèn decor & gaming",
      "quà valentine & kỷ niệm",
      "quà tốt nghiệp",
      "hoa & quà lãng mạn",
      "mỹ phẩm & làm đẹp",
      "trang sức & phụ kiện nữ",
      "nước hoa & làm đẹp",
      "nước hoa nam",
      "chăm sóc sức khỏe",
    ]),
    blockedWords: [
      "búp bê",
      "đồ chơi",
      "lego",
      "gấu bông",
      "gaming",
      "son môi",
      "nước hoa",
      "valentine",
      "nhẫn đôi",
      "bạn gái",
      "bạn trai",
      "cho bé",
      "trẻ em",
      "học sinh",
      "chườm bụng",
    ],
  },
};

// =====================================================
// 4.5. INTEREST PROFILES (KẾT HỢP SỞ THÍCH VƯỢT ĐỊNH KIẾN ĐỘ TUỔI / GIỚI TÍNH)
// Ví dụ: "người già thích gaming", "mẹ thích chụp ảnh", "bé gái thích thể thao"...
// =====================================================

const INTEREST_PROFILES = {
  gaming: {
    triggers: [
      "gaming",
      "chơi game",
      "game thủ",
      "mê game",
      "thích game",
      "tay cầm",
      "gamepad",
      "bàn phím cơ",
      "chuột gaming",
      "console",
      "playstation",
      "esport",
      "gundam",
    ],
    wordTriggers: ["game"],
    categories: ["Gaming & Công Nghệ", "Công Nghệ & Âm Thanh", "Đồ Chơi & Mô Hình"],
    items: [
      "bàn phím cơ không dây",
      "chuột gaming không dây",
      "tai nghe gaming êm tai",
      "tay cầm chơi game bluetooth",
      "máy chơi game cầm tay retro",
      "lót chuột led rgb",
      "loa gaming",
    ],
    unblockWords: [
      "gaming",
      "bàn phím",
      "chuột",
      "chuột gaming",
      "tay cầm",
      "game",
      "máy chơi game",
      "tai nghe",
      "loa",
      "loa bluetooth",
      "mô hình",
      "gundam",
      "board game",
      "đồ chơi",
    ],
    label: "Gaming & Chơi game",
  },
  tech: {
    triggers: [
      "công nghệ",
      "tech",
      "đồ công nghệ",
      "smartwatch",
      "đồng hồ thông minh",
      "máy đọc sách",
      "gadget",
      "điện tử",
    ],
    wordTriggers: [],
    categories: [
      "Công Nghệ & Âm Thanh",
      "Công Nghệ & Thể Thao",
      "Công Nghệ & Phụ Kiện",
      "Công Nghệ & Nhiếp Ảnh",
    ],
    items: [
      "tai nghe bluetooth chống ồn",
      "đồng hồ thông minh",
      "loa bluetooth",
      "sạc dự phòng",
      "chuột công thái học",
      "máy đọc sách",
    ],
    unblockWords: [
      "tai nghe",
      "loa bluetooth",
      "sạc dự phòng",
      "chuột",
      "đồng hồ thông minh",
      "công nghệ",
    ],
    label: "Công nghệ",
  },
  instruments: {
    triggers: [
      "chơi đàn",
      "đánh đàn",
      "tập đàn",
      "học đàn",
      "thích đàn",
      "mê đàn",
      "nhạc cụ",
      "guitar",
      "ghi ta",
      "ukulele",
      "kalimba",
      "piano",
      "organ",
      "violin",
      "harmonica",
      "melodion",
      "xylophone",
      "trống cajon",
      "đánh trống",
      "chơi trống",
      "thổi sáo",
      "sáo trúc",
      "capo",
    ],
    wordTriggers: ["đàn", "sáo"],
    categories: ["Âm Nhạc & Nhạc Cụ"],
    items: [
      "đàn guitar acoustic cho người mới",
      "đàn ukulele gỗ soprano concert",
      "đàn kalimba 17 phím gỗ tự nhiên",
      "đàn organ piano điện tử mini",
      "kèn harmonica 10 lỗ 24 lỗ",
      "capo kẹp đàn guitar máy lên dây tuner",
      "bao đàn guitar giá đỡ đàn chữ a",
      "đàn violin sáo trúc trống cajon",
    ],
    unblockWords: [
      "đàn",
      "guitar",
      "ghi ta",
      "ukulele",
      "kalimba",
      "piano",
      "organ",
      "violin",
      "harmonica",
      "melodion",
      "xylophone",
      "trống",
      "cajon",
      "sáo",
      "capo",
      "tuner",
      "nhạc cụ",
      "bao đàn",
      "giá đỡ đàn",
    ],
    label: "Chơi đàn & Nhạc cụ",
  },
  music: {
    triggers: [
      "âm nhạc",
      "nghe nhạc",
      "ca hát",
      "karaoke",
      "đĩa than",
      "vinyl",
      "máy nghe nhạc",
      "audiophile",
      "mê nhạc",
      "thích nhạc",
    ],
    wordTriggers: ["nhạc"],
    categories: ["Công Nghệ & Âm Thanh", "Âm Nhạc & Nhạc Cụ"],
    items: [
      "tai nghe chụp tai nghe nhạc",
      "loa bluetooth cổ điển vintage",
      "đĩa than vinyl",
      "máy nghe nhạc mp3",
      "micro karaoke bluetooth",
      "đàn kalimba 17 phím",
    ],
    unblockWords: ["tai nghe", "loa bluetooth", "loa", "nhạc", "karaoke", "kalimba", "ukulele", "harmonica", "vinyl", "đĩa than", "máy nghe nhạc"],
    label: "Âm nhạc & Nghe nhạc",
  },
  sports: {
    triggers: [
      "thể thao",
      "tập gym",
      "yoga",
      "cầu lông",
      "pickleball",
      "bóng đá",
      "đá bóng",
      "đá banh",
      "bóng rổ",
      "bóng bàn",
      "bóng chuyền",
      "tennis",
      "trượt ván",
      "patin",
      "skateboard",
      "boxing",
      "võ thuật",
      "chạy bộ",
      "marathon",
      "đạp xe",
      "bơi lội",
      "đi bơi",
      "vận động",
      "thể dục",
      "fitness",
    ],
    wordTriggers: ["gym", "bơi"],
    categories: ["Thể Thao & Sức Khỏe", "Công Nghệ & Thể Thao"],
    items: [
      "vợt pickleball",
      "vợt cầu lông",
      "thảm tập yoga",
      "kính bơi chống sương",
      "đai chạy bộ thể thao",
      "đèn xe đạp",
      "dây kháng lực tập gym",
      "súng massage giãn cơ",
      "đồng hồ thể thao",
      "dây nhảy thông minh",
    ],
    unblockWords: ["thể thao", "yoga", "cầu lông", "pickleball", "bóng đá", "túi trống", "gym", "kính bơi", "chạy bộ", "xe đạp", "massage", "dây kháng lực"],
    label: "Thể thao & Vận động",
  },
  books: {
    triggers: [
      "đọc sách",
      "mê sách",
      "thích sách",
      "sách hay",
      "tri thức",
      "tiểu thuyết",
      "đọc truyện",
      "thích truyện",
      "truyện tranh",
      "truyện cổ tích",
      "book",
    ],
    wordTriggers: ["sách", "truyện"],
    categories: ["Sách & Tri Thức", "Sách & Truyện Thiếu Nhi"],
    items: ["sách hay", "sách dưỡng sinh sức khỏe", "truyện tranh", "đèn đọc sách"],
    unblockWords: ["sách", "truyện"],
    label: "Đọc sách & Truyện",
  },
  art_diy: {
    triggers: [
      "nghệ thuật",
      "hội họa",
      "vẽ tranh",
      "tập vẽ",
      "thích vẽ",
      "mê vẽ",
      "tô màu",
      "màu nước",
      "màu acrylic",
      "gouache",
      "marker",
      "bảng vẽ",
      "wacom",
      "sketch",
      "giá vẽ",
      "canvas",
      "tranh số hóa",
      "tranh đính đá",
      "mỹ thuật",
    ],
    wordTriggers: ["vẽ"],
    categories: ["Học Tập & Mỹ Thuật", "Nghệ Thuật & DIY", "Thủ Công & Handmade"],
    items: [
      "bảng vẽ điện tử wacom",
      "bộ bút màu marker vẽ tranh",
      "bộ màu acrylic gouache",
      "sổ vẽ màu nước sketch",
      "giá vẽ tranh gỗ kèm khung canvas",
      "tranh tô màu theo số hóa",
      "bộ màu nước vẽ tranh",
    ],
    unblockWords: ["vẽ", "tô màu", "màu", "bảng vẽ", "wacom", "marker", "acrylic", "sketch", "tranh", "diy", "học sinh", "canvas"],
    label: "Vẽ & Hội họa",
  },
  handmade: {
    triggers: [
      "đồ thủ công",
      "thủ công",
      "handmade",
      "diy",
      "thêu tay",
      "đan len",
      "móc len",
      "amigurumi",
      "đất sét",
      "tự làm nến",
      "con dấu sáp",
      "origami",
      "gấp giấy",
      "resin",
      "khéo tay",
      "nhà gỗ diy",
    ],
    wordTriggers: [],
    categories: ["Thủ Công & Handmade", "Nghệ Thuật & DIY"],
    items: [
      "bộ thêu tay handmade",
      "bộ đất sét tự khô nặn tượng",
      "bộ nguyên liệu tự làm nến thơm",
      "bộ móc len thú bông amigurumi",
      "bộ con dấu sáp niêm phong thư",
      "giấy gấp origami nhật bản",
      "bộ đổ nhựa resin epoxy",
      "mô hình nhà gỗ diy",
    ],
    unblockWords: ["thủ công", "handmade", "diy", "đất sét", "origami", "resin", "đồ chơi", "mô hình", "lắp ráp", "xếp hình", "học sinh"],
    label: "Đồ thủ công & Handmade",
  },
  foodie: {
    triggers: [
      "ăn uống",
      "ăn vặt",
      "đồ ăn",
      "ẩm thực",
      "foodie",
      "bánh kẹo",
      "mochi",
      "trái cây sấy",
      "matcha",
      "đặc sản",
      "thích ăn",
      "mê ăn",
      "tâm hồn ăn uống",
    ],
    wordTriggers: ["bánh", "kẹo"],
    categories: ["Ẩm Thực & Ăn Vặt", "Quà Tân Gia & Gia Dụng"],
    items: [
      "hộp quà bánh kẹo nhập khẩu mochi",
      "hộp quà trái cây sấy hạt dinh dưỡng",
      "bộ dụng cụ pha trà matcha chasen",
      "set đồ ăn vặt đặc sản đóng hộp",
      "khuôn làm bánh ngọt",
      "máy nướng bánh mì sandwich mini",
    ],
    unblockWords: ["bánh", "kẹo", "mochi", "trái cây sấy", "hạt dinh dưỡng", "matcha", "ăn vặt", "hộp cơm", "bếp", "làm bánh"],
    label: "Ăn uống & Ẩm thực",
  },
  gardening: {
    triggers: [
      "trồng cây",
      "làm vườn",
      "cây cảnh",
      "sen đá",
      "bonsai",
      "terrarium",
      "yêu cây",
      "chăm cây",
      "chậu cây",
    ],
    wordTriggers: [],
    categories: ["Trồng Cây & Làm Vườn"],
    items: [
      "chậu cây gốm sứ mini",
      "bộ dụng cụ làm vườn mini",
      "bình tưới cây phun sương thủy tinh",
      "chậu cây tự tưới thông minh",
      "bộ tiểu cảnh terrarium sen đá",
    ],
    unblockWords: ["chậu cây", "làm vườn", "bình tưới", "terrarium", "sen đá", "bonsai"],
    label: "Trồng cây & Làm vườn",
  },
  pets: {
    triggers: [
      "thú cưng",
      "nuôi thú",
      "động vật",
      "nuôi mèo",
      "nuôi chó",
      "yêu mèo",
      "yêu chó",
      "thích mèo",
      "thích chó",
      "con sen",
      "corgi",
      "shiba",
      "husky",
      "poodle",
      "hamster",
      "chuột hamster",
      "chuột lang",
      "bọ ú",
      "nuôi cá",
      "cá cảnh",
      "bể cá",
      "thủy sinh",
      "pet lover",
      "chó mèo",
    ],
    wordTriggers: ["mèo", "chó", "cún", "pet"],
    categories: ["Thú Cưng & Pet Lovers", "Gấu Bông & Quà Cute"],
    items: [
      "đèn ngủ hình thú silicon cảm ứng",
      "cốc sứ hình thú dễ thương",
      "gấu bông thú cưng mềm mịn",
      "gối ôm hình thú dễ thương",
      "phụ kiện đồ chơi thú cưng",
    ],
    unblockWords: [
      "mèo",
      "chó",
      "corgi",
      "shiba",
      "hamster",
      "vịt",
      "gà",
      "thỏ",
      "capybara",
      "gấu trúc",
      "panda",
      "heo",
      "cánh cụt",
      "cú mèo",
      "vẹt",
      "bể cá",
      "cá mập",
      "rùa",
      "bạch tuộc",
      "khủng long",
      "thú cưng",
      "gối ôm",
      "gấu bông",
      "đồ chơi",
      "đèn ngủ",
      "cốc sứ",
      "móc khóa",
      "túi tote",
      "mô hình",
    ],
    label: "Yêu thú cưng & Động vật",
  },
  camping: {
    triggers: [
      "cắm trại",
      "dã ngoại",
      "camping",
      "picnic",
      "leo núi",
      "trekking",
      "glamping",
      "ngoài trời",
    ],
    wordTriggers: ["phượt"],
    categories: ["Cắm Trại & Dã Ngoại", "Du Lịch & Đời Sống"],
    items: [
      "đèn lều cắm trại cổ điển",
      "ghế xếp cắm trại gấp gọn",
      "thảm picnic chống thấm",
      "bộ nồi dã ngoại gấp gọn",
      "bình giữ nhiệt dã ngoại",
    ],
    unblockWords: ["cắm trại", "dã ngoại", "picnic", "camping", "đèn lều", "ghế xếp", "nồi dã ngoại", "du lịch"],
    label: "Cắm trại & Dã ngoại",
  },
  mindfulness: {
    triggers: [
      "thiền",
      "trầm hương",
      "chữa lành",
      "tâm linh",
      "chuông xoay",
      "tắm thư giãn",
      "bath bomb",
      "muối tắm",
      "ngủ ngon",
      "chăm sóc bản thân",
      "self-care",
      "gua sha",
    ],
    wordTriggers: ["spa"],
    categories: ["Thiền & Chăm Sóc Bản Thân", "Nến Thơm & Thư Giãn"],
    items: [
      "thác khói trầm hương gốm sứ",
      "chuông xoay tây tạng thiền định",
      "set bom tắm bath bomb muối tắm",
      "bịt mắt ngủ lụa tơ tằm thảo dược",
      "thanh lăn đá ngọc bích gua sha",
      "nến thơm tinh dầu",
    ],
    unblockWords: ["trầm hương", "thác khói", "chuông xoay", "bath bomb", "muối tắm", "bịt mắt", "gua sha", "nến thơm", "tinh dầu", "massage", "spa"],
    label: "Thiền, Spa & Chăm sóc bản thân",
  },
  cinema_anime: {
    triggers: [
      "xem phim",
      "điện ảnh",
      "phim ảnh",
      "rạp phim",
      "anime",
      "manga",
      "otaku",
      "blindbox",
      "blind box",
      "pop mart",
      "sưu tầm mô hình",
      "one piece",
      "naruto",
      "máy chiếu",
    ],
    wordTriggers: ["phim"],
    categories: ["Công Nghệ & Giải Trí", "Đồ Chơi & Mô Hình", "Đèn Decor & Gaming"],
    items: [
      "máy chiếu mini xem phim tại nhà",
      "đèn hoàng hôn sunset lamp decor",
      "hộp mù blindbox pop mart",
      "mô hình nhân vật anime trưng bày",
      "mô hình gundam",
    ],
    unblockWords: ["máy chiếu", "blindbox", "pop mart", "anime", "mô hình", "gundam", "đồ chơi", "đèn", "sunset"],
    label: "Điện ảnh, Anime & Sưu tầm",
  },
  boardgame_puzzle: {
    triggers: [
      "board game",
      "boardgame",
      "ghép hình",
      "puzzle",
      "cờ vua",
      "cờ tướng",
      "đánh cờ",
      "chơi cờ",
      "trí tuệ",
      "rubik",
      "ma sói",
      "catan",
      "mèo nổ",
    ],
    wordTriggers: [],
    categories: ["Giải Trí & Board Game", "Đồ Chơi & Mô Hình"],
    items: [
      "tranh ghép hình puzzle 1000 mảnh",
      "bộ cờ vua gỗ cao cấp",
      "bộ cờ tướng gỗ hương",
      "board game catan ma sói nhóm bạn",
      "khối rubik tốc độ nam châm",
    ],
    unblockWords: ["board game", "puzzle", "ghép hình", "cờ vua", "cờ tướng", "rubik", "đồ chơi", "xếp hình"],
    label: "Board Game, Cờ & Trí tuệ",
  },
  journaling: {
    triggers: [
      "viết lách",
      "nhật ký",
      "bullet journal",
      "sổ tay",
      "ghi chép",
      "washi tape",
      "thư pháp",
      "calligraphy",
      "văn phòng phẩm",
      "viết chữ đẹp",
      "stationery",
    ],
    wordTriggers: [],
    categories: ["Sổ Tay & Bullet Journal", "Quà Công Sở & Tri Ân"],
    items: [
      "sổ tay bullet journal chấm dot",
      "bộ bút brush pen pastel",
      "set sticker washi tape vintage",
      "bộ bút thư pháp calligraphy",
      "bút máy cao cấp kèm mực",
    ],
    unblockWords: ["sổ tay", "bullet journal", "washi tape", "sticker", "brush pen", "thư pháp", "calligraphy", "bút máy", "bút ký", "học sinh"],
    label: "Viết lách & Bullet Journal",
  },
  science_astro: {
    triggers: [
      "thiên văn",
      "khoa học",
      "khám phá",
      "vũ trụ",
      "ngắm sao",
      "kính thiên văn",
      "kính hiển vi",
      "địa lý",
      "stem",
      "vật lý",
    ],
    wordTriggers: [],
    categories: ["Khoa Học & Khám Phá", "Sách & Tri Thức", "Đồ Chơi & Mô Hình"],
    items: [
      "kính thiên văn ngắm sao",
      "quả địa cầu phát sáng đèn ngủ",
      "kính hiển vi mini khám phá",
      "mô hình lắp ráp stem khoa học",
      "sách khoa học vũ trụ",
    ],
    unblockWords: ["kính thiên văn", "quả địa cầu", "kính hiển vi", "con lắc", "đồng hồ cát", "đèn ngủ", "khoa học", "stem", "mô hình", "lắp ráp", "học sinh", "sách"],
    label: "Thiên văn & Khoa học",
  },
  fishing: {
    triggers: [
      "câu cá",
      "đi câu",
      "cần câu",
      "mê câu",
      "thích câu",
      "cần thủ",
    ],
    wordTriggers: [],
    categories: ["Câu Cá & Ngoài Trời", "Cắm Trại & Dã Ngoại"],
    items: [
      "cần câu cá gấp gọn mini",
      "hộp đựng phụ kiện mồi câu cá",
      "mũ rộng vành chống nắng câu cá",
      "ghế xếp câu cá gấp gọn",
    ],
    unblockWords: ["cần câu", "mồi câu", "câu cá", "ghế xếp", "mũ rộng vành", "dã ngoại"],
    label: "Câu cá & Ngoài trời",
  },
  coffee_tea: {
    triggers: ["cà phê", "cafe", "coffee", "pha chế", "espresso", "trà đạo", "uống trà", "thích trà"],
    wordTriggers: [],
    categories: ["Văn Phòng & Cafe", "Gia Dụng & Trà Đạo", "Trà & Sức Khỏe", "Ẩm Thực & Ăn Vặt"],
    items: [
      "máy pha cà phê espresso mini",
      "ấm rót cổ ngỗng pour over",
      "phin pha cà phê cao cấp",
      "cốc sứ giữ nhiệt",
      "bộ ấm chén trà",
      "bộ dụng cụ pha trà matcha",
      "trà ô long",
    ],
    unblockWords: ["cà phê", "cafe", "trà", "ấm chén", "cốc sứ", "matcha"],
    label: "Cafe & Trà đạo",
  },
  cooking: {
    triggers: ["nấu ăn", "làm bánh", "nhà bếp", "nội trợ", "đầu bếp"],
    wordTriggers: [],
    categories: ["Quà Tân Gia & Gia Dụng", "Ẩm Thực & Ăn Vặt", "Sách & Tri Thức"],
    items: [
      "nồi chiên không dầu",
      "bộ dụng cụ khuôn làm bánh",
      "máy nướng bánh mì mini",
      "bộ dao làm bếp nhật",
      "máy làm sữa hạt",
      "nồi lẩu điện mini",
      "sách nấu ăn làm bánh",
    ],
    unblockWords: ["nồi chiên", "bếp", "dao", "nấu ăn", "làm bánh", "khuôn bánh", "máy nướng bánh"],
    label: "Nấu ăn & Làm bánh",
  },
  photography_travel: {
    triggers: ["chụp ảnh", "nhiếp ảnh", "máy ảnh", "du lịch", "phượt", "đi chơi xa", "travel"],
    wordTriggers: [],
    categories: ["Công Nghệ & Nhiếp Ảnh", "Du Lịch & Đời Sống", "Văn Phòng & Đời Sống"],
    items: [
      "máy ảnh chụp lấy liền instax",
      "gậy chụp ảnh tripod",
      "gối cổ chữ u cao su non",
      "túi du lịch chống nước",
      "bình giữ nhiệt du lịch",
    ],
    unblockWords: ["máy ảnh", "camera", "instax", "tripod", "du lịch", "gối cổ"],
    label: "Chụp ảnh & Du lịch",
  },
  beauty: {
    triggers: ["làm đẹp", "mỹ phẩm", "skincare", "chăm sóc da", "trang điểm", "makeup"],
    wordTriggers: [],
    categories: ["Mỹ Phẩm & Làm Đẹp", "Nước Hoa & Làm Đẹp"],
    items: ["son môi", "máy rửa mặt", "serum dưỡng da", "nước hoa", "máy sấy tóc ion âm"],
    unblockWords: ["mỹ phẩm", "dưỡng da", "skincare", "máy rửa mặt", "son môi", "nước hoa"],
    label: "Làm đẹp",
  },
  fashion: {
    triggers: ["thời trang", "phối đồ", "mặc đẹp", "fashion"],
    wordTriggers: [],
    categories: ["Thời Trang Nữ", "Thời Trang Nam", "Thời Trang & Phụ Kiện"],
    items: ["túi xách thời trang", "đồng hồ thời trang", "áo polo", "khăn choàng", "kính mát"],
    unblockWords: ["thời trang", "túi xách", "đồng hồ", "khăn", "kính mát"],
    label: "Thời trang",
  },
  plush_cute: {
    triggers: ["gấu bông", "thú bông", "capybara", "kuromi"],
    wordTriggers: [],
    categories: ["Gấu Bông & Quà Cute"],
    items: ["gấu bông capybara", "gấu bông dễ thương", "thú nhồi bông mềm mịn"],
    unblockWords: ["gấu bông", "thú nhồi bông", "capybara", "kuromi", "shiba"],
    label: "Gấu bông & Dễ thương",
  },
  scent_relax: {
    triggers: ["nến thơm", "tinh dầu", "thư giãn", "thơm phòng"],
    wordTriggers: [],
    categories: ["Nến Thơm & Thư Giãn", "Thiền & Chăm Sóc Bản Thân"],
    items: ["nến thơm tinh dầu", "máy xông khuếch tán tinh dầu", "bịt mắt ngủ lụa tơ tằm"],
    unblockWords: ["nến thơm", "tinh dầu", "máy xông"],
    label: "Nến thơm & Thư giãn",
  },
};

const ANIMAL_SPECIES_PROFILES = {
  cat: {
    label: "Yêu mèo",
    triggers: [
      "nuôi mèo", "yêu mèo", "thích mèo", "mê mèo", "con sen", "mèo con",
      "mèo anh", "mèo mướp", "hình mèo", "tai mèo", "mèo hoàng thượng",
      "kitty", "hello kitty", "doraemon",
    ],
    wordTriggers: ["mèo", "cat"],
    matchTerms: [
      "mèo", "kitty", "doraemon", "cào móng", "catnip", "cỏ bạc hà",
      "cần câu mèo", "hoàng thượng", "meow",
    ],
    matchWholeWords: ["mèo", "cat"],
    excludeTerms: [
      "cho chó", "chó cưng", "corgi", "shiba", "husky", "poodle", "alaska",
      "golden", "pug", "cún", "hamster", "chuột lang", "bọ ú", "bể cá",
      "hồ cá", "khủng long", "cá mập", "mèo nổ", "cú mèo",
    ],
    softPenaltyTerms: ["chó mèo", "chó và mèo", "chó, mèo", "chó/mèo"],
    items: [
      "gấu bông mèo dễ thương",
      "đèn ngủ hình mèo silicon",
      "cốc sứ hình mèo nắp tai mèo",
      "móc khóa hình mèo dễ thương",
      "túi tote hình mèo",
      "trụ cào móng đồ chơi cho mèo",
      "gối ôm hình mèo hoàng thượng",
    ],
  },
  dog: {
    label: "Yêu chó",
    triggers: [
      "nuôi chó", "yêu chó", "thích chó", "mê chó", "chó cưng", "cún cưng",
      "hình chó", "corgi", "shiba", "husky", "poodle", "alaska", "pomeranian",
      "phốc sóc", "golden", "samoyed", "cậu vàng", "pug", "snoopy",
    ],
    wordTriggers: ["chó", "cún", "dog"],
    matchTerms: [
      "corgi", "shiba", "husky", "poodle", "alaska", "pug", "golden", "samoyed",
      "cún", "cậu vàng", "chó bông", "cho chó", "chó cưng", "hình chó",
      "gấu bông chó", "gối ôm chó", "snoopy", "pompompurin", "cinnamoroll",
    ],
    matchWholeWords: ["chó", "cún", "dog", "puppy"],
    excludeTerms: [
      "cho mèo", "cào móng", "cần câu mèo", "catnip", "hamster", "chuột lang",
      "bọ ú", "bể cá", "hồ cá", "kitty", "doraemon", "mèo hoàng thượng", "mèo bông",
    ],
    softPenaltyTerms: ["chó mèo", "chó và mèo", "chó, mèo", "chó/mèo"],
    items: [
      "gấu bông chó corgi shiba",
      "gấu bông chó husky poodle",
      "đèn ngủ hình chó dễ thương",
      "cốc sứ hình chó corgi shiba",
      "đồ chơi cho chó cưng",
    ],
  },
  hamster: {
    label: "Chuột Hamster & Thú nhỏ",
    triggers: [
      "hamster", "chuột hamster", "chuột bạch", "chuột lang", "bọ ú",
      "nhím kiểng", "sóc bay", "guinea pig",
    ],
    wordTriggers: [],
    matchTerms: [
      "hamster", "chuột hamster", "chuột lang", "bọ ú", "nhím kiểng",
      "sóc bay", "guinea pig", "gấu bông chuột", "chuột bông", "wheel chạy",
      "bánh xe chạy",
    ],
    matchWholeWords: ["hamster"],
    excludeTerms: [
      "chuột gaming", "chuột không dây", "chuột máy tính", "chuột bluetooth",
      "chuột quang", "chuột có dây", "chuột công thái học", "lót chuột",
      "gaming mouse", "wireless mouse", "cho chó", "cho mèo", "cào móng",
      "bể cá", "hồ cá",
    ],
    items: [
      "gấu bông chuột hamster dễ thương",
      "nhà gỗ lồng nuôi chuột hamster",
      "bánh xe wheel chạy cho hamster",
      "đồ chơi cầu trượt xích đu hamster",
    ],
  },
  duck: {
    label: "Yêu vịt dễ thương",
    triggers: [
      "con vịt", "vịt vàng", "vịt con", "vịt bông", "vịt má hồng",
      "thích vịt", "yêu vịt", "hình vịt", "đèn vịt", "vịt donald",
      "vịt béo", "vịt lười", "vịt nằm",
    ],
    wordTriggers: ["vịt", "duck"],
    matchTerms: ["vịt vàng", "vịt con", "con vịt", "hình vịt", "vịt lười", "vịt bông", "vịt nằm", "vịt donald", "psyduck", "vịt đội"],
    matchWholeWords: ["vịt", "duck"],
    excludeTerms: [
      "thịt vịt", "trứng vịt", "cháo vịt", "lông vịt", "cầu lông", "cho chó",
      "cho mèo", "chó mèo", "bàn cào móng", "trụ cào móng", "cào móng",
      "hamster", "bể cá",
    ],
    items: [
      "đèn ngủ hình vịt nằm silicon",
      "gấu bông vịt vàng má hồng",
      "cốc sứ hình vịt dễ thương",
      "móc khóa hình vịt",
    ],
  },
  chicken: {
    label: "Yêu gà con",
    triggers: [
      "gà con", "con gà", "gà bông", "thích gà", "yêu gà", "hình gà",
      "gà vàng", "gà mập", "gà trống", "gà dễ thương",
    ],
    wordTriggers: ["gà"],
    matchTerms: [
      "gà con", "gà bông", "hình gà", "con gà", "chú gà", "gà vàng",
      "gà mập", "gà trống", "gà lười", "gà ngố",
    ],
    matchWholeWords: ["gà", "chick", "chicken"],
    excludeTerms: [
      "khô gà", "thịt gà", "chân gà", "cơm gà", "gà rán", "ức gà",
      "cho chó", "cho mèo", "chó mèo", "bàn cào móng", "trụ cào móng",
      "cào móng", "hamster", "bể cá",
    ],
    items: [
      "gấu bông gà con dễ thương",
      "đèn ngủ hình gà con silicon",
      "cốc sứ hình gà dễ thương",
      "móc khóa hình gà con",
    ],
  },
  rabbit: {
    label: "Yêu thỏ",
    triggers: [
      "con thỏ", "thỏ bông", "thỏ trắng", "thỏ tai dài", "nuôi thỏ",
      "thích thỏ", "yêu thỏ", "hình thỏ", "tai thỏ", "bunny", "rabbit",
      "miffy", "melody",
    ],
    wordTriggers: ["thỏ"],
    matchTerms: ["con thỏ", "thỏ bông", "thỏ trắng", "thỏ tai dài", "thỏ con", "hình thỏ", "ly sứ thỏ", "thỏ tiểu thư", "miffy", "melody", "stella"],
    matchWholeWords: ["thỏ", "bunny", "rabbit"],
    excludeTerms: [
      "thịt thỏ", "cho chó", "cho mèo", "chó mèo", "cào móng", "hamster", "bể cá",
    ],
    items: [
      "gấu bông thỏ tai dài dễ thương",
      "đèn ngủ hình thỏ silicon",
      "cốc sứ hình thỏ dễ thương",
      "móc khóa hình thỏ",
    ],
  },
  capybara: {
    label: "Yêu Capybara",
    triggers: ["capybara", "chuột lang nước"],
    wordTriggers: [],
    matchTerms: ["capybara", "chuột lang nước"],
    matchWholeWords: ["capybara"],
    excludeTerms: ["cho chó", "cho mèo", "chó mèo", "hamster", "bể cá", "cào móng"],
    items: [
      "gấu bông capybara dễ thương",
      "đèn ngủ capybara silicon",
      "móc khóa capybara",
    ],
  },
  panda: {
    label: "Yêu Gấu trúc Panda",
    triggers: ["gấu trúc", "panda"],
    wordTriggers: [],
    matchTerms: ["gấu trúc", "panda"],
    matchWholeWords: ["panda"],
    excludeTerms: ["cho chó", "cho mèo", "chó mèo", "hamster", "bể cá", "cào móng"],
    items: [
      "đèn ngủ gấu trúc panda silicon",
      "gấu trúc bông panda dễ thương",
      "móc khóa gấu trúc panda",
    ],
  },
  pig: {
    label: "Yêu Heo dễ thương",
    triggers: [
      "con heo", "heo hồng", "heo bông", "heo đất", "thích heo", "yêu heo",
      "hình heo", "lợn hồng", "heo mập", "heo con", "peppa", "heo lulu",
    ],
    wordTriggers: ["heo", "pig"],
    matchTerms: ["gấu bông heo", "gối ôm heo", "heo hồng", "heo bông", "heo đất", "heo lười", "con heo", "hình heo", "peppa", "heo lulu"],
    matchWholeWords: ["heo", "lợn", "pig"],
    excludeTerms: [
      "thịt heo", "khô heo", "da heo", "tai heo", "heo quay", "da lợn",
      "bánh da lợn", "bánh mì", "cho chó", "cho mèo", "chó mèo", "hamster",
      "bể cá", "cào móng",
    ],
    items: [
      "gấu bông heo hồng dễ thương",
      "heo đất tiết kiệm dễ thương",
      "đèn ngủ hình heo",
    ],
  },
  bird: {
    label: "Chim cánh cụt, Vẹt & Cú mèo",
    triggers: [
      "chim cánh cụt", "cánh cụt", "penguin", "cú mèo", "chim vẹt",
      "nuôi chim", "yêu chim", "thích chim", "thích vẹt", "nuôi vẹt",
      "chim sẻ", "chim bồ câu", "hồng hạc", "flamingo",
    ],
    wordTriggers: ["vẹt", "chim", "penguin", "owl"],
    matchTerms: [
      "cánh cụt", "penguin", "cú mèo", "chim vẹt", "bồ câu", "hồng hạc",
      "flamingo", "yến phụng", "chim bông", "chú chim",
    ],
    matchWholeWords: ["chim", "vẹt", "owl", "penguin", "bird", "parrot"],
    excludeTerms: [
      "tổ yến", "yến sào", "yến chưng", "cây hồng hạc", "cho chó", "cho mèo",
      "chó mèo", "hamster", "bể cá", "cào móng", "bowl",
    ],
    items: [
      "gấu bông chim cánh cụt dễ thương",
      "gấu bông cú mèo dễ thương",
      "gấu bông chim vẹt",
    ],
  },
  fish: {
    label: "Cá cảnh & Thủy sinh",
    triggers: [
      "nuôi cá", "cá cảnh", "bể cá", "hồ cá", "thủy sinh", "thuỷ sinh",
      "cá betta", "cá vàng", "cá koi", "thích cá cảnh", "chơi cá",
    ],
    wordTriggers: ["aquarium"],
    matchTerms: [
      "bể cá", "hồ cá", "cá cảnh", "thủy sinh", "thuỷ sinh", "betta",
      "cá vàng", "cá koi", "aquarium",
    ],
    matchWholeWords: ["betta", "aquarium"],
    excludeTerms: [
      "cần câu", "mồi câu", "câu cá", "dầu cá", "nước mắm", "cho chó",
      "cho mèo", "chó mèo", "hamster", "cào móng",
    ],
    items: [
      "bể cá mini để bàn có đèn led",
      "hồ cá mini thủy sinh văn phòng",
      "bể cá betta để bàn",
    ],
  },
  marine: {
    label: "Sinh vật biển (Cá mập, Rùa, Bạch tuộc)",
    triggers: [
      "cá mập", "shark", "bạch tuộc", "octopus", "rùa biển", "con rùa",
      "nuôi rùa", "thích rùa", "cá heo", "cá voi", "hải cẩu", "rái cá",
    ],
    wordTriggers: ["rùa", "shark"],
    matchTerms: [
      "cá mập", "bạch tuộc", "octopus", "rùa biển", "con rùa", "gấu bông rùa",
      "lắp ráp rùa", "cá heo", "cá voi", "hải cẩu", "rái cá",
    ],
    matchWholeWords: ["rùa", "shark", "turtle", "whale", "dolphin", "otter"],
    excludeTerms: [
      "cần câu", "cho chó", "cho mèo", "chó mèo", "hamster", "cào móng",
      "tai nghe", "razer", "blackshark", "thùng đá", "naturehike",
    ],
    items: [
      "gấu bông cá mập dễ thương",
      "gấu bông rùa biển dễ thương",
      "gấu bông bạch tuộc cảm xúc",
    ],
  },
  dino: {
    label: "Yêu Khủng long",
    triggers: ["khủng long", "dinosaur", "t-rex", "trex"],
    wordTriggers: ["dino"],
    matchTerms: ["khủng long", "dinosaur", "dino", "t-rex", "trex"],
    matchWholeWords: ["dino"],
    excludeTerms: ["cho chó", "cho mèo", "hamster", "bể cá", "cào móng"],
    items: [
      "gấu bông khủng long xanh dễ thương",
      "mô hình khủng long lắp ráp",
      "đồ chơi khủng long",
    ],
  },
  woodland_fantasy: {
    label: "Thú dễ thương (Cáo, Sóc, Kỳ lân, Cừu)",
    triggers: [
      "con cáo", "cáo bông", "thích cáo", "con sóc", "sóc bông", "thích sóc",
      "kỳ lân", "unicorn", "hươu cao cổ", "koala", "cừu bông", "con cừu", "bò sữa",
    ],
    wordTriggers: ["cáo", "sóc", "unicorn", "koala", "cừu"],
    matchTerms: [
      "con cáo", "cáo bông", "hình cáo", "fox", "con sóc", "sóc bông",
      "squirrel", "kỳ lân", "unicorn", "hươu", "koala", "cừu", "sheep",
      "bò sữa", "stitch", "lotso",
    ],
    matchWholeWords: ["cáo", "sóc", "fox", "unicorn", "koala", "cừu"],
    excludeTerms: ["cho chó", "cho mèo", "hamster", "bể cá", "cào móng"],
    items: [
      "gấu bông con cáo dễ thương",
      "gấu bông con sóc dễ thương",
      "gấu bông kỳ lân unicorn",
    ],
  },
};

function cleanAnimalMatchText(text) {
  return String(text || "")
    .replace(/chăm\s*sóc|báo\s*cáo|quảng\s*cáo|cảnh\s*cáo|mèo\s*nổ|mèo\s*thần\s*tài|câu\s*cá|khô\s*gà|thịt\s*gà|chân\s*gà|ức\s*gà|gà\s*rán|thịt\s*vịt|trứng\s*vịt|thịt\s*heo|khô\s*heo|da\s*heo|tổ\s*yến|yến\s*sào|yến\s*chưng|dầu\s*cá/g, " ");
}

function extractAnimalSpecies(fullText) {
  const cleanedBase = cleanAnimalMatchText(fullText);
  const matched = [];

  for (const [key, prof] of Object.entries(ANIMAL_SPECIES_PROFILES)) {
    // Tránh "cú mèo" bị nhận nhầm thành loài mèo khi người dùng nhắc đích danh "cú mèo"
    const textForCheck =
      key === "cat" ? cleanedBase.replace(/cú\s*mèo/g, " ") : cleanedBase;
    const hit =
      prof.triggers.some((t) => textForCheck.includes(t)) ||
      (prof.wordTriggers || []).some((w) => hasWholeWord(textForCheck, w));
    if (hit) matched.push(key);
  }
  return matched;
}

function evaluateAnimalSpeciesMatch(nameLower, requestedSpecies) {
  if (!requestedSpecies || requestedSpecies.length === 0) {
    return { matched: false, excluded: false, softPenalty: 0, matchedLabel: "" };
  }
  const cleanedName = cleanAnimalMatchText(nameLower);
  const reqSet = new Set(requestedSpecies);

  // Kiểm tra loại trừ TRƯỚC cho các sản phẩm dành cho loài thú KHÁC (vd: "bàn cào móng hình con gà cho mèo" khi hỏi "thích gà" hoặc "nhà sứ gấu trúc cho hamster" khi hỏi "thích gấu trúc"!)
  for (let i = 0; i < requestedSpecies.length; i++) {
    const key = requestedSpecies[i];
    const prof = ANIMAL_SPECIES_PROFILES[key];
    if (!prof || !Array.isArray(prof.excludeTerms)) continue;
    for (let j = 0; j < prof.excludeTerms.length; j++) {
      const ex = prof.excludeTerms[j];
      if (!nameLower.includes(ex)) continue;
      // Nếu người dùng yêu cầu ĐỒNG THỜI cả chó & mèo thì không loại trừ nhau
      if (reqSet.has("cat") && (ex.includes("mèo") || ex.includes("cào móng"))) continue;
      if (reqSet.has("dog") && (ex.includes("chó") || ex.includes("cún"))) continue;
      if (reqSet.has("hamster") && ex.includes("hamster")) continue;
      if (reqSet.has("fish") && (ex.includes("bể cá") || ex.includes("hồ cá"))) continue;
      // Riêng cat/dog cho phép cụm hỗn hợp "chó mèo" (sẽ bị phạt điểm mềm bên dưới), chỉ loại trừ cứng khi đích danh "cho chó" / "cho mèo" đơn loài
      if ((key === "cat" || key === "dog") && (ex === "cho chó" || ex === "cho mèo") && nameLower.includes("chó mèo")) {
        continue;
      }
      return { matched: false, excluded: true, softPenalty: 0, matchedLabel: "" };
    }
  }

  let matched = false;
  let matchedLabel = "";
  let softPenalty = 0;

  for (let i = 0; i < requestedSpecies.length; i++) {
    const key = requestedSpecies[i];
    const prof = ANIMAL_SPECIES_PROFILES[key];
    if (!prof) continue;
    const checkName = key === "cat" ? cleanedName.replace(/cú\s*mèo/g, " ") : cleanedName;
    const hit =
      prof.matchTerms.some((t) => checkName.includes(t)) ||
      (prof.matchWholeWords || []).some((w) => hasWholeWord(checkName, w));
    if (hit) {
      matched = true;
      if (!matchedLabel) matchedLabel = prof.label;
      if (
        Array.isArray(prof.softPenaltyTerms) &&
        prof.softPenaltyTerms.some((st) => nameLower.includes(st))
      ) {
        softPenalty = Math.max(softPenalty, 45);
      }
    }
  }

  return { matched, excluded: false, softPenalty, matchedLabel };
}

const INSTRUMENT_SUB_PROFILES = {
  guitar: ["guitar", "ghi ta", "capo", "bao đàn", "giá đỡ đàn"],
  ukulele: ["ukulele"],
  kalimba: ["kalimba"],
  piano: ["piano", "organ", "melodion"],
  harmonica: ["harmonica"],
  violin: ["violin"],
  drum: ["cajon", "trống điện", "trống gõ", "trống jazz"],
  flute: ["sáo trúc", "sáo recorder", "sáo tiêu"],
};

function cleanInstrumentMatchText(text) {
  return String(text || "")
    .replace(/đàn\s*ông|đàn\s*bà|đàn\s*anh|đàn\s*em|đàn\s*chị|trống\s*rỗng|túi\s*trống|trống\s*đồng|sáo\s*rỗng/g, " ");
}

function extractRequestedInstruments(fullText) {
  const cleaned = cleanInstrumentMatchText(fullText);
  const res = [];
  if (cleaned.includes("guitar") || cleaned.includes("ghi ta")) res.push("guitar");
  if (cleaned.includes("ukulele")) res.push("ukulele");
  if (cleaned.includes("kalimba")) res.push("kalimba");
  if (cleaned.includes("piano") || cleaned.includes("organ") || cleaned.includes("melodion")) res.push("piano");
  if (cleaned.includes("harmonica")) res.push("harmonica");
  if (cleaned.includes("violin")) res.push("violin");
  if (cleaned.includes("cajon") || cleaned.includes("đánh trống") || cleaned.includes("chơi trống")) res.push("drum");
  if (cleaned.includes("thổi sáo") || cleaned.includes("sáo trúc") || hasWholeWord(cleaned, "sáo")) res.push("flute");
  return res;
}

const ACTUAL_INSTRUMENT_RE =
  /(đàn\s|guitar|ghi ta|ukulele|kalimba|piano|organ|violin|harmonica|melodion|xylophone|cajon|trống điện|trống gõ|sáo trúc|sáo recorder|capo|máy lên dây|tuner|giá đỡ đàn|bao đàn|metronome|máy đếm nhịp|nhạc cụ)/;

const NON_INSTRUMENT_AUDIO_RE =
  /(tai nghe|headset|earphone|máy nghe nhạc|mp3|dây cáp|cáp âm thanh|jack |soundcard|bộ chuyển đổi|loa bluetooth|loa mini|loa kéo)/;

function evaluateInstrumentMatch(nameLower, requestedInstruments, isInstrumentQuery, alsoMusic) {
  if (!isInstrumentQuery) {
    return { matched: false, exactSub: false, excluded: false };
  }
  const isActual = ACTUAL_INSTRUMENT_RE.test(nameLower) && !NON_INSTRUMENT_AUDIO_RE.test(nameLower);
  if (!alsoMusic && NON_INSTRUMENT_AUDIO_RE.test(nameLower)) {
    return { matched: false, exactSub: false, excluded: true };
  }
  if (!isActual) {
    return { matched: false, exactSub: false, excluded: false };
  }
  let exactSub = false;
  if (requestedInstruments && requestedInstruments.length > 0) {
    for (const sub of requestedInstruments) {
      const terms = INSTRUMENT_SUB_PROFILES[sub] || [];
      if (terms.some((t) => nameLower.includes(t))) {
        exactSub = true;
        break;
      }
    }
  }
  return { matched: true, exactSub, excluded: false };
}

function extractUserInterests(fullText, recipientCode, effectiveGender) {
  const isChild = ["child_girl", "child_boy", "kids"].includes(recipientCode);
  const requestedSpecies = extractAnimalSpecies(fullText);
  const requestedInstruments = extractRequestedInstruments(fullText);
  const matchedKeys = [];
  const interestCategories = new Set();
  const interestCategoriesOriginal = [];
  const interestUnblockWords = new Set();
  const interestItems = [];
  const interestLabels = [];

  for (const [key, prof] of Object.entries(INTEREST_PROFILES)) {
    // An toàn độ tuổi: trẻ em nhỏ tuổi không mở khóa mỹ phẩm người lớn/cà phê dù có từ tương tự
    if (isChild && (key === "beauty" || key === "coffee_tea")) continue;

    let textForMatch = fullText;
    if (key === "gaming") {
      textForMatch = fullText.replace(/board\s*game/g, " ");
    } else if (key === "pets") {
      textForMatch = cleanAnimalMatchText(fullText);
    } else if (key === "instruments") {
      textForMatch = cleanInstrumentMatchText(fullText);
    }

    const hit =
      (key === "pets" && requestedSpecies.length > 0) ||
      (key === "instruments" && requestedInstruments.length > 0) ||
      prof.triggers.some((t) => textForMatch.includes(t)) ||
      (prof.wordTriggers || []).some((w) => hasWholeWord(textForMatch, w));

    if (!hit) continue;

    matchedKeys.push(key);
    if (key === "pets" && requestedSpecies.length > 0) {
      for (const sp of requestedSpecies) {
        if (ANIMAL_SPECIES_PROFILES[sp]?.label) {
          interestLabels.push(ANIMAL_SPECIES_PROFILES[sp].label);
        }
      }
    } else {
      interestLabels.push(prof.label);
    }

    let cats = [...prof.categories];
    let itemsToAdd = [...prof.items];
    const isMale =
      effectiveGender === "Nam" ||
      ["child_boy", "teen_boy", "younger_brother", "older_brother", "male_peer", "male_partner", "father", "senior_male"].includes(
        recipientCode
      );
    if (key === "books") {
      cats = isChild ? ["Sách & Truyện Thiếu Nhi"] : ["Sách & Tri Thức"];
    } else if (key === "fashion") {
      if (isChild) cats = ["Đồ Dùng & Phụ Kiện Bé"];
      else if (effectiveGender === "Nam") cats = ["Thời Trang Nam", "Phụ Kiện Nam", "Đồng Hồ & Phụ Kiện Nam"];
      else cats = ["Thời Trang Nữ", "Trang Sức & Phụ Kiện Nữ", "Thời Trang & Phụ Kiện"];
    } else if (key === "gaming" && isChild) {
      cats = ["Đồ Chơi & Mô Hình", "Gaming & Công Nghệ"];
    } else if (key === "art_diy" && isChild) {
      cats = ["Học Tập & Mỹ Thuật", "Đồ Chơi & Mô Hình", "Nghệ Thuật & DIY", "Thủ Công & Handmade"];
    } else if (key === "handmade" && isMale) {
      cats = ["Nghệ Thuật & DIY", "Thủ Công & Handmade", "Đồ Chơi & Mô Hình"];
      itemsToAdd = [
        "mô hình gỗ tự lắp ráp diy",
        "mô hình tự lắp ráp diy",
        "book nook mô hình lắp ráp",
        "origami gấp giấy nghệ thuật",
        "đất sét nặn 3d tự khô",
        "mô hình lắp ráp lego",
        "đồ da thủ công handmade",
        "con dấu sáp cổ điển",
      ];
    } else if (key === "science_astro" && isChild) {
      cats = ["Khoa Học & Khám Phá", "Đồ Chơi & Mô Hình", "Sách & Truyện Thiếu Nhi"];
    } else if (key === "pets" && requestedSpecies.length > 0) {
      itemsToAdd = requestedSpecies.flatMap((sp) => ANIMAL_SPECIES_PROFILES[sp]?.items || []);
      if (requestedSpecies.includes("dino")) {
        cats = ["Gấu Bông & Quà Cute", "Đồ Chơi & Mô Hình", "Thú Cưng & Pet Lovers"];
      }
    }

    for (const c of cats) {
      interestCategories.add(normalizeKeyword(c));
      interestCategoriesOriginal.push(c);
    }
    for (const w of prof.unblockWords) {
      interestUnblockWords.add(normalizeKeyword(w));
    }
    for (const it of itemsToAdd) {
      interestItems.push(it);
    }
  }

  return {
    matchedKeys,
    requestedSpecies,
    requestedInstruments,
    interestCategories: Array.from(interestCategories),
    interestCategoriesOriginal: Array.from(new Set(interestCategoriesOriginal)),
    interestUnblockWords: Array.from(interestUnblockWords),
    interestItems: Array.from(new Set(interestItems)),
    interestLabels: Array.from(new Set(interestLabels)),
  };
}

// =====================================================
// 4.5. CULTURAL, ETHNIC & REGIONAL ORIGIN PROFILES (DÂN TỘC, QUỐC TỊCH, NƠI Ở)
// =====================================================

const CULTURAL_ORIGIN_PROFILES = {
  japanese: {
    label: "Người Nhật Bản",
    reasonNote: "tinh tế, gọn gàng, đậm nét thủ công & trà/gốm Việt Nam, rất hợp văn hóa tặng quà Nhật Bản",
    triggers: [
      "người nhật", "nhật bản", "bạn nhật", "sếp nhật", "đối tác nhật",
      "ở nhật", "khách nhật", "japanese",
    ],
    categories: [
      "Trà & Sức Khỏe",
      "Gia Dụng & Trà Đạo",
      "Nghệ Thuật & DIY",
      "Thiền & Chăm Sóc Bản Thân",
      "Nến Thơm & Thư Giãn",
      "Thời Trang & Quà Mẹ",
      "Thủ Công & Handmade",
    ],
    items: [
      "trà ô long trà sen thượng hạng việt nam",
      "bộ ấm chén gốm sứ bát tràng",
      "khăn lụa tơ tằm việt nam",
      "trầm hương thiên nhiên hộp quà",
      "mô hình gỗ hội an sài gòn lưu niệm",
      "phin pha cà phê việt nam",
      "socola việt nam hộp quà",
    ],
    searchQueries: [
      "hộp quà trà sen trà ô long việt nam",
      "khăn lụa tơ tằm quà tặng người nước ngoài",
      "mô hình gỗ hội an sài gòn quà lưu niệm việt nam",
      "trầm hương gốm sứ bát tràng hộp quà",
    ],
    boostTerms: [
      "trà ", "ô long", "trà sen", "bát tràng", "gốm sứ", "tử sa", "khăn lụa",
      "tơ tằm", "trầm hương", "hội an", "sài gòn", "miền tây", "thủ công",
      "socola", "chocolate", "nến thơm", "cà phê", "phin", "hộp quà",
    ],
    preferPlatforms: ["traviet", "thienmochuong", "thegioitihon", "legendary", "henygarden", "firstsight"],
    forbiddenTerms: [],
  },
  korean: {
    label: "Người Hàn Quốc",
    reasonNote: "đặc sản & quà lưu niệm Việt Nam đóng hộp sang trọng (cà phê, trà, socola, hạt dinh dưỡng, trầm hương), rất được người Hàn yêu thích",
    triggers: [
      "người hàn", "hàn quốc", "bạn hàn", "sếp hàn", "đối tác hàn",
      "ở hàn", "khách hàn", "korean",
    ],
    categories: [
      "Trà & Sức Khỏe",
      "Ẩm Thực & Ăn Vặt",
      "Quà Sức Khỏe Cao Cấp",
      "Quà Valentine & Kỷ Niệm",
      "Nến Thơm & Thư Giãn",
      "Nghệ Thuật & DIY",
      "Văn Phòng & Cafe",
    ],
    items: [
      "cà phê phin việt nam đặc sản",
      "trà sen trà ô long hộp quà",
      "hộp quà hạt macca hạt điều trái cây sấy",
      "socola việt nam nghệ nhân hộp quà",
      "yến sào hộp quà sang trọng",
      "khăn lụa tơ tằm nến thơm",
      "mô hình gỗ sài gòn hội an lưu niệm",
    ],
    searchQueries: [
      "hộp quà cà phê đặc sản việt nam",
      "hộp quà hạt macca trái cây sấy đặc sản",
      "hộp quà socola tươi việt nam",
      "trà sen trà ô long hộp quà tặng",
    ],
    boostTerms: [
      "cà phê", "coffee", "phin", "trà ", "ô long", "hạt ", "macca", "trái cây sấy",
      "socola", "chocolate", "yến sào", "khăn lụa", "nến thơm", "trầm hương",
      "hội an", "sài gòn", "bát tràng", "đặc sản",
    ],
    preferPlatforms: ["traviet", "legendary", "thienmochuong", "thegioitihon", "henygarden", "firstsight"],
    forbiddenTerms: [],
  },
  chinese_taiwan: {
    label: "Người Trung Quốc / Đài Loan",
    reasonNote: "quà trà đạo, gốm sứ, trầm hương, sức khỏe cao cấp và tránh đồng hồ (kiêng kỵ văn hóa Hoa)",
    triggers: [
      "người trung quốc", "người trung", "trung quốc", "đài loan", "người hoa",
      "sếp trung", "đối tác trung", "singapore", "chinese",
    ],
    categories: [
      "Trà & Sức Khỏe",
      "Gia Dụng & Trà Đạo",
      "Thiền & Chăm Sóc Bản Thân",
      "Quà Sức Khỏe Cao Cấp",
      "Quà Khai Trương & Phong Thủy",
      "Quà Tết & Sức Khỏe",
    ],
    items: [
      "trà ô long trà shan tuyết thượng hạng",
      "bộ ấm chén trà tử sa gốm bát tràng",
      "vòng trầm hương thác khói trầm hương",
      "yến sào hồng sâm hộp quà",
      "hộp quà hạt dinh dưỡng đặc sản",
    ],
    searchQueries: [
      "trà ô long thượng hạng hộp quà",
      "bộ ấm chén trà tử sa bát tràng",
      "trầm hương thiên nhiên hộp quà",
      "hộp quà yến sào sức khỏe",
    ],
    boostTerms: [
      "trà ", "ô long", "ấm chén", "tử sa", "bát tràng", "trầm hương",
      "yến sào", "hạt dinh dưỡng", "macca", "cà phê", "khăn lụa", "socola",
    ],
    preferPlatforms: ["traviet", "thienmochuong", "firstsight", "legendary"],
    // Kiêng kỵ tặng đồng hồ ("tống chung") trong văn hóa Trung Hoa
    forbiddenTerms: ["đồng hồ"],
  },
  foreign_general: {
    label: "Người nước ngoài / Khách quốc tế",
    reasonNote: "đậm bản sắc thủ công & đặc sản Việt Nam (trà, cà phê, gốm Bát Tràng, trầm hương, mô hình Hội An/Sài Gòn, lụa tơ tằm)",
    triggers: [
      "người nước ngoài", "khách nước ngoài", "bạn nước ngoài", "sếp nước ngoài",
      "đối tác nước ngoài", "người ngoại quốc", "người phương tây", "người tây",
      "người mỹ", "người anh", "người pháp", "người đức", "người úc", "người châu âu",
      "ở mỹ", "ở châu âu", "ở úc", "foreigner", "expat",
    ],
    categories: [
      "Nghệ Thuật & DIY",
      "Trà & Sức Khỏe",
      "Gia Dụng & Trà Đạo",
      "Thiền & Chăm Sóc Bản Thân",
      "Quà Valentine & Kỷ Niệm",
      "Thời Trang & Quà Mẹ",
      "Thủ Công & Handmade",
      "Văn Phòng & Cafe",
    ],
    items: [
      "mô hình gỗ sài gòn hội an miền tây việt nam",
      "trà việt thượng hạng hộp quà",
      "bộ ấm chén bát đĩa gốm sứ bát tràng",
      "vòng trầm hương thác khói việt nam",
      "khăn lụa tơ tằm thủ công",
      "socola việt nam nghệ nhân",
      "phin pha cà phê việt nam",
    ],
    searchQueries: [
      "mô hình gỗ hội an sài gòn lưu niệm việt nam",
      "hộp quà trà việt nam đặc sản",
      "gốm sứ bát tràng quà lưu niệm việt nam",
      "khăn lụa tơ tằm quà tặng người nước ngoài",
    ],
    boostTerms: [
      "hội an", "sài gòn", "miền tây", "việt nam", "bát tràng", "trà ", "ô long",
      "trầm hương", "khăn lụa", "tơ tằm", "socola", "chocolate", "cà phê", "phin",
      "gốm sứ", "thủ công", "handmade", "đặc sản", "nón lá", "thổ cẩm",
    ],
    preferPlatforms: ["thegioitihon", "traviet", "thienmochuong", "legendary", "craftandmore", "firstsight"],
    forbiddenTerms: [],
  },
  ethnic_highland: {
    label: "Bạn người Tày / Dân tộc vùng cao",
    reasonNote: "ấm áp, thiết thực và hợp nét văn hóa vùng cao (trang sức bạc bình an tránh gió, khăn choàng giữ ấm, bình giữ nhiệt, trà ngon)",
    triggers: [
      "người tày", "dân tộc tày", "bạn người tày", "người nùng", "dân tộc nùng",
      "người thái", "dân tộc thái", "người mông", "h'mông", "dân tộc mông",
      "người dao", "người mường", "người ê đê", "người khmer", "người chăm",
      "dân tộc thiểu số", "miền núi", "vùng cao", "tây bắc", "đông bắc", "tây nguyên",
      "cao bằng", "lạng sơn", "hà giang", "lào cai", "sapa", "sơn la", "điện biên",
      "yên bái", "bắc kạn", "tuyên quang", "thái nguyên",
    ],
    categories: [
      "Trang Sức & Phụ Kiện Nữ",
      "Thời Trang & Quà Mẹ",
      "Văn Phòng & Đời Sống",
      "Trà & Sức Khỏe",
      "Thủ Công & Handmade",
      "Chăm Sóc Sức Khỏe",
      "Phụ Kiện Nam",
    ],
    items: [
      "trang sức bạc vòng bạc dây chuyền bạc bình an",
      "khăn choàng cổ ấm áp khăn lụa khăn len",
      "bình giữ nhiệt inox 304",
      "trà thảo mộc trà ngon ấm người",
      "túi chườm ấm giữ nhiệt",
      "đồ da đồ thủ công thổ cẩm thiết thực",
    ],
    searchQueries: [
      "vòng tay bạc dây chuyền bạc s925",
      "khăn choàng cổ len lụa ấm áp",
      "bình giữ nhiệt inox 304 cao cấp",
      "túi thổ cẩm thủ công quà tặng",
    ],
    boostTerms: [
      "bạc", "silver", "s925", "khăn choàng", "khăn len", "khăn lụa", "bình giữ nhiệt",
      "ly giữ nhiệt", "túi chườm", "túi sưởi", "trà ", "thảo mộc", "thổ cẩm",
      "thủ công", "handmade", "ấm áp", "cốc hâm nóng",
    ],
    preferPlatforms: ["helios", "elmich", "traviet", "craftandmore"],
    forbiddenTerms: [],
  },
  north_cold: {
    label: "Miền Bắc / Khí hậu se lạnh",
    reasonNote: "ấm áp và tinh tế, rất hợp thời tiết se lạnh miền Bắc (khăn choàng, bình giữ nhiệt, cốc hâm nóng, trà ngon, nến thơm)",
    triggers: [
      "miền bắc", "hà nội", "hải phòng", "quảng ninh", "ngoài bắc",
      "ở bắc", "mùa đông", "trời lạnh",
    ],
    categories: [
      "Thời Trang & Quà Mẹ",
      "Văn Phòng & Đời Sống",
      "Văn Phòng & Cafe",
      "Nến Thơm & Thư Giãn",
      "Chăm Sóc Sức Khỏe",
      "Trà & Sức Khỏe",
    ],
    items: [
      "khăn len khăn choàng cổ ấm áp",
      "bình giữ nhiệt inox 304",
      "cốc sứ hâm nóng 55 độ",
      "nến thơm tinh dầu ấm phòng",
      "túi chườm ấm tay bụng",
      "trà hoa thảo mộc ấm người",
    ],
    searchQueries: [
      "khăn len khăn choàng cổ mùa đông",
      "cốc hâm nóng 55 độ giữ nhiệt",
      "bình giữ nhiệt inox 304",
      "nến thơm tinh dầu ấm áp",
    ],
    boostTerms: [
      "khăn len", "khăn choàng", "bình giữ nhiệt", "hâm nóng", "túi chườm",
      "túi sưởi", "nến thơm", "trà ", "ấm chén", "gối ôm",
    ],
    preferPlatforms: ["elmich", "henygarden", "traviet", "firstsight"],
    forbiddenTerms: [],
  },
  central_vietnam: {
    label: "Miền Trung (Đà Nẵng / Huế / Hội An)",
    reasonNote: "nhẹ nhàng, tinh tế và gần gũi với phong cách sống miền Trung (trà, trầm hương, nến thơm, mô hình Hội An, bình giữ nhiệt)",
    triggers: [
      "miền trung", "đà nẵng", "ở huế", "người huế", "hội an", "quảng nam",
      "nha trang", "quy nhơn", "nghệ an", "thanh hóa",
    ],
    categories: [
      "Trà & Sức Khỏe",
      "Thiền & Chăm Sóc Bản Thân",
      "Nến Thơm & Thư Giãn",
      "Văn Phòng & Đời Sống",
      "Nghệ Thuật & DIY",
    ],
    items: [
      "trà sen trà thảo mộc",
      "trầm hương nến thơm thư giãn",
      "mô hình gỗ hội an lưu niệm",
      "bình giữ nhiệt tiện dụng",
    ],
    searchQueries: [
      "mô hình gỗ hội an diy",
      "trà thảo mộc nến thơm thư giãn",
      "bình giữ nhiệt inox 304",
    ],
    boostTerms: [
      "hội an", "trầm hương", "trà ", "nến thơm", "bình giữ nhiệt", "gốm sứ", "bát tràng",
    ],
    preferPlatforms: ["thegioitihon", "thienmochuong", "traviet", "henygarden", "elmich"],
    forbiddenTerms: [],
  },
  south_vietnam: {
    label: "Miền Nam / Sài Gòn (Khí hậu nắng ấm)",
    reasonNote: "trẻ trung, thoáng mát & thiết thực cho khí hậu nắng ấm miền Nam (tránh đồ len dày mùa đông)",
    triggers: [
      "miền nam", "sài gòn", "tphcm", "tp hcm", "hồ chí minh", "miền tây",
      "cần thơ", "vũng tàu", "bình dương", "đồng nai",
    ],
    categories: [
      "Văn Phòng & Đời Sống",
      "Văn Phòng & Cafe",
      "Nến Thơm & Thư Giãn",
      "Nghệ Thuật & DIY",
      "Ẩm Thực & Ăn Vặt",
    ],
    items: [
      "bình giữ nhiệt lạnh inox 304",
      "cà phê đặc sản trà trái cây",
      "mô hình gỗ sài gòn miền tây",
      "nến thơm tinh dầu thơm phòng",
    ],
    searchQueries: [
      "bình giữ nhiệt lạnh inox 304",
      "mô hình gỗ sài gòn miền tây diy",
      "nến thơm tinh dầu thư giãn",
    ],
    boostTerms: [
      "sài gòn", "miền tây", "bình giữ nhiệt", "ly giữ nhiệt", "cà phê",
      "nến thơm", "socola", "mỹ phẩm", "nước hoa",
    ],
    preferPlatforms: ["thegioitihon", "elmich", "henygarden", "legendary", "ofelia"],
    forbiddenTerms: ["khăn len", "túi sưởi", "mùa đông"],
  },
};

function extractCulturalOrigin(fullText) {
  if (!fullText) return null;
  // Kiểm tra theo thứ tự cụ thể -> tổng quát (nhật/hàn/trung/dân tộc trước người nước ngoài chung)
  const order = [
    "japanese",
    "korean",
    "chinese_taiwan",
    "ethnic_highland",
    "foreign_general",
    "north_cold",
    "central_vietnam",
    "south_vietnam",
  ];
  for (const key of order) {
    const prof = CULTURAL_ORIGIN_PROFILES[key];
    if (prof.triggers.some((t) => fullText.includes(t))) {
      return { key, ...prof };
    }
  }
  return null;
}

function evaluateCulturalMatch(row, nameLower, culturalOrigin) {
  if (!culturalOrigin) return { matched: false, bonus: 0 };
  const platLower = normalizeKeyword(row.platform || "");
  const termHit = (culturalOrigin.boostTerms || []).some((t) => nameLower.includes(t));
  const platHit = (culturalOrigin.preferPlatforms || []).includes(platLower);
  if (!termHit && !platHit) return { matched: false, bonus: 0 };
  return {
    matched: true,
    bonus: (termHit ? 85 : 0) + (platHit ? 30 : 0),
  };
}

// =====================================================
// 5. DETECT GIFT GOALS (PHÂN TÍCH SÂU ĐỐI TƯỢNG + TUỔI + GIỚI TÍNH + DỊP + KINH PHÍ + SỞ THÍCH + VĂN HÓA)
// =====================================================

function detectGiftGoals({
  description = "",
  relationship = "",
  gender = "",
  age = "",
  occasion = "",
  budget = "",
  interests = [],
  refineMode = "",
}) {
  // Hỗ trợ toàn diện cả tiếng Việt CÓ DẤU lẫn KHÔNG DẤU (tự động phục hồi dấu an toàn theo cụm ngữ cảnh)
  const descNorm = restoreVietnameseDiacriticsForNLU(description);
  const relNorm = restoreVietnameseDiacriticsForNLU(relationship);
  const genNorm = restoreVietnameseDiacriticsForNLU(gender);
  const ageNorm = restoreVietnameseDiacriticsForNLU(age);
  const occNorm = restoreVietnameseDiacriticsForNLU(occasion);
  const budNorm = restoreVietnameseDiacriticsForNLU(budget);
  const intNorm = restoreVietnameseDiacriticsForNLU(getInterestText(interests));

  const fullText = [descNorm, relNorm, genNorm, ageNorm, occNorm, budNorm, intNorm]
    .filter(Boolean)
    .join(" ");

  const culturalOrigin = extractCulturalOrigin(fullText);

  // 1. Nhận diện Dịp tặng quà (Occasion)
  let occasionCode = "";
  let occasionLabel = occasion || "";
  let occasionKeywords = [];
  let impliedGenderFromOccasion = "";

  if (
    fullText.includes("20/10") ||
    fullText.includes("20-10") ||
    fullText.includes("20 tháng 10") ||
    fullText.includes("phụ nữ việt nam")
  ) {
    occasionCode = "20/10";
    occasionLabel = "Ngày Phụ nữ Việt Nam 20/10";
    occasionKeywords = ["20/10", "8/3", "phụ nữ", "hộp quà", "set quà"];
    impliedGenderFromOccasion = "Nữ";
  } else if (
    fullText.includes("8/3") ||
    fullText.includes("8-3") ||
    fullText.includes("8 tháng 3") ||
    fullText.includes("quốc tế phụ nữ")
  ) {
    occasionCode = "8/3";
    occasionLabel = "Ngày Quốc tế Phụ nữ 8/3";
    occasionKeywords = ["8/3", "20/10", "phụ nữ", "hộp quà", "set quà"];
    impliedGenderFromOccasion = "Nữ";
  } else if (
    fullText.includes("ngày của mẹ") ||
    fullText.includes("mother's day") ||
    fullText.includes("mothers day")
  ) {
    occasionCode = "mothers_day";
    occasionLabel = "Ngày của Mẹ";
    occasionKeywords = ["ngày của mẹ", "mẹ", "sức khỏe", "yến sào", "khăn lụa", "massage"];
    impliedGenderFromOccasion = "Nữ";
  } else if (
    fullText.includes("ngày của cha") ||
    fullText.includes("ngày của bố") ||
    fullText.includes("father's day") ||
    fullText.includes("fathers day")
  ) {
    occasionCode = "fathers_day";
    occasionLabel = "Ngày của Cha";
    occasionKeywords = ["ngày của cha", "bố", "cha", "sức khỏe", "máy cạo râu", "ấm trà"];
    impliedGenderFromOccasion = "Nam";
  } else if (
    fullText.includes("valentine trắng") ||
    fullText.includes("white valentine") ||
    fullText.includes("14/3") ||
    fullText.includes("14-3")
  ) {
    occasionCode = "white_valentine";
    occasionLabel = "Valentine Trắng 14/3";
    occasionKeywords = ["valentine", "14/3", "socola", "người yêu"];
  } else if (
    fullText.includes("valentine") ||
    fullText.includes("14/2") ||
    fullText.includes("14-2") ||
    fullText.includes("lễ tình nhân")
  ) {
    occasionCode = "valentine";
    occasionLabel = "Lễ Tình Nhân Valentine";
    occasionKeywords = ["valentine", "14/2", "tình nhân", "socola", "hoa sáp", "người yêu"];
  } else if (
    fullText.includes("thiếu nhi") ||
    fullText.includes("1/6") ||
    fullText.includes("1-6") ||
    fullText.includes("trung thu")
  ) {
    occasionCode = "childrens_day";
    occasionLabel = "Quốc tế Thiếu nhi 1/6 & Trung Thu";
    occasionKeywords = ["thiếu nhi", "1/6", "trung thu", "đèn lồng", "lego", "đồ chơi", "gấu bông"];
  } else if (
    fullText.includes("khai trương") ||
    fullText.includes("mở quán") ||
    fullText.includes("mở cửa hàng")
  ) {
    occasionCode = "opening";
    occasionLabel = "Mừng Khai Trương";
    occasionKeywords = ["khai trương", "mèo thần tài", "thuận buồm xuôi gió", "phong thủy"];
  } else if (
    fullText.includes("chia tay") ||
    fullText.includes("hòa giải") ||
    fullText.includes("xin lỗi") ||
    fullText.includes("làm lành") ||
    fullText.includes("chữa lành")
  ) {
    occasionCode = "apology_ex";
    occasionLabel = "Hòa giải / Chữa lành";
    occasionKeywords = ["chữa lành", "bình an", "sách", "nến thơm", "trà thảo mộc"];
  } else if (
    fullText.includes("20/11") ||
    fullText.includes("20-11") ||
    fullText.includes("nhà giáo") ||
    fullText.includes("thầy cô")
  ) {
    occasionCode = "20/11";
    occasionLabel = "Ngày Nhà Giáo Việt Nam 20/11";
    occasionKeywords = ["20/11", "thầy cô", "cô giáo", "thầy giáo", "tri ân"];
  } else if (
    fullText.includes("tốt nghiệp") ||
    fullText.includes("graduation") ||
    fullText.includes("ra trường") ||
    fullText.includes("cử nhân")
  ) {
    occasionCode = "graduation";
    occasionLabel = "Lễ tốt nghiệp";
    occasionKeywords = ["tốt nghiệp", "cử nhân", "hướng dương", "ra trường"];
  } else if (fullText.includes("tân gia") || fullText.includes("nhà mới")) {
    occasionCode = "housewarming";
    occasionLabel = "Mừng tân gia";
    occasionKeywords = ["tân gia", "gốm sứ", "ấm chén", "bát đĩa", "tinh dầu"];
  } else if (
    fullText.includes("phục sinh") ||
    fullText.includes("easter")
  ) {
    occasionCode = "easter";
    occasionLabel = "Lễ Phục Sinh (Easter)";
    occasionKeywords = ["phục sinh", "easter", "trứng", "thỏ", "socola", "tô màu"];
  } else if (
    fullText.includes("boy day") ||
    fullText.includes("boy's day") ||
    fullText.includes("boys day") ||
    fullText.includes("ngày của con trai") ||
    fullText.includes("ngày con trai") ||
    fullText.includes("quốc tế nam giới") ||
    fullText.includes("19/11") ||
    fullText.includes("19-11") ||
    fullText.includes("6/4") ||
    fullText.includes("6-4")
  ) {
    occasionCode = "boys_day";
    occasionLabel = "Ngày Quốc tế Nam giới / Boy's Day";
    occasionKeywords = ["nam", "đồng hồ nam", "ví da", "gaming", "mô hình", "thể thao"];
    impliedGenderFromOccasion = "Nam";
  } else if (
    fullText.includes("giáng sinh") ||
    fullText.includes("noel") ||
    fullText.includes("christmas")
  ) {
    occasionCode = "christmas";
    occasionLabel = "Lễ Giáng sinh (Noel)";
    occasionKeywords = ["giáng sinh", "noel", "cây thông", "quả cầu tuyết", "tuần lộc", "khăn len"];
  } else if (
    fullText.includes("kỷ niệm") ||
    fullText.includes("anniversary") ||
    fullText.includes("ngày cưới")
  ) {
    occasionCode = "anniversary";
    occasionLabel = "Dịp kỷ niệm";
    occasionKeywords = ["kỷ niệm", "tình nhân", "người yêu", "lãng mạn"];
  } else if (fullText.includes("thăng chức")) {
    occasionCode = "promotion";
    occasionLabel = "Mừng thăng chức";
    occasionKeywords = ["bút ký", "sếp", "công sở", "cao cấp"];
  } else if (
    hasWholeWord(fullText, "tết") ||
    fullText.includes("năm mới") ||
    hasWholeWord(fullText, "xuân")
  ) {
    occasionCode = "tet";
    occasionLabel = "Lễ Tết / Năm mới";
    occasionKeywords = ["quà tết", "yến sào", "hồng sâm", "trà", "hạt dinh dưỡng"];
  } else if (fullText.includes("sinh nhật") || fullText.includes("birthday")) {
    occasionCode = "birthday";
    occasionLabel = "Sinh nhật";
    occasionKeywords = ["sinh nhật", "quà tặng"];
  } else if (
    fullText.includes("halloween") ||
    fullText.includes("hóa trang") ||
    fullText.includes("bí ngô")
  ) {
    occasionCode = "halloween";
    occasionLabel = "Lễ hội Halloween";
    occasionKeywords = ["halloween", "hóa trang", "bí ngô", "mặt nạ", "kẹo", "áo choàng"];
  }

  // 2. Nhận diện Độ tuổi & Giới tính (dùng bản đã phục hồi dấu tiếng Việt!)
  const ageGender = detectAgeAndGender({
    description: descNorm,
    relationship: relNorm,
    gender: genNorm,
    age: ageNorm,
  });
  const { ageYears, ageGroup, ageLabel } = ageGender;
  let effectiveGender = ageGender.effectiveGender || impliedGenderFromOccasion || "";

  // 3. Nhận diện Đối tượng nhận (Recipient) KẾT HỢP ĐỘ TUỔI + GIỚI TÍNH + QUAN HỆ
  let recipientCode = "";
  let recipientLabel = relationship || "";
  let recipientKeywords = [];

  const isDaughterOrGirlPhrase =
    fullText.includes("bé gái") ||
    fullText.includes("con gái") ||
    relNorm === "con gái" ||
    (relNorm.includes("con cái") && effectiveGender === "Nữ");

  const isSonOrBoyPhrase =
    fullText.includes("bé trai") ||
    fullText.includes("con trai") ||
    relNorm === "con trai" ||
    (relNorm.includes("con cái") && effectiveGender === "Nam");

  // 3.1. Người yêu cũ (Ex)
  if (
    fullText.includes("người yêu cũ") ||
    fullText.includes("nyc") ||
    fullText.includes("tình cũ") ||
    fullText.includes("bồ cũ") ||
    fullText.includes("ex-lover") ||
    hasWholeWord(fullText, "ex") ||
    relNorm.includes("người yêu cũ") ||
    relNorm.includes("ex")
  ) {
    recipientCode = "ex_partner";
    recipientLabel = "Người yêu cũ (Ex)";
    recipientKeywords = ["chữa lành", "bình an", "sách", "nến thơm", "trà thảo mộc"];
  }
  // 3.2. TRẺ EM / CON NHỎ (ƯU TIÊN CAO - PHÂN TÁCH RÕ BÉ GÁI vs BÉ TRAI vs TRẺ EM CHUNG)
  else if (
    ageGroup === "child" ||
    fullText.includes("bé gái") ||
    fullText.includes("bé trai") ||
    fullText.includes("cho bé") ||
    fullText.includes("tặng bé") ||
    fullText.includes("trẻ em") ||
    fullText.includes("trẻ nhỏ") ||
    fullText.includes("con nhỏ") ||
    fullText.includes("con nít") ||
    fullText.includes("mầm non") ||
    fullText.includes("tiểu học") ||
    relNorm.includes("trẻ em") ||
    relNorm.includes("con cái") ||
    relNorm === "con gái" ||
    relNorm === "con trai" ||
    fullText.includes("cháu gái") ||
    fullText.includes("cháu trai") ||
    hasWholeWord(fullText, "cháu")
  ) {
    if (
      ageGroup === "teen" &&
      !fullText.includes("bé gái") &&
      !fullText.includes("bé trai") &&
      !fullText.includes("nhỏ tuổi")
    ) {
      if (effectiveGender === "Nữ" || isDaughterOrGirlPhrase) {
        recipientCode = "teen_girl";
        recipientLabel = "Con gái / Em gái tuổi teen";
        effectiveGender = "Nữ";
        recipientKeywords = ["học sinh", "cute", "gấu bông", "balo", "hộp bút", "máy ảnh"];
      } else if (effectiveGender === "Nam" || isSonOrBoyPhrase) {
        recipientCode = "teen_boy";
        recipientLabel = "Con trai / Em trai tuổi teen";
        effectiveGender = "Nam";
        recipientKeywords = ["học sinh", "gaming", "lego", "balo", "tai nghe", "thể thao"];
      } else {
        recipientCode = "kids";
        recipientLabel = "Học sinh / Thiếu niên";
        recipientKeywords = ["học sinh", "lego", "sách", "balo", "gấu bông"];
      }
    } else if (
      effectiveGender === "Nữ" ||
      isDaughterOrGirlPhrase ||
      fullText.includes("cháu gái")
    ) {
      recipientCode = "child_girl";
      recipientLabel = ageYears
        ? `Bé gái ${ageYears} tuổi`
        : "Bé gái / Con gái nhỏ tuổi";
      effectiveGender = "Nữ";
      recipientKeywords = [
        "bé gái",
        "công chúa",
        "búp bê",
        "gấu bông",
        "tô màu",
        "kuromi",
        "trẻ em",
      ];
    } else if (
      effectiveGender === "Nam" ||
      isSonOrBoyPhrase ||
      fullText.includes("cháu trai")
    ) {
      recipientCode = "child_boy";
      recipientLabel = ageYears
        ? `Bé trai ${ageYears} tuổi`
        : "Bé trai / Con trai nhỏ tuổi";
      effectiveGender = "Nam";
      recipientKeywords = [
        "bé trai",
        "lego",
        "xe điều khiển",
        "robot",
        "khủng long",
        "xếp hình",
        "trẻ em",
      ];
    } else {
      recipientCode = "kids";
      recipientLabel = ageYears ? `Trẻ em ${ageYears} tuổi` : "Trẻ em / Thiếu nhi";
      recipientKeywords = ["trẻ em", "cho bé", "đồ chơi", "lego", "tô màu", "gấu bông"];
    }
  }
  // 3.3. NGƯỜI LỚN TUỔI / ÔNG BÀ (> 50 tuổi hoặc nhắc "lớn tuổi", "cao tuổi", "ông bà")
  else if (
    ageGroup === "senior" ||
    fullText.includes("ông bà") ||
    fullText.includes("ông nội") ||
    fullText.includes("bà nội") ||
    fullText.includes("ông ngoại") ||
    fullText.includes("bà ngoại") ||
    relNorm.includes("ông / bà")
  ) {
    if (effectiveGender === "Nữ" || hasWholeWord(fullText, "bà") || hasWholeWord(fullText, "mẹ")) {
      recipientCode = "senior_female";
      recipientLabel = ageYears ? `Phụ nữ lớn tuổi (${ageYears} tuổi)` : "Bà / Phụ nữ lớn tuổi";
      effectiveGender = "Nữ";
      recipientKeywords = ["sức khỏe", "massage", "bồn ngâm chân", "yến sào", "khăn", "trà"];
    } else if (
      effectiveGender === "Nam" ||
      hasWholeWord(fullText, "ông") ||
      hasWholeWord(fullText, "bố")
    ) {
      recipientCode = "senior_male";
      recipientLabel = ageYears ? `Nam giới lớn tuổi (${ageYears} tuổi)` : "Ông / Nam giới lớn tuổi";
      effectiveGender = "Nam";
      recipientKeywords = ["sức khỏe", "huyết áp", "massage", "ấm chén", "trà", "hồng sâm"];
    } else {
      recipientCode = "senior";
      recipientLabel = ageYears ? `Người lớn tuổi (${ageYears} tuổi)` : "Người lớn tuổi / Ông bà";
      recipientKeywords = ["sức khỏe", "massage", "huyết áp", "yến sào", "trà", "ngâm chân"];
    }
  }
  // 3.4. EM TRAI / EM GÁI / ANH TRAI / CHỊ GÁI
  else if (fullText.includes("em trai") || relNorm === "em trai") {
    recipientCode = ageGroup === "teen" ? "teen_boy" : "younger_brother";
    recipientLabel = "Em trai";
    effectiveGender = "Nam";
    recipientKeywords = ["em trai", "gaming", "bàn phím cơ", "lego", "tai nghe", "balo"];
  } else if (fullText.includes("em gái") || relNorm === "em gái") {
    recipientCode = ageGroup === "teen" ? "teen_girl" : "younger_sister";
    recipientLabel = "Em gái";
    effectiveGender = "Nữ";
    recipientKeywords = ["em gái", "gấu bông", "cute", "kẹp tóc", "hộp bút", "máy ảnh"];
  } else if (fullText.includes("anh trai") || relNorm === "anh trai") {
    recipientCode = "older_brother";
    recipientLabel = "Anh trai";
    effectiveGender = "Nam";
    recipientKeywords = ["anh trai", "ví da", "thắt lưng", "tai nghe", "áo polo", "bình giữ nhiệt"];
  } else if (fullText.includes("chị gái") || relNorm === "chị gái") {
    recipientCode = "older_sister";
    recipientLabel = "Chị gái";
    effectiveGender = "Nữ";
    recipientKeywords = ["chị gái", "dưỡng da", "nến thơm", "túi xách", "nước hoa", "vòng tay"];
  }
  // 3.5. BỐ / MẸ / GIA ĐÌNH
  else if (
    hasWholeWord(fullText, "mẹ") ||
    hasWholeWord(fullText, "má") ||
    fullText.includes("mẫu thân") ||
    (relNorm.includes("bố / mẹ") && effectiveGender === "Nữ" && !hasWholeWord(descNorm, "bố")) ||
    relNorm === "mẹ"
  ) {
    recipientCode = "mother";
    recipientLabel = "Mẹ";
    effectiveGender = "Nữ";
    recipientKeywords = ["mẹ", "trung niên", "sức khỏe", "khăn lụa", "massage", "yến sào"];
  } else if (
    hasWholeWord(fullText, "bố") ||
    hasWholeWord(fullText, "ba") ||
    hasWholeWord(fullText, "cha") ||
    (relNorm.includes("bố / mẹ") && effectiveGender === "Nam") ||
    relNorm === "bố"
  ) {
    recipientCode = "father";
    recipientLabel = "Bố";
    effectiveGender = "Nam";
    recipientKeywords = ["bố", "sức khỏe", "trà", "ấm chén", "massage", "thắt lưng"];
  } else if (
    fullText.includes("bố mẹ") ||
    relNorm.includes("bố / mẹ") ||
    fullText.includes("gia đình")
  ) {
    recipientCode = "parents";
    recipientLabel = "Bố mẹ / Gia đình";
    recipientKeywords = ["bố mẹ", "sức khỏe", "gia đình", "yến sào", "massage"];
  }
  // 3.6. BẠN GÁI / VỢ / BẠN TRAI / CHỒNG
  else if (
    fullText.includes("bạn gái") ||
    fullText.includes("girlfriend") ||
    hasWholeWord(fullText, "vợ") ||
    fullText.includes("bà xã") ||
    hasWholeWord(fullText, "nàng") ||
    fullText.includes("crush nữ") ||
    relNorm === "bạn gái" ||
    relNorm === "vợ" ||
    ((fullText.includes("người yêu") || fullText.includes("crush") || relNorm.includes("vợ / chồng")) &&
      effectiveGender !== "Nam")
  ) {
    recipientCode = "female_partner";
    recipientLabel = hasWholeWord(fullText, "vợ") || relNorm === "vợ" ? "Vợ" : "Bạn gái / Người yêu";
    effectiveGender = "Nữ";
    recipientKeywords = ["bạn gái", "người yêu", "nữ", "vợ", "lãng mạn"];
  } else if (
    fullText.includes("bạn trai") ||
    fullText.includes("boyfriend") ||
    hasWholeWord(fullText, "chồng") ||
    fullText.includes("ông xã") ||
    hasWholeWord(fullText, "chàng") ||
    fullText.includes("crush nam") ||
    relNorm === "bạn trai" ||
    relNorm === "chồng" ||
    ((fullText.includes("người yêu") || fullText.includes("crush") || relNorm.includes("vợ / chồng")) &&
      effectiveGender === "Nam")
  ) {
    recipientCode = "male_partner";
    recipientLabel = hasWholeWord(fullText, "chồng") || relNorm === "chồng" ? "Chồng" : "Bạn trai / Người yêu";
    effectiveGender = "Nam";
    recipientKeywords = ["bạn trai", "nam", "chồng", "lịch lãm"];
  }
  // 3.7. THẦY CÔ / SẾP
  else if (fullText.includes("cô giáo") || relNorm === "cô giáo") {
    recipientCode = "female_teacher";
    recipientLabel = "Cô giáo";
    effectiveGender = "Nữ";
    recipientKeywords = ["cô giáo", "20/11", "thầy cô", "khăn lụa", "bút ký"];
  } else if (
    fullText.includes("thầy giáo") ||
    fullText.includes("thầy cô") ||
    fullText.includes("giáo viên") ||
    relNorm.includes("thầy / cô giáo")
  ) {
    recipientCode = "teacher";
    recipientLabel = "Thầy / Cô giáo";
    recipientKeywords = ["thầy cô", "20/11", "bút ký", "sổ tay", "bình giữ nhiệt"];
  } else if (
    hasWholeWord(fullText, "sếp") ||
    fullText.includes("lãnh đạo") ||
    fullText.includes("đối tác") ||
    fullText.includes("khách hàng") ||
    relNorm.includes("sếp")
  ) {
    recipientCode = "boss";
    recipientLabel = "Sếp / Đối tác";
    recipientKeywords = ["sếp", "công sở", "cao cấp", "bút ký", "trà", "ấm chén"];
  }
  // 3.8. TUỔI TEEN / HỌC SINH
  else if (ageGroup === "teen") {
    if (effectiveGender === "Nữ") {
      recipientCode = "teen_girl";
      recipientLabel = "Nữ sinh / Tuổi teen";
      recipientKeywords = ["học sinh", "cute", "gấu bông", "hộp bút", "balo", "kẹp tóc"];
    } else if (effectiveGender === "Nam") {
      recipientCode = "teen_boy";
      recipientLabel = "Nam sinh / Tuổi teen";
      recipientKeywords = ["học sinh", "gaming", "lego", "balo", "tai nghe", "thể thao"];
    } else {
      recipientCode = "teen_girl";
      recipientLabel = "Học sinh / Tuổi teen";
      recipientKeywords = ["học sinh", "balo", "gấu bông", "sách", "tai nghe", "bình giữ nhiệt"];
    }
  }
  // 3.9. BẠN BÈ / ĐỒNG NGHIỆP / PHÂN TÁCH THEO GIỚI TÍNH & ĐỘ TUỔI TRUNG NIÊN
  else if (ageGroup === "middle_aged") {
    if (effectiveGender === "Nữ") {
      recipientCode = "mother";
      recipientLabel = "Phụ nữ trung niên (36-50 tuổi)";
      recipientKeywords = ["trung niên", "khăn lụa", "túi xách", "sức khỏe", "trà", "yến sào"];
    } else if (effectiveGender === "Nam") {
      recipientCode = "father";
      recipientLabel = "Nam giới trung niên (36-50 tuổi)";
      recipientKeywords = ["trung niên", "ví da", "thắt lưng", "trà", "ấm chén", "massage"];
    } else {
      recipientCode = "parents";
      recipientLabel = "Người trung niên (36-50 tuổi)";
      recipientKeywords = ["trung niên", "sức khỏe", "trà", "massage", "gia dụng"];
    }
  } else if (fullText.includes("bạn") || fullText.includes("đồng nghiệp")) {
    if (effectiveGender === "Nữ") {
      recipientCode = "female_peer";
      recipientLabel = "Bạn nữ / Đồng nghiệp nữ";
      recipientKeywords = ["bạn nữ", "nến thơm", "gấu bông", "bình giữ nhiệt", "túi xách", "son"];
    } else if (effectiveGender === "Nam") {
      recipientCode = "male_peer";
      recipientLabel = "Bạn nam / Đồng nghiệp nam";
      recipientKeywords = ["bạn nam", "tai nghe", "ví da", "bình giữ nhiệt", "áo polo", "công nghệ"];
    } else {
      recipientCode = "friend_colleague";
      recipientLabel = "Bạn bè / Đồng nghiệp";
      recipientKeywords = ["bạn bè", "đồng nghiệp", "bình giữ nhiệt", "cốc sứ", "sách", "nến thơm"];
    }
  }
  // 3.10. CHỈ CHỌN GIỚI TÍNH HOẶC NÓI "CON GÁI / CON TRAI" (CHƯA NÓI RÕ TUỔI)
  else if (effectiveGender === "Nữ" || isDaughterOrGirlPhrase) {
    recipientCode = "female_peer";
    recipientLabel = isDaughterOrGirlPhrase ? "Con gái / Phái nữ" : "Phái nữ";
    effectiveGender = "Nữ";
    recipientKeywords = ["nữ", "gấu bông", "túi xách", "nến thơm", "son môi", "bình giữ nhiệt"];
  } else if (effectiveGender === "Nam" || isSonOrBoyPhrase) {
    recipientCode = "male_peer";
    recipientLabel = isSonOrBoyPhrase ? "Con trai / Nam giới" : "Nam giới";
    effectiveGender = "Nam";
    recipientKeywords = ["nam", "tai nghe", "ví da", "đồng hồ nam", "áo polo", "công nghệ"];
  }

  // Fallback dịp 20/10, 8/3 hoặc Boy's Day nếu chưa có đối tượng
  if (!recipientCode && (occasionCode === "20/10" || occasionCode === "8/3")) {
    recipientCode = "female_partner";
    recipientLabel = "Phái đẹp (Bạn gái / Vợ / Mẹ)";
    effectiveGender = "Nữ";
    recipientKeywords = ["bạn gái", "nữ", "20/10", "8/3", "phụ nữ"];
  } else if (!recipientCode && occasionCode === "boys_day") {
    recipientCode = "male_peer";
    recipientLabel = "Nam giới / Bạn nam";
    effectiveGender = "Nam";
    recipientKeywords = ["nam", "bạn trai", "đồng hồ nam", "ví da", "gaming", "thể thao"];
  }

  // 4. Phân tích Ngân sách (Budget) & Áp dụng Tinh chỉnh nhanh 1 chạm (refineMode)
  let { minPrice, maxPrice } = parseBudgetRange(budNorm, fullText);
  const activeRefineMode = normalizeKeyword(refineMode);
  if (activeRefineMode === "cheaper") {
    if (maxPrice) {
      maxPrice = Math.max(80000, Math.round(maxPrice * 0.65));
      minPrice = null;
    } else if (minPrice) {
      maxPrice = Math.max(200000, Math.round(minPrice * 0.9));
      minPrice = null;
    } else {
      minPrice = null;
      maxPrice = 250000;
    }
  } else if (activeRefineMode === "premium") {
    minPrice = Math.max(minPrice || 0, 450000);
    if (maxPrice && maxPrice < 700000) {
      maxPrice = null;
    }
  }

  // 4.5. Phân tích Sở thích chuyên sâu (hỗ trợ vượt định kiến lứa tuổi/giới tính như "người già thích gaming")
  const userInterests = extractUserInterests(fullText, recipientCode, effectiveGender);

  // 5. Cho phép Đèn / Gaming / Mô hình khi phù hợp với đối tượng hoặc người dùng nêu sở thích
  const allowLampOrGaming =
    userInterests.matchedKeys.includes("gaming") ||
    userInterests.matchedKeys.includes("art_diy") ||
    hasWholeWord(fullText, "đèn") ||
    hasWholeWord(fullText, "led") ||
    fullText.includes("pixel") ||
    fullText.includes("minecraft") ||
    hasWholeWord(fullText, "game") ||
    fullText.includes("gaming") ||
    fullText.includes("mô hình") ||
    occasionCode === "boys_day" ||
    recipientCode === "child_boy" ||
    recipientCode === "child_girl" ||
    recipientCode === "kids" ||
    recipientCode === "teen_boy" ||
    recipientCode === "younger_brother";

  // 6. Nhận diện món đồ người dùng nêu đích danh
  const SPECIFIC_PRODUCT_DICTIONARY = [
    "búp bê",
    "lego",
    "xe điều khiển",
    "robot",
    "khủng long",
    "rubik",
    "scooter",
    "bảng vẽ",
    "bộ tô màu",
    "bút sáp màu",
    "hộp bút",
    "truyện tranh",
    "son môi",
    "son kem",
    "son dưỡng",
    "nước hoa",
    "hoa sáp",
    "hoa hồng",
    "bó hoa",
    "dây chuyền",
    "vòng tay",
    "lắc tay",
    "bông tai",
    "nhẫn",
    "trang sức",
    "túi xách",
    "ví da",
    "ví nữ",
    "ví nam",
    "thắt lưng",
    "đồng hồ",
    "nến thơm",
    "tinh dầu",
    "gấu bông",
    "thú bông",
    "capybara",
    "kuromi",
    "socola",
    "máy rửa mặt",
    "mỹ phẩm",
    "skincare",
    "kem dưỡng",
    "sữa tắm",
    "máy sấy tóc",
    "gương trang điểm",
    "kẹp tóc",
    "túi chườm",
    "máy cạo râu",
    "áo polo",
    "áo sơ mi",
    "cà vạt",
    "tai nghe",
    "loa bluetooth",
    "bàn phím",
    "chuột gaming",
    "tay cầm chơi game",
    "sạc dự phòng",
    "máy ảnh",
    "máy massage",
    "gối massage",
    "bồn ngâm chân",
    "máy đo huyết áp",
    "yến sào",
    "hồng sâm",
    "nhân sâm",
    "trà hoa",
    "trà ô long",
    "ấm chén",
    "khăn choàng",
    "khăn lụa",
    "khăn len",
    "cài áo",
    "bút ký",
    "sổ tay",
    "bình giữ nhiệt",
    "cặp da",
    "cốc sứ",
    "gối tựa lưng",
    "bát đĩa",
    "nồi chiên",
    "quả cầu tuyết",
    "hộp nhạc",
    "khung ảnh",
    "cà phê",
    "balo",
    "thảm tập yoga",
    "vợt cầu lông",
    "đèn bàn",
    "đèn ngủ",
    "mèo thần tài",
  ];

  const explicitItems = [];
  for (const prod of SPECIFIC_PRODUCT_DICTIONARY) {
    if (descNorm.includes(prod)) {
      explicitItems.push(prod);
    }
  }
  if (hasWholeWord(descNorm, "son") && !explicitItems.some((x) => x.includes("son"))) {
    explicitItems.push("son môi");
  }
  if (hasWholeWord(descNorm, "sách") && !explicitItems.includes("sách")) {
    explicitItems.push("sách");
  }

  // 7. Ánh xạ Mục tiêu -> Danh mục, Món quà & Truy vấn chuẩn xác cho TỪNG ĐỐI TƯỢNG
  let goalItems = [];
  let goalCategories = [];
  let goalSearchQueries = [];
  let forbiddenTerms = [];

  if (recipientCode === "child_girl") {
    goalCategories = [
      "Đồ Chơi Bé Gái & Búp Bê",
      "Gấu Bông & Quà Cute",
      "Học Tập & Mỹ Thuật",
      "Đồ Dùng & Phụ Kiện Bé",
      "Sách & Truyện Thiếu Nhi",
      "Đồ Chơi & Mô Hình",
    ];
    goalItems = [
      "búp bê barbie công chúa",
      "gấu bông kuromi kỳ lân dễ thương",
      "bộ tô màu vẽ tranh sáng tạo",
      "đồ chơi nấu ăn nhà bếp",
      "balo công chúa kuromi bé gái",
      "đồng hồ trẻ em bé gái",
      "bộ làm vòng tay hạt cườm handmade",
      "truyện tranh cổ tích thiếu nhi",
      "hộp bút kuromi dễ thương",
      "bảng vẽ điện tử tự xóa",
    ];
    goalSearchQueries = [
      "búp bê barbie công chúa cho bé gái",
      "đồ chơi nấu ăn nhà bếp cho bé gái",
      "gấu bông kuromi kỳ lân dễ thương cho bé",
      "bộ tô màu vẽ tranh sáng tạo cho bé gái",
    ];
  } else if (recipientCode === "child_boy") {
    goalCategories = [
      "Đồ Chơi & Mô Hình",
      "Đồ Dùng & Phụ Kiện Bé",
      "Học Tập & Mỹ Thuật",
      "Sách & Truyện Thiếu Nhi",
      "Gấu Bông & Quà Cute",
    ];
    goalItems = [
      "xe ô tô điều khiển từ xa",
      "đồ chơi lắp ráp lego xe đua",
      "đồ chơi robot khủng long biến hình",
      "balo siêu nhân khủng long bé trai",
      "đồng hồ trẻ em thể thao điện tử",
      "khối rubik đồ chơi trí tuệ",
      "bảng vẽ điện tử thông minh",
      "xe trượt scooter phát sáng",
      "bộ hộp màu vẽ tranh cho bé trai",
    ];
    goalSearchQueries = [
      "xe ô tô điều khiển từ xa cho bé trai",
      "đồ chơi lắp ráp lego robot xe đua cho bé trai",
      "đồ chơi khủng long siêu nhân biến hình bé trai",
      "balo đi học siêu nhân khủng long cho bé trai",
    ];
  } else if (recipientCode === "kids" || occasionCode === "childrens_day") {
    goalCategories = [
      "Đồ Chơi & Mô Hình",
      "Học Tập & Mỹ Thuật",
      "Gấu Bông & Quà Cute",
      "Đồ Dùng & Phụ Kiện Bé",
      "Sách & Truyện Thiếu Nhi",
      ...(occasionCode === "childrens_day" ? ["Lễ Hội & Sự Kiện"] : []),
    ];
    goalItems = [
      "đồ chơi xếp hình lego thông minh",
      "bộ bút sáp màu vẽ tranh an toàn",
      "gấu bông dễ thương cho bé",
      "bảng vẽ điện tử tự xóa thông minh",
      "khối rubik phát triển tư duy",
      "xe trượt scooter cho bé",
      "truyện tranh thiếu nhi",
    ];
    goalSearchQueries = [
      "đồ chơi lắp ráp xếp hình thông minh cho bé",
      "bảng vẽ điện tử tự xóa thông minh cho bé",
      "bộ bút sáp màu tô vẽ sáng tạo cho trẻ em",
      "gấu bông dễ thương cho bé",
    ];
  } else if (recipientCode === "teen_girl" || recipientCode === "younger_sister") {
    goalCategories = [
      "Gấu Bông & Quà Cute",
      "Học Tập & Mỹ Thuật",
      "Công Nghệ & Nhiếp Ảnh",
      "Văn Phòng & Đời Sống",
      "Sách & Tri Thức",
      "Đồ Dùng & Phụ Kiện Bé",
      "Thời Trang Nữ",
      "Công Nghệ & Âm Thanh",
    ];
    goalItems = [
      "gấu bông capybara kuromi",
      "máy chụp ảnh mini lấy liền",
      "hộp bút đa năng dễ thương",
      "bình giữ nhiệt cute",
      "balo nữ đi học thời trang",
      "tai nghe bluetooth nhỏ gọn",
      "sách hay tuổi trẻ",
      "kẹp tóc nơ phong cách hàn quốc",
    ];
    goalSearchQueries = [
      "gấu bông capybara kuromi dễ thương",
      "hộp bút đa năng cute cho học sinh nữ",
      "máy chụp ảnh mini lấy liền cho học sinh",
      "bình giữ nhiệt dễ thương đi học",
    ];
  } else if (recipientCode === "teen_boy" || recipientCode === "younger_brother") {
    goalCategories = [
      "Gaming & Công Nghệ",
      "Đồ Chơi & Mô Hình",
      "Công Nghệ & Âm Thanh",
      "Thời Trang & Phụ Kiện",
      "Thể Thao & Sức Khỏe",
      "Sách & Tri Thức",
    ];
    goalItems = [
      "bàn phím cơ led rgb",
      "tai nghe gaming có mic",
      "chuột gaming không dây",
      "bộ lego kỹ thuật xe đua",
      "balo nam đi học đựng laptop",
      "rubik đồ chơi tư duy",
      "bình nước thể thao",
      "sách kỹ năng hay",
    ];
    goalSearchQueries = [
      "bàn phím cơ không dây led rgb",
      "tai nghe gaming có mic chống ồn",
      "bộ xếp hình lego kỹ thuật xe đua",
      "balo nam đi học chống nước thời trang",
    ];
  } else if (recipientCode === "senior_female") {
    goalCategories = [
      "Sức Khỏe & Gia Đình",
      "Quà Sức Khỏe Cao Cấp",
      "Thời Trang & Quà Mẹ",
      "Trà & Sức Khỏe",
      "Gia Dụng & Trà Đạo",
    ];
    goalItems = [
      "bồn ngâm chân massage thư giãn",
      "máy massage cổ vai gáy hồng ngoại",
      "hộp quà yến sào chưng sẵn",
      "khăn choàng cổ lụa ấm áp",
      "trà hoa thảo mộc an thần ngủ ngon",
      "máy đo huyết áp điện tử",
      "gối cao su non chống đau cổ",
    ];
    goalSearchQueries = [
      "bồn ngâm chân massage thư giãn cho người lớn tuổi",
      "máy massage cổ vai gáy hồng ngoại",
      "hộp quà yến sào cao cấp bồi bổ sức khỏe",
      "khăn choàng cổ ấm áp sang trọng cho bà",
    ];
  } else if (recipientCode === "senior_male") {
    goalCategories = [
      "Sức Khỏe & Gia Đình",
      "Quà Sức Khỏe Cao Cấp",
      "Gia Dụng & Trà Đạo",
      "Trà & Sức Khỏe",
      "Thời Trang & Quà Mẹ",
    ];
    goalItems = [
      "máy đo huyết áp bắp tay chính hãng",
      "máy massage cổ vai gáy hồng ngoại",
      "bộ ấm chén pha trà gốm sứ",
      "hộp quà hồng sâm hàn quốc",
      "trà ô long thượng hạng",
      "bồn ngâm chân massage",
      "gối cao su non bảo vệ cột sống",
    ];
    goalSearchQueries = [
      "máy đo huyết áp điện tử bắp tay chính hãng",
      "bộ ấm chén pha trà gốm sứ cao cấp",
      "hộp quà hồng sâm hàn quốc bồi bổ sức khỏe",
      "máy massage cổ vai gáy cho người lớn tuổi",
    ];
  } else if (recipientCode === "senior") {
    goalCategories = [
      "Sức Khỏe & Gia Đình",
      "Quà Sức Khỏe Cao Cấp",
      "Trà & Sức Khỏe",
      "Gia Dụng & Trà Đạo",
      "Thời Trang & Quà Mẹ",
    ];
    goalItems = [
      "máy massage cổ vai gáy hồng ngoại",
      "bồn ngâm chân massage thư giãn",
      "máy đo huyết áp điện tử",
      "hộp quà yến sào chưng sẵn",
      "hồng sâm đông trùng hạ thảo",
      "trà thảo mộc an thần ngủ ngon",
      "bộ ấm chén gốm sứ",
      "khăn choàng cổ ấm áp",
    ];
    goalSearchQueries = [
      "máy massage cổ vai gáy hồng ngoại cho người lớn tuổi",
      "bồn ngâm chân massage thư giãn người cao tuổi",
      "hộp quà yến sào hồng sâm sức khỏe",
      "máy đo huyết áp bắp tay điện tử",
    ];
  } else if (recipientCode === "ex_partner" || occasionCode === "apology_ex") {
    goalCategories = [
      "Sách & Tri Thức",
      "Nến Thơm & Thư Giãn",
      "Trà & Sức Khỏe",
      "Văn Phòng & Cafe",
      "Văn Phòng & Đời Sống",
      "Gấu Bông & Quà Cute",
    ];
    goalItems = [
      "sách hiểu về trái tim",
      "nến thơm tinh dầu thư giãn",
      "trà thảo mộc an thần",
      "bình giữ nhiệt tối giản",
      "sổ tay bìa da",
      "cốc sứ giữ nhiệt",
    ];
    goalSearchQueries = [
      "sách hiểu về trái tim minh niệm",
      "nến thơm tinh dầu hoa oải hương thư giãn",
      "trà hoa cúc thảo mộc an thần",
      "bình giữ nhiệt inox 304 tối giản",
    ];
  } else if (recipientCode === "older_brother") {
    goalCategories = [
      "Phụ Kiện Nam",
      "Công Nghệ & Âm Thanh",
      "Thời Trang Nam",
      "Đồng Hồ & Phụ Kiện Nam",
      "Chăm Sóc Nam Giới",
      "Văn Phòng & Đời Sống",
    ];
    goalItems = [
      "ví da bò nam",
      "tai nghe bluetooth chống ồn",
      "áo polo nam cao cấp",
      "đồng hồ nam lịch lãm",
      "thắt lưng da bò",
      "bình giữ nhiệt cao cấp",
      "máy cạo râu điện",
    ];
    goalSearchQueries = [
      "ví da bò nam dáng đứng hộp quà",
      "tai nghe bluetooth chống ồn anc",
      "áo polo nam cao cấp thoáng khí",
      "thắt lưng da nam khóa tự động",
    ];
  } else if (recipientCode === "older_sister") {
    goalCategories = [
      "Mỹ Phẩm & Làm Đẹp",
      "Thời Trang Nữ",
      "Nến Thơm & Thư Giãn",
      "Trang Sức & Phụ Kiện Nữ",
      "Nước Hoa & Làm Đẹp",
      "Văn Phòng & Đời Sống",
    ];
    goalItems = [
      "túi xách nữ thời trang",
      "set son dưỡng cao cấp",
      "máy xông tinh dầu phòng ngủ",
      "nến thơm thư giãn",
      "vòng tay bạc tinh tế",
      "nước hoa nữ thanh lịch",
      "máy sấy tóc ion âm",
    ];
    goalSearchQueries = [
      "túi xách nữ thời trang công sở",
      "máy xông tinh dầu phun sương thư giãn",
      "set son dưỡng cao cấp hộp quà",
      "nến thơm tinh dầu thiên nhiên",
    ];
  } else if (recipientCode === "female_partner") {
    if (occasionCode === "christmas") {
      goalCategories = [
        "Quà Giáng Sinh & Lưu Niệm",
        "Nến Thơm & Thư Giãn",
        "Gấu Bông & Quà Cute",
        "Văn Phòng & Cafe",
        "Thời Trang Nữ",
        "Mỹ Phẩm & Làm Đẹp",
      ];
      goalItems = ["quả cầu tuyết", "khăn len ấm áp", "set nến thơm", "gấu bông", "cốc sứ giữ nhiệt", "son môi"];
      goalSearchQueries = ["quả cầu tuyết giáng sinh phát nhạc", "khăn choàng cổ len hộp quà", "set nến thơm tinh dầu", "gấu bông dễ thương"];
    } else if (occasionCode === "tet") {
      goalCategories = ["Quà Tết & Sức Khỏe", "Quà Sức Khỏe Cao Cấp", "Thời Trang Nữ", "Mỹ Phẩm & Làm Đẹp", "Trang Sức & Phụ Kiện Nữ"];
      goalItems = ["yến sào chưng sẵn", "trà hoa thảo mộc", "son môi", "túi xách nữ", "dây chuyền cỏ 4 lá"];
      goalSearchQueries = ["hộp quà yến sào biếu tết", "trà hoa thảo mộc hộp quà", "túi xách nữ thời trang", "son môi hộp quà"];
    } else if (occasionCode === "valentine" || occasionCode === "anniversary") {
      goalCategories = [
        "Quà Valentine & Kỷ Niệm",
        "Hoa & Quà Lãng Mạn",
        "Mỹ Phẩm & Làm Đẹp",
        "Trang Sức & Phụ Kiện Nữ",
        "Nến Thơm & Thư Giãn",
        "Gấu Bông & Quà Cute",
        "Nước Hoa & Làm Đẹp",
        "Quà Lưu Niệm & Kỷ Niệm",
      ];
      goalItems = ["socola valentine", "hoa hồng sáp", "son môi", "dây chuyền bạc", "nến thơm", "gấu bông", "nước hoa nữ", "khung ảnh kỷ niệm"];
      goalSearchQueries = ["hộp quà socola valentine", "hoa hồng sáp hộp quà", "son môi chính hãng hộp quà", "gấu bông teddy cao cấp"];
    } else if (occasionCode === "20/10" || occasionCode === "8/3") {
      goalCategories = [
        "Quà 20/10 & 8/3",
        "Hoa & Quà Lãng Mạn",
        "Mỹ Phẩm & Làm Đẹp",
        "Thời Trang Nữ",
        "Nến Thơm & Thư Giãn",
        "Trang Sức & Phụ Kiện Nữ",
        "Nước Hoa & Làm Đẹp",
        "Chăm Sóc Sức Khỏe",
      ];
      goalItems = ["set quà 20/10", "hoa hồng sáp", "son môi", "túi xách nữ", "nến thơm", "dây chuyền bạc", "nước hoa nữ", "túi chườm ấm"];
      goalSearchQueries = ["set quà tặng bạn gái 20/10", "hoa hồng sáp hộp quà", "túi xách nữ thời trang", "nến thơm tinh dầu hộp quà"];
    } else if (occasionCode === "halloween") {
      goalCategories = ["Quà Halloween & Hóa Trang", "Gấu Bông & Quà Cute", "Nến Thơm & Thư Giãn", "Văn Phòng & Cafe"];
      goalItems = ["cốc sứ bí ngô", "gấu bông bí ngô", "băng đô cài tóc bí ngô", "kẹo halloween", "đèn bí ngô"];
      goalSearchQueries = ["cốc sứ bí ngô halloween", "đèn bí ngô halloween phát sáng", "băng đô cài tóc halloween"];
    } else {
      // Sinh nhật & chung cho bạn gái -> ĐA DẠNG 8 nhóm (không chỉ nước hoa & trang sức!)
      goalCategories = [
        "Mỹ Phẩm & Làm Đẹp",
        "Thời Trang Nữ",
        "Gấu Bông & Quà Cute",
        "Nến Thơm & Thư Giãn",
        "Công Nghệ & Âm Thanh",
        "Trang Sức & Phụ Kiện Nữ",
        "Nước Hoa & Làm Đẹp",
        "Hoa & Quà Lãng Mạn",
      ];
      goalItems = [
        "son môi chính hãng",
        "túi xách nữ đeo chéo",
        "gấu bông dễ thương",
        "nến thơm tinh dầu",
        "tai nghe bluetooth",
        "máy sấy tóc ion âm",
        "dây chuyền bạc",
        "nước hoa nữ",
      ];
      goalSearchQueries = [
        "túi xách nữ đeo chéo thời trang",
        "gấu bông dễ thương cao cấp",
        "set nến thơm tinh dầu thư giãn hộp quà",
        "son môi chính hãng hộp quà",
      ];
    }
  } else if (recipientCode === "male_partner" || recipientCode === "male_peer") {
    if (occasionCode === "christmas") {
      goalCategories = ["Quà Giáng Sinh & Lưu Niệm", "Công Nghệ & Âm Thanh", "Phụ Kiện Nam", "Thời Trang Nam", "Văn Phòng & Cafe", "Nước Hoa Nam"];
      goalItems = ["khăn len nam", "tai nghe bluetooth", "cốc sứ giữ nhiệt", "ví da nam", "áo polo nam", "nước hoa nam"];
      goalSearchQueries = ["khăn len nam mùa đông", "tai nghe bluetooth chống ồn", "ví da bò nam hộp quà", "cốc sứ giữ nhiệt"];
    } else if (occasionCode === "halloween") {
      goalCategories = ["Quà Halloween & Hóa Trang", "Gaming & Công Nghệ", "Thời Trang & Phụ Kiện"];
      goalItems = ["mặt nạ hóa trang halloween", "áo choàng ma cà rồng", "đèn bí ngô phát sáng"];
      goalSearchQueries = ["mặt nạ halloween", "áo choàng phù thủy halloween", "đèn bí ngô halloween"];
    } else {
      goalCategories = [
        "Phụ Kiện Nam",
        "Công Nghệ & Âm Thanh",
        "Đồng Hồ & Phụ Kiện Nam",
        "Thời Trang Nam",
        "Chăm Sóc Nam Giới",
        "Nước Hoa Nam",
        "Thể Thao & Sức Khỏe",
        "Văn Phòng & Đời Sống",
      ];
      goalItems = [
        "ví da bò nam",
        "tai nghe bluetooth",
        "đồng hồ nam",
        "thắt lưng da nam",
        "áo polo nam",
        "máy cạo râu điện",
        "nước hoa nam",
        "bình giữ nhiệt",
      ];
      goalSearchQueries = [
        "ví da bò nam cao cấp hộp quà",
        "tai nghe bluetooth không dây chống ồn",
        "đồng hồ đeo tay nam lịch lãm",
        "máy cạo râu mini chống nước",
      ];
    }
  } else if (recipientCode === "mother") {
    goalCategories = [
      "Sức Khỏe & Gia Đình",
      "Quà Sức Khỏe Cao Cấp",
      "Thời Trang & Quà Mẹ",
      "Trà & Sức Khỏe",
      "Quà Tân Gia & Gia Dụng",
      "Mỹ Phẩm & Làm Đẹp",
    ];
    goalItems = [
      "máy massage cổ vai gáy",
      "khăn choàng lụa tơ tằm",
      "yến sào chưng sẵn",
      "bồn ngâm chân massage",
      "túi xách tặng mẹ trung niên",
      "trà hoa thảo mộc",
      "cài áo hoa sang trọng",
      "kem dưỡng chống lão hóa",
    ];
    goalSearchQueries = [
      "máy massage cổ vai gáy hồng ngoại",
      "khăn choàng cổ lụa tơ tằm hộp quà",
      "hộp quà yến sào chưng sẵn",
      "bồn ngâm chân massage thư giãn",
    ];
  } else if (recipientCode === "father" || recipientCode === "parents") {
    goalCategories = [
      "Sức Khỏe & Gia Đình",
      "Quà Sức Khỏe Cao Cấp",
      "Gia Dụng & Trà Đạo",
      "Trà & Sức Khỏe",
      "Phụ Kiện Nam",
      "Chăm Sóc Nam Giới",
    ];
    goalItems = [
      "máy massage cổ vai gáy",
      "bộ ấm chén pha trà gốm sứ",
      "hồng sâm hàn quốc",
      "yến sào chưng sẵn",
      "máy đo huyết áp điện tử",
      "bồn ngâm chân massage",
      "trà ô long thượng hạng",
      "thắt lưng da nam",
    ];
    goalSearchQueries = [
      "máy massage cổ vai gáy hồng ngoại",
      "bộ ấm chén uống trà gốm sứ hộp quà",
      "hộp quà hồng sâm hàn quốc",
      "máy đo huyết áp bắp tay chính hãng",
    ];
  } else if (
    recipientCode === "female_teacher" ||
    recipientCode === "teacher" ||
    occasionCode === "20/11"
  ) {
    goalCategories = [
      "Quà Công Sở & Tri Ân",
      "Thời Trang & Quà Mẹ",
      "Văn Phòng & Đời Sống",
      "Trà & Sức Khỏe",
      "Sách & Tri Thức",
    ];
    goalItems = [
      "bút ký cao cấp khắc tên",
      "sổ tay bìa da",
      "bình giữ nhiệt inox",
      "khăn choàng lụa",
      "cài áo hoa pha lê",
      "trà hoa thảo mộc",
      "cặp da công sở",
    ];
    goalSearchQueries = [
      "bút ký cao cấp khắc tên hộp quà",
      "sổ tay bìa da cao cấp",
      "khăn choàng cổ lụa tơ tằm hộp quà",
      "bình giữ nhiệt inox 304 hộp quà",
    ];
  } else if (recipientCode === "boss" || occasionCode === "promotion" || occasionCode === "opening") {
    goalCategories = [
      ...(occasionCode === "opening" ? ["Quà Khai Trương & Phong Thủy"] : []),
      "Quà Công Sở & Tri Ân",
      "Gia Dụng & Trà Đạo",
      "Trà & Sức Khỏe",
      "Quà Sức Khỏe Cao Cấp",
      "Quà Khai Trương & Phong Thủy",
    ];
    goalItems = [
      "bút ký mạ vàng cao cấp",
      "tượng thuận buồm xuôi gió",
      "bộ ấm chén gốm sứ",
      "trà ô long thượng hạng",
      "hồng sâm hàn quốc",
      "cặp da công sở",
      "mèo thần tài phong thủy",
    ];
    goalSearchQueries = [
      "bút ký cao cấp khắc tên hộp quà",
      "tượng thuận buồm xuôi gió phong thủy",
      "bộ ấm chén uống trà gốm sứ cao cấp",
      "hộp quà trà ô long thượng hạng",
    ];
  } else if (occasionCode === "graduation") {
    goalCategories = ["Quà Tốt Nghiệp", "Quà Lưu Niệm & Kỷ Niệm", "Quà Công Sở & Tri Ân", "Thời Trang & Phụ Kiện"];
    goalItems = ["hoa hướng dương tốt nghiệp", "gấu bông cử nhân", "khung ảnh kỷ niệm", "bút ký khắc tên", "balo laptop", "sổ tay"];
    goalSearchQueries = ["hoa hướng dương len móc quà tốt nghiệp", "gấu bông tốt nghiệp cử nhân", "bút ký cao cấp hộp quà", "balo laptop thời trang"];
  } else if (occasionCode === "housewarming") {
    goalCategories = ["Quà Tân Gia & Gia Dụng", "Gia Dụng & Trà Đạo", "Nến Thơm & Thư Giãn", "Quà Khai Trương & Phong Thủy"];
    goalItems = ["bộ bát đĩa gốm sứ", "máy xông tinh dầu", "bộ ấm chén trà", "bộ ly thủy tinh pha lê", "nồi chiên không dầu", "mèo thần tài"];
    goalSearchQueries = ["bộ bát đĩa gốm sứ quà tân gia", "máy xông tinh dầu phòng khách", "bộ ấm chén gốm sứ bát tràng", "bộ ly thủy tinh pha lê"];
  } else if (occasionCode === "valentine" || occasionCode === "white_valentine" || occasionCode === "anniversary") {
    goalCategories = [
      "Quà Valentine & Kỷ Niệm",
      "Hoa & Quà Lãng Mạn",
      "Gấu Bông & Quà Cute",
      "Nến Thơm & Thư Giãn",
      "Trang Sức & Phụ Kiện Nữ",
      "Mỹ Phẩm & Làm Đẹp",
      "Nước Hoa & Làm Đẹp",
      "Quà Lưu Niệm & Kỷ Niệm",
    ];
    goalItems = [
      "socola valentine nama ferrero",
      "hoa hồng sáp hộp quà",
      "nhẫn đôi vòng tay đôi",
      "gấu bông dễ thương",
      "đèn ngủ 3d tình yêu",
      "nến thơm lãng mạn",
      "cốc đôi tình nhân",
      "album khung ảnh kỷ niệm",
    ];
    goalSearchQueries = [
      "hộp quà socola tươi valentine",
      "hoa hồng sáp hộp quà lãng mạn",
      "vòng tay đôi cặp đôi tình yêu",
      "gấu bông kèm hoa sáp hộp quà",
    ];
  } else if (occasionCode === "christmas") {
    goalCategories = ["Quà Giáng Sinh & Lưu Niệm", "Nến Thơm & Thư Giãn", "Gấu Bông & Quà Cute", "Văn Phòng & Cafe"];
    goalItems = ["cây thông noel mini", "quả cầu tuyết phát nhạc", "khăn len giáng sinh", "gấu bông ông già noel", "nến thơm giáng sinh", "cốc sứ giáng sinh"];
    goalSearchQueries = ["cây thông noel mini để bàn giáng sinh", "quả cầu tuyết phát nhạc giáng sinh", "gấu bông ông già noel tuần lộc", "khăn choàng cổ len giáng sinh"];
  } else if (occasionCode === "easter") {
    goalCategories = ["Quà Phục Sinh & Lễ Hội", "Gấu Bông & Quà Cute", "Học Tập & Mỹ Thuật", "Quà Valentine & Kỷ Niệm"];
    goalItems = ["trứng phục sinh đồ chơi", "gấu bông thỏ phục sinh", "socola trứng kinder", "bộ tô màu vẽ trứng", "đèn ngủ hình thỏ", "cốc sứ hình thỏ"];
    goalSearchQueries = ["trứng phục sinh đồ chơi lễ phục sinh", "gấu bông thỏ trắng dễ thương", "socola trứng kinder bất ngờ", "bộ tô màu vẽ trứng sáng tạo"];
  } else if (occasionCode === "halloween") {
    goalCategories = ["Quà Halloween & Hóa Trang", "Gấu Bông & Quà Cute", "Văn Phòng & Cafe"];
    goalItems = ["đèn bí ngô phát sáng", "mặt nạ hóa trang halloween", "áo choàng phù thủy", "kẹo mút halloween", "băng đô cài tóc bí ngô"];
    goalSearchQueries = ["đèn bí ngô halloween phát sáng", "mặt nạ hóa trang halloween", "áo choàng phù thủy halloween", "kẹo mút halloween"];
  } else if (recipientCode === "female_peer") {
    // Bạn nữ / Đồng nghiệp nữ / Con gái nói chung -> ĐA DẠNG thực sự (nến thơm, gấu bông, túi xách, bình giữ nhiệt, sách, tai nghe, son...)
    goalCategories = [
      "Nến Thơm & Thư Giãn",
      "Gấu Bông & Quà Cute",
      "Thời Trang Nữ",
      "Văn Phòng & Đời Sống",
      "Mỹ Phẩm & Làm Đẹp",
      "Sách & Tri Thức",
      "Công Nghệ & Âm Thanh",
      "Trang Sức & Phụ Kiện Nữ",
    ];
    goalItems = [
      "set nến thơm tinh dầu",
      "gấu bông dễ thương",
      "túi xách nữ thời trang",
      "bình giữ nhiệt cute",
      "son dưỡng môi",
      "sách hay",
      "tai nghe bluetooth",
      "cốc sứ giữ nhiệt",
    ];
    goalSearchQueries = [
      "set nến thơm tinh dầu thư giãn hộp quà",
      "gấu bông dễ thương cao cấp",
      "bình giữ nhiệt inox 304 dễ thương",
      "túi xách nữ đeo chéo thời trang",
    ];
  } else if (recipientCode === "friend_colleague") {
    goalCategories = [
      "Văn Phòng & Đời Sống",
      "Văn Phòng & Cafe",
      "Sách & Tri Thức",
      "Nến Thơm & Thư Giãn",
      "Công Nghệ & Âm Thanh",
      "Quà Lưu Niệm & Kỷ Niệm",
      "Thể Thao & Sức Khỏe",
    ];
    goalItems = [
      "bình giữ nhiệt inox",
      "cốc sứ giữ nhiệt kèm đế hâm nóng",
      "sách hay",
      "nến thơm thư giãn",
      "tai nghe bluetooth",
      "sổ tay bìa da",
      "chuột không dây công thái học",
    ];
    goalSearchQueries = [
      "bình giữ nhiệt inox 304 hộp quà",
      "cốc sứ giữ nhiệt kèm đế hâm nóng",
      "nến thơm tinh dầu thư giãn",
      "sổ tay bìa da cao cấp",
    ];
  }

  // 7.5. Phủ ưu tiên Dịp lễ đặc biệt (Giáng sinh, Phục sinh, Halloween, Valentine, Boy's Day) lên đầu dù đã chọn bất kỳ đối tượng nào!
  if (occasionCode === "christmas") {
    goalCategories.unshift("Quà Giáng Sinh & Lưu Niệm");
    goalItems.unshift("cây thông noel mini", "quả cầu tuyết giáng sinh", "khăn len giáng sinh", "gấu bông tuần lộc");
  } else if (occasionCode === "easter") {
    goalCategories.unshift("Quà Phục Sinh & Lễ Hội");
    goalItems.unshift("trứng phục sinh", "gấu bông thỏ phục sinh", "socola trứng kinder", "bộ tô màu vẽ trứng");
  } else if (occasionCode === "halloween") {
    goalCategories.unshift("Quà Halloween & Hóa Trang");
    goalItems.unshift("đèn bí ngô halloween", "mặt nạ hóa trang", "kẹo halloween");
  } else if (occasionCode === "valentine" || occasionCode === "white_valentine") {
    goalCategories.unshift("Quà Valentine & Kỷ Niệm", "Hoa & Quà Lãng Mạn");
    goalItems.unshift("socola valentine", "hoa hồng sáp", "vòng tay đôi", "nhẫn đôi");
  } else if (occasionCode === "boys_day" && !["child_boy", "kids", "senior_male"].includes(recipientCode)) {
    goalCategories.unshift("Đồng Hồ & Phụ Kiện Nam", "Phụ Kiện Nam", "Gaming & Công Nghệ", "Thể Thao & Sức Khỏe", "Đồ Chơi & Mô Hình");
    goalItems.unshift("đồng hồ thể thao nam", "mô hình gundam siêu xe", "ví da nam", "tai nghe bluetooth", "bàn phím cơ gaming");
  }

  // 8. KẾT HỢP SỞ THÍCH ĐA CHIỀU (Interest Override & Fusion - ví dụ: người già thích gaming, mẹ thích chụp ảnh, bé gái thích thể thao)
  if (userInterests.matchedKeys.length > 0) {
    goalCategories = [...userInterests.interestCategoriesOriginal, ...goalCategories];
    goalItems = [...userInterests.interestItems, ...goalItems];
    if (userInterests.matchedKeys.includes("instruments")) {
      goalSearchQueries = [
        "đàn guitar acoustic cho người mới",
        "đàn ukulele gỗ soprano",
        "đàn kalimba 17 phím gỗ",
        "kèn harmonica đàn organ",
      ];
    }
  }

  // 8.5. KẾT HỢP NGỮ CẢNH VĂN HÓA / QUỐC TỊCH / VÙNG MIỀN (Người Tày, Người nước ngoài, Nhật, Hàn, Trung, Miền Bắc/Trung/Nam)
  if (culturalOrigin) {
    goalCategories = [...culturalOrigin.categories, ...goalCategories];
    goalItems = [...culturalOrigin.items, ...goalItems];
    if (culturalOrigin.searchQueries && culturalOrigin.searchQueries.length > 0 && userInterests.matchedKeys.length === 0) {
      goalSearchQueries = [...culturalOrigin.searchQueries, ...goalSearchQueries];
    }
    if (culturalOrigin.forbiddenTerms && culturalOrigin.forbiddenTerms.length > 0) {
      forbiddenTerms = [...forbiddenTerms, ...culturalOrigin.forbiddenTerms];
    }
  }

  // Ưu tiên món đồ người dùng nêu đích danh
  if (explicitItems.length > 0) {
    goalItems = [...explicitItems, ...goalItems];
  }

  // Nếu vẫn chưa có mục tiêu cụ thể (người dùng chỉ gõ chung chung như "quà sinh nhật") -> đa dạng hóa thay vì chỉ son/nước hoa!
  if (goalCategories.length === 0) {
    goalCategories = [
      "Văn Phòng & Đời Sống",
      "Gấu Bông & Quà Cute",
      "Nến Thơm & Thư Giãn",
      "Công Nghệ & Âm Thanh",
      "Sách & Tri Thức",
      "Thời Trang Nữ",
      "Phụ Kiện Nam",
      "Quà Lưu Niệm & Kỷ Niệm",
    ];
    goalItems = [
      "bình giữ nhiệt cao cấp",
      "gấu bông dễ thương",
      "nến thơm tinh dầu",
      "tai nghe bluetooth",
      "sách hay",
      "cốc sứ giữ nhiệt",
      "khung ảnh kỷ niệm",
      "sổ tay bìa da",
    ];
    goalSearchQueries = [
      "bình giữ nhiệt inox 304 hộp quà",
      "set nến thơm tinh dầu hộp quà",
      "tai nghe bluetooth không dây",
      "gấu bông dễ thương cao cấp",
    ];
  }

  goalItems = Array.from(new Set(goalItems)).slice(0, 10);
  goalCategories = Array.from(new Set(goalCategories));
  goalSearchQueries = Array.from(new Set(goalSearchQueries)).slice(0, 4);

  return {
    recipientCode,
    recipientLabel: recipientLabel || "Người nhận",
    recipientKeywords,
    effectiveGender,
    ageYears,
    ageGroup,
    ageLabel,
    occasionCode,
    occasionLabel: occasionLabel || "",
    occasionKeywords,
    minPrice,
    maxPrice,
    allowLampOrGaming,
    explicitItems,
    goalItems,
    goalCategories,
    goalSearchQueries,
    forbiddenTerms,
    matchedInterestKeys: userInterests.matchedKeys,
    requestedSpecies: userInterests.requestedSpecies || [],
    requestedInstruments: userInterests.requestedInstruments || [],
    culturalOrigin,
    interestCategories: userInterests.interestCategories,
    interestUnblockWords: userInterests.interestUnblockWords,
    interestItems: userInterests.interestItems,
    interestLabels: culturalOrigin
      ? Array.from(new Set([...userInterests.interestLabels, culturalOrigin.label]))
      : userInterests.interestLabels,
    refineMode: activeRefineMode,
  };
}

// =====================================================
// 6. ITEM KEYWORD MATCHER & 3-PILLAR EVALUATOR
// =====================================================

function matchesItemKeyword(text, item, alreadyNormalized = false) {
  if (!text || !item) return false;
  const t = alreadyNormalized ? text : normalizeKeyword(text);
  const it = alreadyNormalized ? item : normalizeKeyword(item);
  if (t.includes(it)) return true;

  if (it.includes("búp bê")) return t.includes("búp bê") || t.includes("barbie");
  if (it.includes("tô màu") || it.includes("sáp màu") || it.includes("màu vẽ")) {
    return t.includes("tô màu") || t.includes("sáp màu") || t.includes("bút sáp") || t.includes("bút chì màu") || t.includes("màu vẽ") || t.includes("màu sáp");
  }
  if (it.includes("lego") || it.includes("xếp hình") || it.includes("lắp ráp")) {
    return t.includes("lego") || t.includes("xếp hình") || t.includes("lắp ráp") || t.includes("lắp ghép");
  }
  if (it.includes("gấu bông")) {
    return t.includes("gấu bông") || t.includes("thú nhồi bông") || t.includes("thú bông") || t.includes("capybara") || t.includes("teddy") || t.includes("kuromi") || t.includes("unicorn");
  }
  if (it.includes("son môi") || it === "son") {
    return t.includes("son ") || t.startsWith("son ") || t.includes("lipstick") || t.includes("son lì") || t.includes("son kem") || t.includes("son dưỡng");
  }
  if (it.includes("nước hoa")) return t.includes("nước hoa") || t.includes("perfume") || t.includes("eau de");
  if (it.includes("dây chuyền")) return t.includes("dây chuyền") || t.includes("vòng cổ") || t.includes("necklace");
  if (it.includes("vòng tay") || it.includes("lắc tay")) return t.includes("vòng tay") || t.includes("lắc tay") || t.includes("bracelet");
  if (it.includes("ví da") || it === "ví" || it === "bóp") return t.includes("ví da") || t.includes("bóp da") || t.includes("ví nam") || t.includes("ví nữ");
  if (it.includes("đồng hồ")) return t.includes("đồng hồ") || t.includes("watch");
  if (it.includes("bình giữ nhiệt") || it.includes("ly giữ nhiệt")) return t.includes("bình giữ nhiệt") || t.includes("ly giữ nhiệt") || t.includes("cốc giữ nhiệt");
  if (it.includes("khăn")) return t.includes("khăn lụa") || t.includes("khăn choàng") || t.includes("khăn quàng") || t.includes("khăn len");
  if (it.includes("tai nghe")) return t.includes("tai nghe") || t.includes("earphone") || t.includes("headphone");
  if (it.includes("cốc sứ") || it.includes("ly sứ")) return t.includes("cốc") || t.includes("ly sứ") || t.includes("ca sứ");
  if (it.includes("truyện") || it === "sách") return t.includes("truyện") || t.includes("sách");
  if (it.includes("nấu ăn")) return t.includes("nấu ăn") || t.includes("nhà bếp");
  if (it.includes("xe điều khiển")) return t.includes("điều khiển từ xa") || t.includes("xe điều khiển");
  if (it.includes("massage")) return t.includes("massage") || t.includes("mát xa");
  return false;
}

const PRACTICAL_CATEGORIES_SET = new Set([
  "văn phòng & đời sống",
  "công nghệ & âm thanh",
  "công nghệ & phụ kiện",
  "công nghệ & thể thao",
  "sức khỏe & gia đình",
  "quà tân gia & gia dụng",
  "thời trang nam",
  "thời trang nữ",
  "phụ kiện nam",
  "đồ dùng & phụ kiện bé",
  "học tập & mỹ thuật",
  "du lịch & đời sống",
  "cắm trại & dã ngoại",
  "trồng cây & làm vườn",
  "sổ tay & bullet journal",
]);

const EX_BLOCKED_WORDS = [
  "nhẫn đôi",
  "hoa hồng sáp",
  "socola valentine",
  "tình nhân",
  "vợ yêu",
  "chồng yêu",
];

const MALE_BLOCKED_CATS = new Set([
  "quà 20/10 & 8/3",
  "mỹ phẩm & làm đẹp",
  "trang sức & phụ kiện nữ",
  "nước hoa & làm đẹp",
  "thời trang nữ",
  "thời trang & quà mẹ",
  "gấu bông & quà cute",
  "nến thơm & thư giãn",
  "chăm sóc sức khỏe",
  "hoa & quà lãng mạn",
  "đồ chơi bé gái & búp bê",
]);

const MALE_BLOCKED_WORDS = [
  "bạn gái", "cho nữ", "phụ nữ", "phái đẹp", "tặng mẹ", "cô giáo",
  "20/10", "8/3", "son môi", "son kem", "son dưỡng", "son lì",
  "phấn mắt", "trang điểm", "dây chuyền nữ", "lắc tay", "bông tai",
  "hoa tai", "khuyên tai", "kẹp tóc", "cài tóc", "bờm tóc", "cài áo",
  "khăn lụa", "túi xách nữ", "túi tote nữ", "ví nữ", "nước hoa nữ", "váy", "đầm",
  "gấu bông", "hoa sáp", "chườm bụng", "bé gái", "mỹ phẩm",
  "cho bé", "trẻ em", "mầm non",
  "disney princess", "công chúa", "barbie", "elsa", "búp bê",
  "vườn hoa", "hoa hồng", "hoa tulip", "hoa lily", "lối hoa", "biển hoa",
  "cánh đồng hoa", "hoa cỏ", "hoa khô", "hoa len", "bình hoa", "hoa hướng dương",
  "thiệp giấy xoắn", "thiệp sinh nhật",
  "tố nữ", "tiệc trà", "móc len", "đan len", "thêu tay",
];

const MOTHER_BLOCKED_CATS = new Set([
  "gấu bông & quà cute", "gaming & công nghệ", "quà valentine & kỷ niệm",
  "phụ kiện nam", "đồng hồ & phụ kiện nam", "nước hoa nam", "chăm sóc nam giới",
  "thời trang nam", "công nghệ & âm thanh", "quà tốt nghiệp", "đồ chơi bé gái & búp bê",
]);

const MOTHER_BLOCKED_WORDS = [
  "bạn trai", "valentine", "nhẫn đôi", "gấu bông", "gaming",
  "cạo râu", "kẹp tóc", "chườm bụng kinh", "cho bé", "trẻ em",
];

const FATHER_BLOCKED_CATS = new Set([
  "quà 20/10 & 8/3", "hoa & quà lãng mạn", "mỹ phẩm & làm đẹp",
  "trang sức & phụ kiện nữ", "nước hoa & làm đẹp", "thời trang nữ",
  "gấu bông & quà cute", "nến thơm & thư giãn", "quà valentine & kỷ niệm",
  "gaming & công nghệ", "quà tốt nghiệp", "chăm sóc sức khỏe",
]);

const FATHER_BLOCKED_WORDS = [
  "bạn gái", "cho nữ", "phụ nữ", "son môi", "túi xách nữ", "túi tote nữ", "ví nữ",
  "kẹp tóc", "cho bé", "trẻ em", "búp bê",
];

const FORMAL_BLOCKED_CATS = new Set([
  "gấu bông & quà cute", "quà valentine & kỷ niệm", "gaming & công nghệ",
  "chăm sóc nam giới", "chăm sóc sức khỏe", "đồ chơi bé gái & búp bê",
]);

// Tiền xử lý goals 1 LẦN DUY NHẤT trước vòng lặp ~3.800 sản phẩm -> tốc độ lọc giảm từ ~120ms xuống < 10ms!
function prepareGoalsForEvaluation(goals = null, cleanItems = [], searchQueries = []) {
  const occasionCode = goals?.occasionCode || "";
  const recipientCode = goals?.recipientCode || "";
  const effectiveGender = goals?.effectiveGender || "";
  const isHalloween = occasionCode === "halloween";
  const isKidsTarget =
    recipientCode === "child_girl" ||
    recipientCode === "child_boy" ||
    recipientCode === "kids";
  const isTeenOrYounger =
    recipientCode === "teen_boy" ||
    recipientCode === "teen_girl" ||
    recipientCode === "younger_brother" ||
    recipientCode === "younger_sister";

  const minPriceAllowed = isHalloween ? 15000 : isKidsTarget ? 22000 : 30000;
  const hasBudget = Boolean(goals?.minPrice || goals?.maxPrice);
  const minP = goals?.minPrice || 0;
  const maxP = goals?.maxPrice || Infinity;
  const budgetHardMin = hasBudget ? minP * 0.55 : 0;
  const budgetHardMax = hasBudget ? maxP * 1.15 : Infinity;

  const interestCatSet = new Set(goals?.interestCategories || []);
  const interestUnblockList = (goals?.interestUnblockWords || [])
    .map((u) => normalizeKeyword(u))
    .filter(Boolean);
  const interestUnblockSet = new Set(interestUnblockList);
  const hasUserInterest = interestCatSet.size > 0;

  const isUnblocked = (wordNorm) => {
    if (interestUnblockSet.size === 0) return false;
    if (interestUnblockSet.has(wordNorm)) return true;
    for (let i = 0; i < interestUnblockList.length; i++) {
      const u = interestUnblockList[i];
      if (wordNorm.includes(u) || u.includes(wordNorm)) return true;
    }
    return false;
  };

  const filterWords = (words) =>
    interestUnblockList.length === 0 ? words : words.filter((w) => !isUnblocked(w));

  const explicitItems = Array.isArray(goals?.explicitItems)
    ? goals.explicitItems.map((t) => normalizeKeyword(t)).filter(Boolean)
    : [];
  const hasExplicit = explicitItems.length > 0;

  const forbiddenTerms = Array.isArray(goals?.forbiddenTerms)
    ? filterWords(goals.forbiddenTerms.map((t) => normalizeKeyword(t)).filter(Boolean))
    : [];

  const goalItems = Array.isArray(goals?.goalItems)
    ? goals.goalItems.map((t) => normalizeKeyword(t)).filter((t) => !isGenericStopword(t))
    : [];
  const normCleanItems = Array.isArray(cleanItems)
    ? cleanItems.map((t) => normalizeKeyword(t)).filter((t) => !isGenericStopword(t))
    : [];
  const allTargetItems = Array.from(new Set([...normCleanItems, ...goalItems]));

  const normGoalCategories = Array.isArray(goals?.goalCategories)
    ? goals.goalCategories.map((c) => normalizeKeyword(c)).filter(Boolean)
    : [];
  const goalCatRankMap = new Map();
  normGoalCategories.forEach((c, idx) => {
    if (!goalCatRankMap.has(c)) goalCatRankMap.set(c, idx);
  });

  const normSearchQueries = Array.isArray(searchQueries)
    ? searchQueries.map((sq) => normalizeKeyword(sq)).filter(Boolean)
    : [];
  const normInterestItems = Array.isArray(goals?.interestItems)
    ? goals.interestItems.map((t) => normalizeKeyword(t)).filter(Boolean)
    : [];
  const normOccasionKeywords = Array.isArray(goals?.occasionKeywords)
    ? goals.occasionKeywords.map((t) => normalizeKeyword(t)).filter(Boolean)
    : [];
  const normRecipientKeywords = Array.isArray(goals?.recipientKeywords)
    ? goals.recipientKeywords.map((t) => normalizeKeyword(t)).filter(Boolean)
    : [];

  const matchedInterestKeys = goals?.matchedInterestKeys || [];
  const allowAdultModelsBase =
    occasionCode === "boys_day" ||
    matchedInterestKeys.includes("gaming") ||
    matchedInterestKeys.includes("art_diy") ||
    matchedInterestKeys.includes("handmade") ||
    matchedInterestKeys.includes("cinema_anime") ||
    matchedInterestKeys.includes("boardgame_puzzle");

  // Chuẩn bị sẵn danh sách chặn theo recipient (đã lọc sẵn các từ được mở khóa bởi sở thích!)
  const segmentRule = SEGMENT_ISOLATION[recipientCode] || null;
  const segmentBlockedWords = segmentRule ? filterWords(segmentRule.blockedWords) : null;

  let femaleBlockedCats = null;
  let femaleBlockedWords = null;
  if (
    recipientCode === "female_partner" ||
    recipientCode === "female_peer" ||
    recipientCode === "older_sister"
  ) {
    femaleBlockedCats = new Set([
      "phụ kiện nam",
      "đồng hồ & phụ kiện nam",
      "nước hoa nam",
      "chăm sóc nam giới",
      "thời trang nam",
      ...(occasionCode === "christmas" ? [] : ["thời trang & quà mẹ"]),
      ...(occasionCode === "tet" ? [] : ["quà sức khỏe cao cấp", "sức khỏe & gia đình", "gia dụng & trà đạo"]),
      "quà tân gia & gia dụng",
      "quà khai trương & phong thủy",
    ]);
    femaleBlockedWords = filterWords([
      "bạn trai", "cho nam", "nam giới", "phái mạnh", "ví nam", "ví da nam",
      "bóp nam", "thắt lưng nam", "đồng hồ nam", "nước hoa nam", "áo polo",
      "cạo râu", "cà vạt", "trung niên", "cao tuổi", "người già", "máy đo huyết áp",
      "cho bé", "trẻ em", "bé gái", "bé trai",
      ...(occasionCode === "tet" ? [] : ["yến sào", "yến chưng", "hồng sâm", "bát đĩa", "ấm chén"]),
      ...(occasionCode === "christmas" ? [] : ["tặng mẹ"]),
    ]);
  }

  const isMaleStandard =
    !segmentRule &&
    recipientCode !== "ex_partner" &&
    occasionCode !== "apology_ex" &&
    !femaleBlockedCats &&
    !isKidsTarget &&
    recipientCode !== "father" &&
    recipientCode !== "senior_male" &&
    (recipientCode === "male_partner" ||
      recipientCode === "male_peer" ||
      recipientCode === "older_brother" ||
      recipientCode === "younger_brother" ||
      effectiveGender === "Nam");

  const maleBlockedWords = isMaleStandard ? filterWords(MALE_BLOCKED_WORDS) : null;
  const motherBlockedWords = recipientCode === "mother" ? filterWords(MOTHER_BLOCKED_WORDS) : null;
  const fatherBlockedWords =
    recipientCode === "father" || recipientCode === "parents"
      ? filterWords(FATHER_BLOCKED_WORDS)
      : null;

  const targetDesc = [];
  if (goals?.recipientLabel) targetDesc.push(`tặng ${goals.recipientLabel.toLowerCase()}`);
  if (goals?.occasionLabel) targetDesc.push(`dịp ${goals.occasionLabel}`);
  const contextPhrase = targetDesc.length > 0 ? targetDesc.join(" ") : "nhu cầu của bạn";

  return {
    goals,
    occasionCode,
    recipientCode,
    isHalloween,
    isKidsTarget,
    isTeenOrYounger,
    minPriceAllowed,
    hasBudget,
    minP,
    maxP,
    budgetHardMin,
    budgetHardMax,
    interestCatSet,
    hasUserInterest,
    requestedSpecies: Array.isArray(goals?.requestedSpecies) ? goals.requestedSpecies : [],
    requestedInstruments: Array.isArray(goals?.requestedInstruments) ? goals.requestedInstruments : [],
    isInstrumentQuery: matchedInterestKeys.includes("instruments"),
    alsoMusicQuery: matchedInterestKeys.includes("music"),
    culturalOrigin: goals?.culturalOrigin || null,
    baseAllowLampOrGaming: Boolean(goals?.allowLampOrGaming),
    allowAdultModelsBase,
    hasExplicit,
    explicitItems,
    forbiddenTerms,
    allTargetItems,
    normGoalCategories,
    goalCatRankMap,
    normSearchQueries,
    normInterestItems,
    normOccasionKeywords,
    normRecipientKeywords,
    segmentRule,
    segmentBlockedWords,
    femaleBlockedCats,
    femaleBlockedWords,
    isMaleStandard,
    maleBlockedWords,
    motherBlockedWords,
    fatherBlockedWords,
    isFormalRecipient:
      recipientCode === "teacher" ||
      recipientCode === "female_teacher" ||
      recipientCode === "boss",
    refineMode: goals?.refineMode || "",
    contextPhrase,
  };
}

const FAIL_RESULT = { suitable: false, valid: false };

function evaluateProductPrepared(row, p) {
  if (!row || !row.name || !row.image) return FAIL_RESULT;

  // O(1) kiểm tra giá & ngân sách ngay lập tức trước mọi thao tác chuỗi
  const priceNum = row._priceNum ?? Number(row.price);
  if (!Number.isFinite(priceNum) || priceNum < p.minPriceAllowed) return FAIL_RESULT;
  if (p.hasBudget && (priceNum > p.budgetHardMax || priceNum < p.budgetHardMin)) {
    return FAIL_RESULT;
  }

  // Trụ cột 1: ĐÚNG QUÀ
  const classified =
    row._classified || classifyGiftProductByTitle(row.name, priceNum, row.category);
  if (!classified.valid) return FAIL_RESULT;

  const effectiveCategory = classified.category || row.category;
  const nameLower = row._nameNorm || normalizeKeyword(row.name);
  const kwLower = row._kwNorm || normalizeKeyword(row.search_keyword || classified.tags || "");
  const catLower = row._catNorm || normalizeKeyword(effectiveCategory);

  const hasRequestedSpecies = p.requestedSpecies && p.requestedSpecies.length > 0;
  const speciesEval = hasRequestedSpecies
    ? evaluateAnimalSpeciesMatch(nameLower, p.requestedSpecies)
    : { matched: false, excluded: false, softPenalty: 0, matchedLabel: "" };

  if (hasRequestedSpecies) {
    if (speciesEval.excluded) return FAIL_RESULT;
    // Khi người dùng đã chọn rõ loài thú (vd: thích mèo / thích hamster), tuyệt đối không gợi ý đồ thú cưng loài khác trong nhóm Thú Cưng!
    if (catLower === "thú cưng & pet lovers" && !speciesEval.matched) {
      return FAIL_RESULT;
    }
  }

  const instrumentEval = p.isInstrumentQuery
    ? evaluateInstrumentMatch(nameLower, p.requestedInstruments, p.isInstrumentQuery, p.alsoMusicQuery)
    : { matched: false, exactSub: false, excluded: false };

  if (p.isInstrumentQuery) {
    if (instrumentEval.excluded) return FAIL_RESULT;
    if (catLower === "âm nhạc & nhạc cụ" && !instrumentEval.matched && !p.alsoMusicQuery) {
      return FAIL_RESULT;
    }
  }

  const isInterestCategory = p.hasUserInterest && p.interestCatSet.has(catLower);
  const allowLampOrGaming =
    p.baseAllowLampOrGaming || isInterestCategory || speciesEval.matched || instrumentEval.matched;

  if (!allowLampOrGaming && !p.isHalloween) {
    if (
      catLower === "đèn decor & gaming" ||
      catLower === "gaming & công nghệ" ||
      nameLower.includes("đèn ngủ") ||
      nameLower.includes("đèn bàn") ||
      nameLower.includes("đèn led") ||
      nameLower.includes("minecraft") ||
      nameLower.includes("blindbox")
    ) {
      return FAIL_RESULT;
    }
  }

  if (
    !p.isKidsTarget &&
    !p.isTeenOrYounger &&
    p.occasionCode !== "childrens_day" &&
    !p.hasExplicit
  ) {
    if (
      catLower === "đồ chơi bé gái & búp bê" ||
      catLower === "đồ dùng & phụ kiện bé" ||
      catLower === "sách & truyện thiếu nhi" ||
      (catLower === "học tập & mỹ thuật" && !isInterestCategory && p.occasionCode !== "easter") ||
      (catLower === "đồ chơi & mô hình" && !isInterestCategory && !p.allowAdultModelsBase)
    ) {
      return FAIL_RESULT;
    }
  }

  for (let i = 0; i < p.forbiddenTerms.length; i++) {
    if (nameLower.includes(p.forbiddenTerms[i])) return FAIL_RESULT;
  }

  // Trụ cột 2: ĐÚNG NGƯỜI (dùng tập chặn đã tiền xử lý)
  const isHolidayThematicCat =
    (p.occasionCode === "christmas" && catLower === "quà giáng sinh & lưu niệm") ||
    (p.occasionCode === "easter" && catLower === "quà phục sinh & lễ hội") ||
    (p.occasionCode === "halloween" && catLower === "quà halloween & hóa trang");

  if (p.segmentRule && !p.hasExplicit && !isHolidayThematicCat) {
    if (p.segmentRule.blockedCategories.has(catLower) && !isInterestCategory) {
      return FAIL_RESULT;
    }
    const bw = p.segmentBlockedWords;
    for (let i = 0; i < bw.length; i++) {
      if (nameLower.includes(bw[i])) return FAIL_RESULT;
    }
  } else if (p.recipientCode === "ex_partner" || p.occasionCode === "apology_ex") {
    if (catLower === "quà valentine & kỷ niệm" || catLower === "hoa & quà lãng mạn") {
      return FAIL_RESULT;
    }
    for (let i = 0; i < EX_BLOCKED_WORDS.length; i++) {
      if (nameLower.includes(EX_BLOCKED_WORDS[i])) return FAIL_RESULT;
    }
  } else if (p.femaleBlockedCats && !isHolidayThematicCat) {
    if (p.femaleBlockedCats.has(catLower) && !p.hasExplicit && !isInterestCategory && !speciesEval.matched) {
      return FAIL_RESULT;
    }
    const isCuteAnimalMatch =
      speciesEval.matched &&
      (catLower === "gấu bông & quà cute" || catLower === "thú cưng & pet lovers");
    const bw = p.femaleBlockedWords;
    for (let i = 0; i < bw.length; i++) {
      if (
        isCuteAnimalMatch &&
        (bw[i] === "cho bé" || bw[i] === "trẻ em" || bw[i] === "bé gái" || bw[i] === "bé trai")
      ) {
        continue;
      }
      if (nameLower.includes(bw[i])) return FAIL_RESULT;
    }
  } else if (p.isMaleStandard && !isHolidayThematicCat) {
    if (MALE_BLOCKED_CATS.has(catLower) && !p.hasExplicit && !isInterestCategory && !speciesEval.matched) {
      return FAIL_RESULT;
    }
    const bw = p.maleBlockedWords;
    for (let i = 0; i < bw.length; i++) {
      if (nameLower.includes(bw[i])) return FAIL_RESULT;
    }
  }

  if (p.motherBlockedWords && !isHolidayThematicCat) {
    if (MOTHER_BLOCKED_CATS.has(catLower) && !p.hasExplicit && !isInterestCategory) {
      return FAIL_RESULT;
    }
    const bw = p.motherBlockedWords;
    for (let i = 0; i < bw.length; i++) {
      if (nameLower.includes(bw[i])) return FAIL_RESULT;
    }
  } else if (p.fatherBlockedWords && !isHolidayThematicCat) {
    if (FATHER_BLOCKED_CATS.has(catLower) && !p.hasExplicit && !isInterestCategory) {
      return FAIL_RESULT;
    }
    const bw = p.fatherBlockedWords;
    for (let i = 0; i < bw.length; i++) {
      if (nameLower.includes(bw[i])) return FAIL_RESULT;
    }
  } else if (p.isFormalRecipient && !isHolidayThematicCat) {
    if (FORMAL_BLOCKED_CATS.has(catLower) && !p.hasExplicit && !isInterestCategory) {
      return FAIL_RESULT;
    }
  }

  // Trụ cột 3: ĐÚNG DỊP
  if (p.occasionCode !== "easter") {
    if (nameLower.includes("phục sinh") || nameLower.includes("easter")) return FAIL_RESULT;
  }

  if (!p.isHalloween) {
    if (
      catLower === "quà halloween & hóa trang" ||
      nameLower.includes("halloween") ||
      nameLower.includes("hóa trang")
    ) {
      return FAIL_RESULT;
    }
  } else {
    const isThematic =
      catLower === "quà halloween & hóa trang" ||
      nameLower.includes("halloween") ||
      nameLower.includes("bí ngô") ||
      nameLower.includes("phù thủy") ||
      nameLower.includes("hóa trang") ||
      nameLower.includes("mặt nạ") ||
      nameLower.includes("áo choàng") ||
      nameLower.includes("trolli") ||
      nameLower.includes("kẹo mắt") ||
      nameLower.includes("kẹo halloween");
    if (!isThematic) return FAIL_RESULT;
  }

  if (p.occasionCode !== "christmas") {
    if (
      catLower === "quà giáng sinh & lưu niệm" ||
      nameLower.includes("giáng sinh") ||
      nameLower.includes("noel") ||
      nameLower.includes("quả cầu tuyết")
    ) {
      return FAIL_RESULT;
    }
  }

  if (p.occasionCode !== "graduation") {
    if (catLower === "quà tốt nghiệp" || nameLower.includes("tốt nghiệp") || nameLower.includes("cử nhân")) {
      return FAIL_RESULT;
    }
  }

  if (p.occasionCode !== "childrens_day") {
    if (nameLower.includes("trung thu") || nameLower.includes("lồng đèn")) return FAIL_RESULT;
  }

  if (p.occasionCode !== "20/11" && p.recipientCode !== "teacher" && p.recipientCode !== "female_teacher") {
    if (
      (nameLower.includes("20/11") || nameLower.includes("20.11") || nameLower.includes("thầy cô") || nameLower.includes("cô giáo")) &&
      !nameLower.includes("20/10") &&
      !nameLower.includes("8/3")
    ) {
      return FAIL_RESULT;
    }
  }

  if (p.occasionCode !== "valentine" && p.occasionCode !== "anniversary") {
    if (
      nameLower.includes("valentine") &&
      !nameLower.includes("sinh nhật") &&
      !nameLower.includes("20/10") &&
      !nameLower.includes("8/3")
    ) {
      return FAIL_RESULT;
    }
  }

  // Tính điểm độ khớp (Relevance Score)
  let relevance = 50;
  let matchedExplicit = false;

  if (p.hasExplicit) {
    for (let i = 0; i < p.explicitItems.length; i++) {
      const expItem = p.explicitItems[i];
      if (matchesItemKeyword(nameLower, expItem, true)) {
        relevance += 80;
        matchedExplicit = true;
      } else if (matchesItemKeyword(kwLower, expItem, true)) {
        relevance += 42;
        matchedExplicit = true;
      }
    }
    if (!matchedExplicit) return FAIL_RESULT;
  }

  let catRank = p.goalCatRankMap.has(catLower) ? p.goalCatRankMap.get(catLower) : -1;
  if (catRank === -1 && p.normGoalCategories.length > 0) {
    for (let i = 0; i < p.normGoalCategories.length; i++) {
      const c = p.normGoalCategories[i];
      if (catLower.includes(c) || c.includes(catLower)) {
        catRank = i;
        break;
      }
    }
  }
  const isGoalCategory = catRank >= 0;

  let matchedTargetItem = false;
  for (let i = 0; i < p.allTargetItems.length; i++) {
    const item = p.allTargetItems[i];
    if (matchesItemKeyword(nameLower, item, true)) {
      relevance += 30;
      matchedTargetItem = true;
    } else if (matchesItemKeyword(kwLower, item, true)) {
      relevance += 12;
      matchedTargetItem = true;
    }
  }

  if (isGoalCategory) {
    relevance += Math.max(26, 50 - catRank * 4);
  } else if (
    p.normGoalCategories.length > 0 &&
    !matchedExplicit &&
    !matchedTargetItem &&
    !isInterestCategory &&
    !isHolidayThematicCat &&
    !speciesEval.matched
  ) {
    return FAIL_RESULT;
  }

  if (speciesEval.matched) {
    relevance += 115 - speciesEval.softPenalty;
  } else if (hasRequestedSpecies) {
    relevance -= 65;
  }

  if (instrumentEval.matched) {
    relevance += 120 + (instrumentEval.exactSub ? 60 : 0);
  } else if (p.isInstrumentQuery) {
    relevance -= 70;
  }

  const culturalEval = p.culturalOrigin
    ? evaluateCulturalMatch(row, nameLower, p.culturalOrigin)
    : { matched: false, bonus: 0 };

  if (culturalEval.matched) {
    relevance += culturalEval.bonus;
  }

  if (isInterestCategory) relevance += 55;
  if (p.hasUserInterest && p.normInterestItems.length > 0) {
    for (let i = 0; i < p.normInterestItems.length; i++) {
      if (matchesItemKeyword(nameLower, p.normInterestItems[i], true)) {
        relevance += 28;
        break;
      }
    }
  }
  if (isHolidayThematicCat) relevance += 48;

  if (p.refineMode === "practical") {
    if (PRACTICAL_CATEGORIES_SET.has(catLower)) relevance += 34;
  } else if (p.refineMode === "giftbox") {
    if (
      nameLower.includes("hộp quà") ||
      nameLower.includes("set quà") ||
      nameLower.includes("bộ quà") ||
      nameLower.includes("kèm hộp") ||
      nameLower.includes("tặng thiệp") ||
      nameLower.includes("combo")
    ) {
      relevance += 45;
    }
  }

  const popScore = row._popularity || 0;
  if (popScore > 0) {
    relevance += Math.min(12, Math.round(Math.log2(1 + popScore) * 3));
  }

  for (let i = 0; i < p.normOccasionKeywords.length; i++) {
    if (nameLower.includes(p.normOccasionKeywords[i])) relevance += 14;
  }
  for (let i = 0; i < p.normRecipientKeywords.length; i++) {
    if (nameLower.includes(p.normRecipientKeywords[i])) relevance += 16;
  }
  for (let i = 0; i < p.normSearchQueries.length; i++) {
    if (nameLower.includes(p.normSearchQueries[i])) relevance += 20;
  }

  if (p.hasBudget) {
    if (priceNum >= p.minP && priceNum <= p.maxP) relevance += 28;
    else relevance -= 12;
  } else if (p.isKidsTarget) {
    if (priceNum >= 50000 && priceNum <= 650000) relevance += 18;
    else if (priceNum > 1500000) relevance -= 16;
  } else {
    if (priceNum >= 95000 && priceNum <= 1200000) relevance += 16;
    else if (priceNum < 55000 || priceNum > 3000000) relevance -= 15;
  }

  const displayScore = Math.min(
    98,
    Math.max(78, Math.round(76 + Math.min(22, (relevance - 60) * 0.2)))
  );

  const reasonText = speciesEval.matched
    ? `Món quà chủ đề "${speciesEval.matchedLabel}" thuộc nhóm "${effectiveCategory}", rất hợp để ${p.contextPhrase}.`
    : instrumentEval.matched
      ? `Nhạc cụ & phụ kiện chơi đàn nổi bật trong nhóm "${effectiveCategory}", rất hợp để ${p.contextPhrase}.`
      : culturalEval.matched && p.culturalOrigin
        ? `Món quà ${p.culturalOrigin.reasonNote} (${effectiveCategory}), rất hợp để ${p.contextPhrase}.`
        : effectiveCategory && effectiveCategory !== "Product"
          ? `Món quà thuộc nhóm "${effectiveCategory}" nổi bật, rất hợp để ${p.contextPhrase}.`
          : `Lựa chọn quà tặng ý nghĩa, phù hợp để ${p.contextPhrase}.`;

  return {
    suitable: true,
    valid: true,
    category: effectiveCategory,
    score: displayScore,
    rawRelevance: relevance,
    displayScore,
    effectiveCategory,
    reasonText,
    matchedExplicit,
    matchesSpecies: speciesEval.matched,
    matchesInstrument: instrumentEval.matched,
    matchesCultural: culturalEval.matched,
  };
}

function evaluateProductForGoals(row, goals = null, cleanItems = [], searchQueries = []) {
  if (!row || !row.name || !row.image || !String(row.image).startsWith("http")) {
    return { suitable: false, valid: false, reason: "missing_image_or_name" };
  }
  const prepared = prepareGoalsForEvaluation(goals, cleanItems, searchQueries);
  return evaluateProductPrepared(row, prepared);
}

// =====================================================
// 7. IN-MEMORY PRE-INDEXED PRODUCT CATALOG (TỐC ĐỘ < 5ms!)
// =====================================================

let catalogItems = [];
let catalogLoadedAt = 0;
let catalogLoadingPromise = null;
let popularityByName = new Map();
const CATALOG_TTL_MS = 10 * 60 * 1000; // 10 phút

function bumpProductPopularity(productName, delta = 1) {
  const key = normalizeKeyword(productName);
  if (!key) return;
  const nextVal = (popularityByName.get(key) || 0) + delta;
  popularityByName.set(key, nextVal);
  for (const item of catalogItems) {
    if (item._nameNorm === key) {
      item._popularity = nextVal;
      break;
    }
  }
}

function indexRawRow(row) {
  const priceNum =
    typeof row.price === "number"
      ? row.price
      : parseFloat(String(row.price || "0")) || null;
  const nameNorm = normalizeKeyword(row.name);
  const classified = classifyGiftProductByTitle(row.name, priceNum, row.category);
  const effectiveCategory = classified.valid ? classified.category : row.category || "Product";
  const catNorm = normalizeKeyword(effectiveCategory);
  return {
    id: String(row.id),
    platform: row.platform || "Lazada",
    name: String(row.name || "").normalize("NFC").trim(),
    price: priceNum ? Math.round(priceNum) : null,
    currency: row.currency || "VND",
    image: normalizeImageUrl(row.image || ""),
    url: normalizeUrl(row.url || ""),
    condition_name: row.condition_name || row.condition || "New",
    category: effectiveCategory,
    location: row.location || "Vietnam",
    search_keyword: row.search_keyword || "",
    _priceNum: priceNum ? Math.round(priceNum) : null,
    _nameNorm: nameNorm,
    _kwNorm: normalizeKeyword(row.search_keyword || classified.tags || ""),
    _catNorm: catNorm,
    _classified: classified,
    _titleSig: getTitleSignature(row.name),
    _subType: getProductSubType(nameNorm, catNorm),
    _popularity: popularityByName.get(nameNorm) || 0,
  };
}

async function loadCatalogToMemory(force = false) {
  if (!force && catalogItems.length > 0 && Date.now() - catalogLoadedAt < CATALOG_TTL_MS) {
    return catalogItems;
  }
  if (catalogLoadingPromise) {
    return catalogLoadingPromise;
  }

  catalogLoadingPromise = (async () => {
    const t0 = Date.now();
    try {
      const [[rows], [clickRows], [favRows]] = await Promise.all([
        pool.query(
          `SELECT id, platform, name, price, currency, image, url, condition_name, category, location, search_keyword
           FROM scraped_products
           WHERE image IS NOT NULL AND image != '' AND price IS NOT NULL AND price > 0`
        ),
        pool
          .query(
            `SELECT product_name, SUM(clicks) as total_clicks
             FROM product_recommendation_stats
             WHERE clicks > 0
             GROUP BY product_name`
          )
          .catch(() => [[]]),
        pool
          .query(
            `SELECT product_name, COUNT(*) as fav_count
             FROM user_favorites
             GROUP BY product_name`
          )
          .catch(() => [[]]),
      ]);

      const nextPop = new Map();
      for (const r of clickRows || []) {
        const k = normalizeKeyword(r.product_name);
        if (k) nextPop.set(k, (nextPop.get(k) || 0) + Number(r.total_clicks || 0));
      }
      for (const r of favRows || []) {
        const k = normalizeKeyword(r.product_name);
        if (k) nextPop.set(k, (nextPop.get(k) || 0) + Number(r.fav_count || 0) * 3);
      }
      popularityByName = nextPop;

      catalogItems = rows.map(indexRawRow).filter((r) => r._classified.valid && r.image.startsWith("http"));
      catalogLoadedAt = Date.now();
      console.log(
        `[Catalog RAM] Loaded & indexed ${catalogItems.length}/${rows.length} verified gift products (${nextPop.size} popularity signals) in ${Date.now() - t0}ms`
      );
      return catalogItems;
    } catch (err) {
      console.error("[Catalog RAM] Load failed:", err.message);
      return catalogItems;
    } finally {
      catalogLoadingPromise = null;
    }
  })();

  return catalogLoadingPromise;
}

function upsertCatalogMemory(products = []) {
  if (!Array.isArray(products) || products.length === 0) return;
  const existingKeys = new Set(catalogItems.map((p) => `${normalizeKeyword(p.platform)}|${p.url || p._nameNorm}`));
  for (const p of products) {
    const indexed = indexRawRow(p);
    if (!indexed._classified.valid || !indexed.image.startsWith("http")) continue;
    const key = `${normalizeKeyword(indexed.platform)}|${indexed.url || indexed._nameNorm}`;
    if (!existingKeys.has(key)) {
      catalogItems.push(indexed);
      existingKeys.add(key);
    }
  }
}

// =====================================================
// 8. DIVERSE & ANTI-REPETITION CATALOG SEARCH (CHẠY TRONG RAM ~3-8ms)
// =====================================================

async function queryFastDiverseProducts({
  items = [],
  searchQueries = [],
  goals = null,
  limit = 8,
  excludeIds = [],
  dislikedIds = [],
  variationSeed = null,
  sortBy = "relevance",
}) {
  const catalog = await loadCatalogToMemory();
  if (!catalog || catalog.length === 0) {
    return { products: [], totalMatched: 0 };
  }

  const cleanItems = (Array.isArray(items) ? items : [])
    .map((t) => normalizeKeyword(t))
    .filter((t) => !isGenericStopword(t));

  const excludeSet = new Set(
    (Array.isArray(excludeIds) ? excludeIds : []).map((id) => String(id))
  );
  const dislikedSet = new Set(
    (Array.isArray(dislikedIds) ? dislikedIds : []).map((id) => String(id))
  );

  // Jitter nhẹ có kiểm soát để mỗi lần tìm/làm mới mang lại kết hợp tươi mới thay vì lặp y hệt
  const seedBase = variationSeed ? Number(variationSeed) || Date.now() : Date.now();
  const pseudoRand = (str) => {
    let h = seedBase % 9973;
    for (let i = 0; i < str.length; i++) {
      h = (h * 31 + str.charCodeAt(i)) % 100003;
    }
    return (h % 1000) / 1000;
  };

  const prepared = prepareGoalsForEvaluation(goals, cleanItems, searchQueries);
  const scoredFresh = [];
  const scoredExcluded = [];

  for (let i = 0; i < catalog.length; i++) {
    const row = catalog[i];
    if (dislikedSet.size > 0 && dislikedSet.has(row.id)) continue;
    const evalRes = evaluateProductPrepared(row, prepared);
    if (!evalRes.suitable) continue;

    // Jitter ±7 điểm giúp các sản phẩm chất lượng tương đương luân phiên xuất hiện qua các lần tìm
    const jitter = (pseudoRand(row.id + row._titleSig) - 0.5) * 14;
    const entry = {
      row,
      score: evalRes.displayScore,
      reason: evalRes.reasonText,
      rawRelevance: evalRes.rawRelevance,
      sortScore: evalRes.rawRelevance + jitter,
      category: evalRes.effectiveCategory,
      subType: row._subType,
      titleSig: row._titleSig,
      matchesSpecies: Boolean(evalRes.matchesSpecies),
      matchesInstrument: Boolean(evalRes.matchesInstrument),
      matchesCultural: Boolean(evalRes.matchesCultural),
    };

    if (excludeSet.size > 0 && excludeSet.has(row.id)) {
      scoredExcluded.push(entry);
    } else {
      scoredFresh.push(entry);
    }
  }

  scoredFresh.sort((a, b) => b.sortScore - a.sortScore);
  scoredExcluded.sort((a, b) => b.sortScore - a.sortScore);

  const materializeEntry = (entry) => ({
    id: entry.row.id,
    name: entry.row.name,
    price: entry.row.price,
    currency: entry.row.currency,
    image: entry.row.image,
    url: entry.row.url,
    condition: entry.row.condition_name,
    shipping: "",
    shippingCurrency: "VND",
    location: entry.row.location,
    category: entry.category,
    score: entry.score,
    reason: entry.reason,
    platform: entry.row.platform,
    source: entry.row.platform,
  });

  const hasExplicit = Array.isArray(goals?.explicitItems) && goals.explicitItems.length > 0;
  const interestCatNormSet = prepared.interestCatSet;
  const isHolidayStrict = ["christmas", "easter", "halloween"].includes(goals?.occasionCode || "");
  const maxPerSubType = hasExplicit ? limit : 2;

  const getMaxForCategory = (cat) => {
    if (hasExplicit) return limit;
    const cn = normalizeKeyword(cat);
    if (interestCatNormSet.has(cn)) return Math.min(limit, 4);
    if (
      isHolidayStrict &&
      (cn === "quà giáng sinh & lưu niệm" ||
        cn === "quà phục sinh & lễ hội" ||
        cn === "quà halloween & hóa trang")
    ) {
      return Math.min(limit, 5);
    }
    return 2;
  };

  const pickDiverse = (poolList, targetCount, usedIds, usedSigs, catCounts, subCounts) => {
    const picked = [];

    // Nếu người dùng nêu rõ loài thú (vd: thích mèo, chó corgi, chuột hamster, vịt, gà, thỏ, capybara, cá cảnh...)
    // -> Ưu tiên tuyệt đối các sản phẩm ĐÚNG LOÀI và đa dạng tối đa kiểu quà (1 đèn ngủ + 1 cốc sứ + 1 gấu bông + 1 móc khóa + 1 đồ chơi...)
    if (prepared.requestedSpecies && prepared.requestedSpecies.length > 0) {
      const speciesPool = poolList.filter((item) => item.matchesSpecies);
      for (const maxSub of [1, 2, targetCount]) {
        if (picked.length >= targetCount) break;
        for (let i = 0; i < speciesPool.length; i++) {
          if (picked.length >= targetCount) break;
          const cand = speciesPool[i];
          if (usedIds.has(cand.row.id) || (cand.titleSig && usedSigs.has(cand.titleSig))) continue;
          if ((subCounts.get(cand.subType) || 0) >= maxSub) continue;
          picked.push(materializeEntry(cand));
          usedIds.add(cand.row.id);
          if (cand.titleSig) usedSigs.add(cand.titleSig);
          catCounts.set(cand.category, (catCounts.get(cand.category) || 0) + 1);
          subCounts.set(cand.subType, (subCounts.get(cand.subType) || 0) + 1);
        }
      }
      if (picked.length >= targetCount) return picked;
    }

    // Nếu người dùng nêu rõ sở thích chơi đàn / nhạc cụ -> Ưu tiên tuyệt đối nhạc cụ thật, đa dạng kiểu đàn (Guitar, Ukulele, Kalimba, Piano/Organ, Harmonica, Phụ kiện đàn...)
    if (prepared.isInstrumentQuery) {
      const instPool = poolList.filter((item) => item.matchesInstrument);
      for (const maxSub of [1, 2, targetCount]) {
        if (picked.length >= targetCount) break;
        for (let i = 0; i < instPool.length; i++) {
          if (picked.length >= targetCount) break;
          const cand = instPool[i];
          if (usedIds.has(cand.row.id) || (cand.titleSig && usedSigs.has(cand.titleSig))) continue;
          if ((subCounts.get(cand.subType) || 0) >= maxSub) continue;
          picked.push(materializeEntry(cand));
          usedIds.add(cand.row.id);
          if (cand.titleSig) usedSigs.add(cand.titleSig);
          catCounts.set(cand.category, (catCounts.get(cand.category) || 0) + 1);
          subCounts.set(cand.subType, (subCounts.get(cand.subType) || 0) + 1);
        }
      }
      if (picked.length >= targetCount) return picked;
    }

    // Nếu người dùng nêu rõ nguồn gốc văn hóa / dân tộc / quốc tịch / nơi ở (vd: bạn người Tày, người Nhật/Hàn, người nước ngoài, miền Bắc/Nam...)
    // và không có override loài thú/nhạc cụ riêng -> ưu tiên các món quà đậm nét văn hóa/vùng miền, đa dạng kiểu quà!
    if (
      prepared.culturalOrigin &&
      (!prepared.requestedSpecies || prepared.requestedSpecies.length === 0) &&
      !prepared.isInstrumentQuery
    ) {
      const culturalPool = poolList.filter((item) => item.matchesCultural);
      for (const maxSub of [1, 2]) {
        if (picked.length >= targetCount) break;
        for (let i = 0; i < culturalPool.length; i++) {
          if (picked.length >= targetCount) break;
          const cand = culturalPool[i];
          if (usedIds.has(cand.row.id) || (cand.titleSig && usedSigs.has(cand.titleSig))) continue;
          if ((subCounts.get(cand.subType) || 0) >= maxSub) continue;
          picked.push(materializeEntry(cand));
          usedIds.add(cand.row.id);
          if (cand.titleSig) usedSigs.add(cand.titleSig);
          catCounts.set(cand.category, (catCounts.get(cand.category) || 0) + 1);
          subCounts.set(cand.subType, (subCounts.get(cand.subType) || 0) + 1);
        }
      }
      if (picked.length >= targetCount) return picked;
    }

    const buckets = new Map();
    for (let i = 0; i < poolList.length; i++) {
      const item = poolList[i];
      if (usedIds.has(item.row.id) || (item.titleSig && usedSigs.has(item.titleSig))) continue;
      if (!buckets.has(item.category)) buckets.set(item.category, []);
      buckets.get(item.category).push(item);
    }

    const priorityTake = (catPredicate, maxTake, orderedNormCats = null) => {
      let taken = 0;
      const matchingCats = [];
      for (const cat of buckets.keys()) {
        if (catPredicate(normalizeKeyword(cat))) matchingCats.push(cat);
      }
      if (Array.isArray(orderedNormCats) && orderedNormCats.length > 0) {
        const orderIdx = new Map(orderedNormCats.map((c, idx) => [c, idx]));
        matchingCats.sort(
          (a, b) =>
            (orderIdx.has(normalizeKeyword(a)) ? orderIdx.get(normalizeKeyword(a)) : 999) -
            (orderIdx.has(normalizeKeyword(b)) ? orderIdx.get(normalizeKeyword(b)) : 999)
        );
      }
      // Round-robin: mỗi lượt lấy 1 sản phẩm từ mỗi nhóm sở thích khớp để kết hợp đa sở thích cân bằng!
      let progress = true;
      while (picked.length < targetCount && taken < maxTake && progress) {
        progress = false;
        for (const cat of matchingCats) {
          if (picked.length >= targetCount || taken >= maxTake) break;
          if ((catCounts.get(cat) || 0) >= getMaxForCategory(cat)) continue;
          const bucket = buckets.get(cat);
          while (bucket && bucket.length > 0) {
            const cand = bucket.shift();
            if (usedIds.has(cand.row.id) || (cand.titleSig && usedSigs.has(cand.titleSig))) continue;
            if ((subCounts.get(cand.subType) || 0) >= maxPerSubType) continue;
            picked.push(materializeEntry(cand));
            usedIds.add(cand.row.id);
            if (cand.titleSig) usedSigs.add(cand.titleSig);
            catCounts.set(cat, (catCounts.get(cat) || 0) + 1);
            subCounts.set(cand.subType, (subCounts.get(cand.subType) || 0) + 1);
            taken++;
            progress = true;
            break;
          }
        }
      }
    };

    if (interestCatNormSet.size > 0) {
      priorityTake(
        (cn) => interestCatNormSet.has(cn),
        Math.min(Math.max(4, interestCatNormSet.size * 2), Math.ceil(targetCount * 0.7)),
        goals?.interestCategories || []
      );
    }
    if (isHolidayStrict) {
      priorityTake(
        (cn) =>
          cn === "quà giáng sinh & lưu niệm" ||
          cn === "quà phục sinh & lễ hội" ||
          cn === "quà halloween & hóa trang",
        Math.min(5, Math.ceil(targetCount * 0.65))
      );
    }

    let madeProgress = true;
    while (picked.length < targetCount && madeProgress) {
      madeProgress = false;
      for (const [cat, bucket] of buckets.entries()) {
        if (picked.length >= targetCount) break;
        if ((catCounts.get(cat) || 0) >= getMaxForCategory(cat)) continue;

        while (bucket.length > 0) {
          const cand = bucket.shift();
          if (usedIds.has(cand.row.id) || (cand.titleSig && usedSigs.has(cand.titleSig))) {
            continue;
          }
          if ((subCounts.get(cand.subType) || 0) >= maxPerSubType) {
            continue;
          }
          picked.push(materializeEntry(cand));
          usedIds.add(cand.row.id);
          if (cand.titleSig) usedSigs.add(cand.titleSig);
          catCounts.set(cat, (catCounts.get(cat) || 0) + 1);
          subCounts.set(cand.subType, (subCounts.get(cand.subType) || 0) + 1);
          madeProgress = true;
          break;
        }
      }
    }

    if (picked.length < targetCount) {
      for (let i = 0; i < poolList.length; i++) {
        if (picked.length >= targetCount) break;
        const item = poolList[i];
        if (usedIds.has(item.row.id) || (item.titleSig && usedSigs.has(item.titleSig))) continue;
        picked.push(materializeEntry(item));
        usedIds.add(item.row.id);
        if (item.titleSig) usedSigs.add(item.titleSig);
      }
    }

    return picked;
  };

  const usedIds = new Set();
  const usedSigs = new Set();
  const catCounts = new Map();
  const subCounts = new Map();

  const selected = pickDiverse(scoredFresh, limit, usedIds, usedSigs, catCounts, subCounts);

  // Nếu người dùng đã bấm "Gợi ý khác" nhiều lần làm cạn pool fresh, bổ sung thêm từ pool cũ để luôn đủ số lượng
  if (selected.length < limit && scoredExcluded.length > 0) {
    const extra = pickDiverse(
      scoredExcluded,
      limit - selected.length,
      usedIds,
      usedSigs,
      catCounts,
      subCounts
    );
    selected.push(...extra);
  }

  if (sortBy === "price_asc") {
    selected.sort((a, b) => (a.price || 0) - (b.price || 0));
  } else if (sortBy === "price_desc") {
    selected.sort((a, b) => (b.price || 0) - (a.price || 0));
  }

  return {
    products: selected,
    totalMatched: scoredFresh.length + scoredExcluded.length,
  };
}

// =====================================================
// 9. FAST TIKI DIRECT JSON API SEARCH (KHÔNG DÙNG SELENIUM CHROME - CHỈ ~600ms!)
// =====================================================

async function fetchTikiProductsFast(query, limit = 10, timeoutMs = 2800) {
  if (!query) return [];
  const url = `https://tiki.vn/api/v2/products?limit=${limit}&q=${encodeURIComponent(query)}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
        Accept: "application/json",
      },
    });
    if (!res.ok) return [];
    const data = await res.json();
    const rawItems = Array.isArray(data?.data) ? data.data : [];
    const results = [];
    for (const item of rawItems) {
      if (!item || !item.name || !item.price || item.price < 22000) continue;
      let image = item.thumbnail_url || "";
      if (!image || !image.startsWith("http") || image.includes("placeholder")) continue;
      image = image.replace("/cache/280x280/", "/cache/450x450/");
      const productUrl = item.url_path
        ? `https://tiki.vn/${String(item.url_path).replace(/^\//, "")}`
        : "";
      if (!productUrl) continue;

      const classified = classifyGiftProductByTitle(item.name, item.price);
      if (!classified.valid) continue;

      results.push(
        normalizeProduct({
          id: createStableId("Tiki", productUrl, item.name),
          name: item.name,
          price: Number(item.price),
          currency: "VND",
          image,
          url: productUrl,
          condition: "New",
          category: classified.category,
          location: "Vietnam",
          platform: "Tiki",
          source: "Tiki",
          search_keyword: `${normalizeKeyword(query)} | ${classified.tags || ""}`,
        })
      );
    }
    return results;
  } catch (err) {
    console.warn(`[Fast Tiki] "${query}" skipped (${err.message})`);
    return [];
  } finally {
    clearTimeout(timer);
  }
}

async function fetchLiveMarketplaceParallel(queries = [], maxQueries = 2) {
  const uniqueQ = Array.from(
    new Set((queries || []).map((q) => normalizeKeyword(q)).filter(Boolean))
  ).slice(0, maxQueries);
  if (uniqueQ.length === 0) return [];

  const batches = await Promise.all(
    uniqueQ.map((q) => fetchTikiProductsFast(q, 10, 2800))
  );
  const flat = batches.flat();
  if (flat.length > 0) {
    upsertCatalogMemory(flat);
  }
  return flat;
}

// =====================================================
// 10. INSTANT SMART SUMMARY & KEYWORDS GENERATOR (0ms - KHÔNG CHỜ AI)
// =====================================================

function buildInstantAIOverview({ goals, age, budget, interests, items }) {
  const keywords = [
    goals.recipientLabel,
    goals.effectiveGender,
    goals.ageLabel || age,
    goals.occasionLabel,
    ...(Array.isArray(goals.interestLabels) ? goals.interestLabels : []),
    budget || (goals.maxPrice ? `Dưới ${Math.round(goals.maxPrice / 1000)}k` : goals.minPrice ? `Trên ${Math.round(goals.minPrice / 1000)}k` : ""),
    ...(Array.isArray(interests) ? interests : []),
  ]
    .filter(Boolean)
    .map((x) => String(x).trim());

  const uniqueKeywords = Array.from(new Set(keywords)).slice(0, 7);
  if (uniqueKeywords.length < 3) {
    uniqueKeywords.push("Đa dạng", "Đúng đối tượng", "Tinh tế");
  }

  const parts = [];
  if (goals.recipientLabel) parts.push(`cho ${goals.recipientLabel.toLowerCase()}`);
  if (Array.isArray(goals.interestLabels) && goals.interestLabels.length > 0) {
    parts.push(`có sở thích ${goals.interestLabels.join(", ")}`);
  }
  if (goals.occasionLabel) parts.push(`nhân dịp ${goals.occasionLabel}`);
  if (budget) {
    parts.push(`trong tầm giá ${budget}`);
  } else if (goals.minPrice && goals.maxPrice) {
    parts.push(`từ ${Math.round(goals.minPrice / 1000)}k đến ${Math.round(goals.maxPrice / 1000)}k`);
  } else if (goals.maxPrice) {
    parts.push(`dưới ${Math.round(goals.maxPrice / 1000)}k`);
  } else if (goals.minPrice) {
    parts.push(`từ ${Math.round(goals.minPrice / 1000)}k trở lên`);
  }

  const topIdeas = (items || goals.goalItems || []).slice(0, 4).join(", ");
  const summary =
    parts.length > 0
      ? `Đã lọc quà tặng phù hợp nhất ${parts.join(" ")} — ưu tiên đa dạng nhóm quà như ${topIdeas || "các lựa chọn nổi bật"} và loại bỏ những món không đúng độ tuổi/đối tượng.`
      : `Gợi ý đa dạng các nhóm quà nổi bật và thiết thực như ${topIdeas || "các món quà ý nghĩa"}.`;

  return {
    summary,
    items: (items || goals.goalItems || []).slice(0, 8),
    keywords: uniqueKeywords,
    searchQueries: (goals.goalSearchQueries || []).slice(0, 3),
    goals,
  };
}

module.exports = {
  normalizeKeyword,
  stripDiacritics,
  restoreVietnameseDiacriticsForNLU,
  normalizeUrl,
  normalizeImageUrl,
  createStableId,
  createProductKey,
  normalizeProduct,
  parsePrice,
  getTitleSignature,
  getInterestText,
  hasWholeWord,
  isGenericStopword,
  classifyGiftProductByTitle,
  detectGiftGoals,
  evaluateProductForGoals,
  matchesItemKeyword,
  loadCatalogToMemory,
  upsertCatalogMemory,
  bumpProductPopularity,
  queryFastDiverseProducts,
  fetchTikiProductsFast,
  fetchLiveMarketplaceParallel,
  buildInstantAIOverview,
};
