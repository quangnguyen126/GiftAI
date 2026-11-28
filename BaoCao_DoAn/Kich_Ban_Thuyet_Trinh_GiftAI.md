# 🎙️ KỊCH BẢN THUYẾT TRÌNH ĐỒ ÁN GIFTAI (GỌN NHẸ, DỄ HIỂU, BÁM SÁT BÁO CÁO)

> **Đề tài:** Xây Dựng Hệ Thống Tìm Quà Tặng Cho Người Thân Yêu (GiftAI)  
> **Trường:** Đại học Kiến trúc Đà Nẵng — Khoa Công nghệ Thông tin  
> **Giảng viên hướng dẫn:** TS. Đỗ Phúc Hảo  
> **Sinh viên thực hiện (Lớp 23CT2):** Nguyễn Thiện Quân (`2351220231`) & Nguyễn Việt Quang (`2351220268`)  
> **Thời lượng dự kiến:** ~10 phút (16 slides) + Demo trực tiếp & Q&A  
> **File trình chiếu:** [`Slide_ThuyetTrinh_GiftAI.pptx`](./Slide_ThuyetTrinh_GiftAI.pptx)

---

## 📑 TÓM TẮT 16 SLIDE (KHÔNG CHIA TÊN, TỰ CHỦ ĐỘNG PHÂN LƯỢT KHI NÓI)

1. **Slide 1 — Trang bìa:** Giới thiệu đề tài, GVHD và 2 thành viên.
2. **Slide 2 — Nội dung trình bày:** 6 phần chính bám sát 7 chương báo cáo.
3. **Slide 3 — Chương I (Mở đầu):** GiftAI là gì & 3 khó khăn thực tế khi đi chọn quà.
4. **Slide 4 — Chương I (Mở đầu):** 4 mục tiêu chính của đồ án & nguyên tắc AI không bịa sản phẩm.
5. **Slide 5 — Chương II (Công nghệ):** Các kỹ thuật AI & công nghệ cốt lõi (React, Node.js, Gemini/Groq, TiDB Cloud, Android).
6. **Slide 6 — Chương III (Kiến trúc):** Sơ đồ 4 tầng trên Cloud & tối ưu kết nối Pool 10 luồng (`220 ms → 12 ms`).
7. **Slide 7 — Chương III (CSDL):** 6 bảng dữ liệu chuẩn 3NF trên TiDB Cloud.
8. **Slide 8 — Chương III (Chức năng):** 10 chức năng trọng tâm (`UC-01` → `UC-10`).
9. **Slide 9 — Chương IV (Cách AI hoạt động):** Quy trình 2 pha (Hiểu ý → Tìm hàng thật → Lọc rác & giải thích).
10. **Slide 10 — Chương IV (Ổn định & XAI):** 4 lớp giữ AI chạy ổn định + Giải thích lý do chọn quà (`86.7%` tin cậy).
11. **Slide 11 — Chương V (Sản phẩm thực tế):** Giao diện Web, Thiệp AI pháo hoa, Hộp kỷ niệm ảo & App Android.
12. **Slide 12 — Chương V (Kiểm thử):** 8 kịch bản kiểm thử chức năng (`TC-01` → `TC-08`) — **100% PASS**.
13. **Slide 13 — Chương V (Đo hiệu năng):** 3 biểu đồ: Tốc độ (`<10 ms`), Lọc rác (`94.2%`), Chịu tải (`55 lượt/phút • 99.8%`).
14. **Slide 14 — Chương VI (Đánh giá & Khảo sát):** Đạt 100% mục tiêu + Khảo sát 30 người dùng đạt **84.6/100 điểm SUS**.
15. **Slide 15 — Chương VI (So sánh & Ứng dụng):** Bảng so sánh với sàn TMĐT/Chatbot/Blog + 3 hướng phát triển kinh doanh.
16. **Slide 16 — Chương VII (Kết luận):** Kết quả đạt được, hạn chế hiện tại, hướng phát triển & Lời cảm ơn.

---

## 🎤 GỢI Ý LỜI NÓI NGẮN GỌN CHO TỪNG SLIDE

### Slide 1 — Trang bìa (~30s)
> "Kính thưa Thầy TS. Đỗ Phúc Hảo cùng quý Thầy Cô trong Hội đồng. Nhóm chúng em gồm Nguyễn Thiện Quân và Nguyễn Việt Quang, lớp 23CT2, xin trình bày đồ án Trí tuệ Nhân tạo với đề tài: **Xây dựng hệ thống tìm quà tặng cho người thân yêu (GiftAI)**."

