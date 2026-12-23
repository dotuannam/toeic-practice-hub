# TOEIC PRACTICE HUB (Super Admin Portal)

Cổng tổng hợp & quản trị toàn quyền cho toàn bộ hệ thống luyện thi **TOEIC Listening (Part 1–4) & Reading (Part 5–7)**.

## Tính năng cốt lõi
1. **Khóa bảo mật toàn trang dành riêng cho Super Admin**:
   - Toàn bộ trang tổng hợp được khóa ngay từ màn hình đầu tiên; mật khẩu Super Admin được xác thực 100% ở phía máy chủ **Google Apps Script v4.3** bằng hàm băm SHA-256 có salt (không lưu bất kỳ mật khẩu nào ở frontend).
2. **Danh mục đầy đủ 7 Phần thi TOEIC (Part 1 – Part 7)**:
   - Hiển thị trực quan **Listening (Part 1, Part 2, Part 3, Part 4)** và **Reading (Part 5, Part 6, Part 7)**.
   - Bấm vào từng Part hoặc từng bài để mở ngay webpage tương ứng, sao chép nhanh đường dẫn gửi học viên, hoặc mở thẳng công cụ quản trị của bài đó.
   - Hỗ trợ tự động cập nhật danh mục khi tạo đề mới qua script `register-to-hub.js` của kỹ năng `toeic-web-quiz`, đồng thời cho phép thêm/chỉnh sửa webpage trực tiếp trên Cloud (`_AppConfig`).
3. **Quản trị Toàn quyền Tập trung (All-in-One Admin)**:
   - **Bảng điểm Tổng hợp & Theo từng Trang**: Xem, lọc theo Part / Webpage / Đề / Tên học viên, theo dõi thời lượng làm bài và xuất CSV cho toàn hệ thống.
   - **Mở khóa Đề thi từ xa**: Mở/khóa tuần tự các bộ nhiều đề (Part 3–4 ETS, Part 5 ETS, Part 6 ETS, ...) ngay tại Hub.
   - **Trung tâm Email Thông báo**: Bật/tắt nhận email bài nộp và cấu hình địa chỉ nhận cho từng trang hoặc đồng loạt tất cả các trang.
   - **Chế độ Sửa bài & Highlight 5 màu Đa Trang**: Tải trực tiếp đề bài, hình ảnh, biểu đồ, đoạn văn và đáp án của bất kỳ webpage nào ngay trong Hub để highlight 5 màu trên nền trắng chữ đen và trình chiếu đáp án đúng.
