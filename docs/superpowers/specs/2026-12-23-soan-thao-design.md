# Sửa Excel, Word, Google ngay trong app

**Vì sao:** người dùng muốn mở Sheet, Docs rồi sửa được luôn, không chỉ xem.

**Làm gì**
- Google Sheets, Docs: nhúng trang `/edit` (Chromium), sửa thẳng trên Google. Safari, Firefox mở bằng Google. Có nút tạo mới.
- Excel, CSV: trình soạn FortuneSheet, đọc và ghi `.xlsx` bằng `src/lib/workbook.ts`. Chỉ sửa ô đã đổi trong tệp gốc nên biểu đồ, danh sách chọn, tô màu theo điều kiện còn nguyên và dời theo khi chèn, xoá dòng cột. Bảng trên 120.000 ô chỉ xem.
- Word: Tiptap, đọc và ghi `.docx` bằng `src/lib/worddoc.ts`. Đoạn không sửa chép lại nguyên XML gốc.
- Tự lưu trên máy, giữ bản gốc để quay về, tải về hoặc chia sẻ. Điện thoại: chạm một lần chọn ô, hai lần để sửa.
- `build/fortune.ts` vá thư viện lúc dựng: chặn mã lạ trong ô và bảng tạm, bỏ `new Function`, hiểu ngày và số kiểu Việt, sửa các công thức tính sai. Mỗi chỗ vá phải khớp đúng số lần, nâng cấp mà lệch thì dựng app báo lỗi.
- CSP chỉ cho chạy mã của app và `apis.google.com`.

**Chưa làm:** đồng bộ tệp giữa các máy, nhiều người cùng sửa một tệp Excel hoặc Word (dùng Google cho việc này).

**Cách khác đã cân nhắc:** chuyển tệp lên Google để sửa (cần quyền Drive và đăng nhập); Office Online (tệp phải công khai trên mạng); Univer (nặng gấp nhiều lần, nhập xuất Excel cần máy chủ riêng).