### Slide 2 — Nội dung trình bày (~20s)
> "Bài báo cáo gồm 6 phần chính, bám sát 7 chương trong quyển báo cáo: từ lý do chọn đề tài, công nghệ, thiết kế hệ thống, cách AI hoạt động, sản phẩm thực tế và kiểm thử, đến phần đánh giá và kết luận."

### Slide 3 — GiftAI là gì & Lý do chọn đề tài (~40s)
> "GiftAI là hệ thống Web và App dùng AI để gợi ý quà tặng: người dùng chỉ cần mô tả người nhận (quan hệ, độ tuổi, dịp tặng, sở thích, ngân sách), hệ thống sẽ tự chọn ra các món quà có thật, đúng giá và kèm lý do nên tặng.  
> Nhóm chọn đề tài này vì 3 khó khăn thực tế: tìm trên sàn TMĐT hay lẫn rất nhiều đồ phụ kiện rác (46.8% dữ liệu thô); mình mua quà cho người khác nên lịch sử mua cũ của bản thân không giúp gợi ý được; và phải cân bằng cùng lúc nhiều điều kiện từ quan hệ đến túi tiền."

### Slide 4 — Mục tiêu & Cách giải quyết (~40s)
> "Đồ án đặt ra 4 mục tiêu rõ ràng: có giao diện nhập thông tin nhanh 4 bước; dùng AI (Gemini 3.8 Flash + Groq) để hiểu ý và lọc bỏ đồ không liên quan; kết nối kho hơn 1.400 sản phẩm thật trên TiDB Cloud kèm RAM Cache để phản hồi nhanh; và chạy được trên cả Web lẫn Android, tích hợp thêm Tạo thiệp AI và Hộp kỷ niệm ảo.  
> Nguyên tắc làm của nhóm là AI không tự bịa tên sản phẩm hay link giả, mà chỉ đóng vai trò người tư vấn chọn từ kho hàng thật."

### Slide 5 — Công nghệ sử dụng (~35s)
> "Về công nghệ, hệ thống dùng React 19 và TypeScript cho Web triển khai trên Vercel, đóng gói thêm ứng dụng Android; Backend dùng Node.js Express chạy trên Render; tầng AI dùng Gemini 3.8 Flash kết hợp Groq/OpenAI dự phòng, cào dữ liệu bằng Selenium và Cheerio; và lưu trữ trên TiDB Cloud đặt tại Singapore."

### Slide 6 — Kiến trúc 4 tầng (~35s)
> "Hệ thống chia làm 4 tầng tách biệt: Giao diện người dùng, Máy chủ xử lý Backend, Tầng AI & cào dữ liệu, và Cơ sở dữ liệu Cloud. Toàn bộ khóa API được bảo mật ở Backend, đồng thời nhóm dùng Connection Pool 10 luồng giúp rút thời gian kết nối CSDL từ 220 ms xuống còn 12 ms."

### Slide 7 — Cơ sở dữ liệu 6 bảng (~35s)
> "Cơ sở dữ liệu trên TiDB Cloud gồm 6 bảng chuẩn 3NF: `users` lưu tài khoản mã hóa bcrypt; `scraped_products` lưu hơn 1.400 sản phẩm thật có chống trùng; `search_history` lưu lịch sử dạng JSON để mở lại nhanh; cùng các bảng lưu quà yêu thích, hộp kỷ niệm ảo và thống kê lượt nhấp chuột."

### Slide 8 — 10 Chức năng trọng tâm (~35s)
> "Hệ thống gồm 10 chức năng chính theo Bảng 3.8: 8 chức năng cho người dùng — trong đó tìm quà, tạo thiệp AI và mở hộp kỷ niệm có thể dùng ngay không cần đăng nhập để tiện trải nghiệm; và 2 chức năng cho Quản trị viên để xem thống kê lượt bấm và kiểm tra trạng thái hệ thống."

### Slide 9 — Cách AI gợi ý quà qua 2 pha (~45s)
> "Phần cốt lõi của đề tài là quy trình AI 2 pha:  
> - **Pha 1:** AI đọc thông tin người nhận để hiểu tâm lý và sinh ra từ khóa tìm kiếm.  
> - Tiếp theo hệ thống truy xuất sản phẩm thật từ TiDB Cloud đúng mức ngân sách.  
> - **Pha 2:** AI lọc bỏ đồ phụ kiện/rác — ví dụ khi tìm tai nghe sẽ tự loại bỏ bao da 85.000đ — rồi chấm điểm chọn ra các món phù hợp nhất và viết lý do gợi ý."

