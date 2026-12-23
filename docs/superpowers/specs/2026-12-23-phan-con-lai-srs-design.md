# Phần còn lại của SRS

Người dùng yêu cầu làm nốt các mục SRS chưa có. Tài liệu này ghi các quyết định, để mỗi chặng bám theo.

## Dữ liệu
- Loại bản ghi mới: `media` (thư viện), `idea`, `goal`, `review`. Dùng lại bảng `records`, nên có sẵn đồng bộ, gộp theo trường, thùng rác, hoàn tác.
- Liên kết mục tiêu nằm ở **phía con** (`project.goalId`, `habit.goalId`, `media.goalId`): mỗi thứ thuộc nhiều nhất một mục tiêu, không có hai bản lệch nhau.
- `review.id` là ngày thứ Hai của tuần: hai máy cùng viết một tuần thì gộp lại, không ra hai bản.
- Ảnh nằm ở bảng `images` riêng, bản ghi chỉ giữ mã ảnh. Ảnh thu nhỏ trên máy, tối đa 300 KB, 150 ảnh mỗi người. Ảnh không còn ai dùng sau 35 ngày thì máy chủ xoá (dài hơn thùng rác và bản sao lưu 30 ngày).
- Bìa sách/phim lấy từ nguồn công khai là link, không chép về.

## Giao diện
- Mặc định thanh điều hướng có Hôm nay, Kế hoạch, Thói quen, Dự án, Tài liệu. Mục khác nằm ở "Mục khác", bật dần (đúng phần rủi ro trong SRS). Mọi mục luôn mở được, tắt chỉ là ẩn khỏi thanh.
- Tỉ lệ mục tiêu = trung bình các thứ đã nối: dự án (việc xong / tổng), thói quen (ngày đạt trong 30 ngày), thư viện (tiến độ). Không nối gì thì tự kéo thanh %.

## Lịch
- Chiều vào: dán link iCal bí mật, máy chủ tải hộ (danh sách máy chủ lịch được phép). Chiều ra: link lịch riêng có mã để Google Calendar đăng ký, và nút "Thêm vào Google Calendar" cho từng việc.
- Đây không phải đồng bộ hai chiều tức thời; cách đó cần dự án Google Cloud được Google duyệt.

## Sao lưu
- Mỗi đêm máy chủ chỉ chép những bản ghi đã đổi, giữ 30 ngày. Khôi phục = đưa mọi bản ghi về bản gần nhất trước mốc đó; thứ tạo sau mốc vào Thùng rác. Trước khi khôi phục có một bản chụp để quay lại.

## Trợ lý AI
- Chạy trên máy chủ, khoá nằm ở máy chủ. Chưa có khoá thì ẩn. Người dùng phải tự bật. Mọi đề xuất đều có bước duyệt. Có hạn mức mỗi ngày.

## Không làm được trên web
- Widget màn hình chính, nhận nút Chia sẻ trên iPhone/iPad. Android, Chrome, Edge nhận được nút Chia sẻ.
