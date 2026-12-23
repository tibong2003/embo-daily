# Mục "Bảng tính"

**Vì sao:** người dùng muốn tìm và mở nhanh các Google Sheet hay dùng ngay trong Embo Daily.

**Các cách đã cân nhắc**
- **A. Người dùng tự chọn Sheet qua cửa sổ của Google (đã chọn).** Quyền `drive.file`: app chỉ thấy tệp được chọn, Google xếp loại không nhạy cảm.
- B. Tự liệt kê mọi Sheet trong Drive. Cần quyền loại "restricted", phải qua xét duyệt nặng, tối đa 100 người khi chưa duyệt.

**Có**
- Mục "Bảng tính": tìm theo tên, ghim lên đầu, mở gần đây xếp trước, gắn vào dự án, đồng bộ giữa các máy.
- Bấm là mở bằng Google Sheets. Thêm bằng cửa sổ Google hoặc dán link (link luôn dùng được, kể cả khi chưa cấu hình Google).
- Nút nhập việc từ Excel nằm ở đây.

**Không:** đọc nội dung Sheet, sửa Sheet trong app, lưu mã truy cập Google (chỉ giữ trong bộ nhớ tới khi đóng trang).

**Kỹ thuật**
- Loại bản ghi mới `sheet` trong bảng `records`; migration nới ràng buộc loại và phải chạy trước khi phát hành app.
- Máy còn chạy bản cũ bỏ qua loại mới; khi lên bản mới, kho đặt lại con trỏ đồng bộ để kéo đủ.
- Xin quyền bằng chuyển trang thay vì cửa sổ bật lên, vì app trên màn hình chính iOS không nhận lại kết quả từ cửa sổ bật lên.