### Slide 10 — Giữ AI ổn định 4 lớp & Giải thích lý do (~40s)
> "Để hệ thống không bị lỗi giới hạn lượt gọi API miễn phí (HTTP 429), nhóm làm 4 lớp bảo vệ: nhớ kết quả cũ trong RAM 30 phút (`<10 ms`), xoay vòng 4 khóa API, tự thử lại khi lag, và tự chuyển sang Groq/OpenAI nếu Gemini quá tải.  
> Cùng với đó là tính năng giải thích lý do chọn quà (XAI) để người mua yên tâm hơn — có 86.7% người khảo sát đánh giá cao điểm này."

### Slide 11 — Sản phẩm thực tế (~40s)
> "Đây là giao diện thực tế đang chạy tại `gift-ai-gilt.vercel.app`. Hệ thống có đủ 4 trải nghiệm: tìm kiếm 4 bước dưới 30 giây, thẻ quà có ảnh/giá thật và lý do AI, tạo thiệp chúc mừng AI trong 1.5 giây kèm hiệu ứng pháo hoa, và Hộp kỷ niệm ảo chia sẻ qua mã `MEM-XXXXXX` cùng phiên bản Android APK."

### Slide 12 — Kiểm thử 8 chức năng (~30s)
> "Nhóm đã kiểm thử 8 chức năng chính từ đăng ký, đăng nhập, lọc giá, kiểm tra RAM Cache, xoay vòng API Key đến tạo thiệp và lưu hộp kỷ niệm — tất cả 8/8 đều đạt (PASS 100%)."

### Slide 13 — Kết quả đo tốc độ, lọc rác & chịu tải (~45s)
> "Qua thực nghiệm đo đạc: khi trúng Cache RAM hệ thống trả lời chỉ từ 3.2 đến 8.5 ms, gọi Groq mất 1.78 giây và Gemini mất 2.42 giây. Bộ lọc AI Pha 2 giúp nâng tỷ lệ quà chuẩn từ 53.2% lên 94.2%. Và khi kiểm thử chịu tải, cơ chế xoay vòng 4 khóa + dự phòng giúp hệ thống chạy ổn định 99.8% ở mức 55 lượt/phút."

### Slide 14 — Nghiệm thu & Khảo sát 30 người dùng (~40s)
> "Cả 4 mục tiêu ban đầu đều hoàn thành 100%. Nhóm đã mời 30 người dùng (sinh viên, nhân viên văn phòng và phụ huynh) trải nghiệm thực tế và đánh giá theo thang đo chuẩn SUS: điểm trung bình đạt **84.6/100 (Mức Xuất sắc)**, cao hơn mức trung bình ngành là 68 điểm."

### Slide 15 — So sánh & Hướng ứng dụng (~35s)
> "So với tự tìm trên sàn TMĐT hay hỏi Chatbot thông thường, GiftAI kết hợp được cả 2 ưu điểm: hiểu đúng nhu cầu người nhận và đưa ra sản phẩm thật 100% có link mua. Về hướng ứng dụng, hệ thống có thể phát triển qua hoa hồng Affiliate (3–12%), gói VIP nhắc ngày lễ và hợp tác với các shop quà thủ công."

### Slide 16 — Kết luận & Cảm ơn (~40s)
> "Tổng kết lại, đồ án đã hoàn thiện sản phẩm chạy thực tế trên Web và Android. Nhóm cũng nhìn nhận các hạn chế hiện tại như phụ thuộc cấu trúc trang khi cào dữ liệu và chưa thanh toán trực tiếp trong app, từ đó đề xuất nâng cấp ngắn hạn (Redis, Open API sàn, thông báo đẩy) và dài hạn (AI riêng, gợi ý qua ảnh, thanh toán MoMo/VNPay).  
> Nhóm xin chân thành cảm ơn TS. Đỗ Phúc Hảo và quý Thầy Cô đã lắng nghe. Sau đây nhóm xin sẵn sàng Demo trực tiếp và trả lời câu hỏi ạ!"

---

## 🎯 GỢI Ý DEMO TRỰC TIẾP
- Link Web: [https://gift-ai-gilt.vercel.app/](https://gift-ai-gilt.vercel.app/) *(mở trước ~1 phút để đánh thức server Render)*.
- Nếu Hội đồng hỏi thêm về số lượng sản phẩm trên bản Demo so với báo cáo: *"Lúc chốt số liệu viết báo cáo là hơn 1.400 sản phẩm; sau đó nhóm có tiếp tục mở rộng kho dữ liệu đa sở thích lên hơn 5.000 sản phẩm sạch trên bản chạy thực tế để Demo phong phú hơn ạ."*
