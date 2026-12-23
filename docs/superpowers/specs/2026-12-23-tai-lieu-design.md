# Tài liệu: xem tệp trong app, xoá hàng loạt

**Vì sao:** người dùng muốn tìm và xem Sheet, Docs ở một chỗ, không muốn tệp bị biến thành việc. Nhập nhầm một bảng tạo ra hàng chục dự án mà phải xoá từng cái.

**Làm gì**
- "Bảng tính" thành **Tài liệu**: link Google (Sheets, Docs, Slides) và tệp Excel, Word, CSV mở để xem.
- Google: nhúng bản `/preview` trên trình duyệt nhân Chromium; Safari, Firefox chặn đăng nhập trong khung nhúng nên mở thẳng bằng Google. Luôn có nút "Mở bằng Google".
- Excel đọc bằng `parseXlsx(…, true)`; Word bằng `mammoth`, hiện trong khung sandbox không chạy mã. Tệp chỉ nằm trên máy (kho riêng `…-files`), không đồng bộ.
- Nhập Excel thành việc chỉ còn ở Hôm nay (lúc chưa có việc) và Cài đặt, báo trước số việc và dự án sẽ tạo.
- Chọn nhiều dự án hoặc việc để xoá; hỏi rõ có xoá cả việc bên trong; một lần Hoàn tác trả lại tất cả.

**Cách khác đã cân nhắc:** đồng bộ cả tệp qua máy chủ (tốn dung lượng gói miễn phí, chưa cần); liệt kê toàn bộ Drive (quyền bị Google xếp loại hạn chế, phải kiểm định).
