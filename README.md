# Embo Daily

Ứng dụng web cài được (PWA) trả lời câu "hôm nay làm gì, việc nào trước, lúc mấy giờ" trên iPhone, iPad và laptop. Đây là giai đoạn MVP: Hôm nay, Kế hoạch (danh sách, Kanban, lịch tháng, tuần), Chưa xếp ngày, ghi nhanh bằng một câu tiếng Việt, Dự án, Thói quen, nhắc việc, tài khoản và đồng bộ, nhập từ Google Sheet, sao lưu.

React + TypeScript + Vite, IndexedDB trên máy, Supabase (Postgres, Auth, Realtime, Edge Functions) trên máy chủ.

## Chạy thử trên máy

```bash
npm install
npm run dev        # http://localhost:5173
```

Không có tệp `.env` thì app chạy ở chế độ chỉ-trên-máy: đủ mọi tính năng, trừ tài khoản, đồng bộ và thông báo đẩy.

## Đưa lên mạng

**1. Supabase**

1. Tạo dự án ở supabase.com, rồi trong thư mục này:
   ```bash
   npx supabase login
   npx supabase link --project-ref <PROJECT_REF>
   npx supabase db push
   ```
2. Authentication → URL Configuration: đặt Site URL là địa chỉ app.
3. Authentication → Emails: dán nội dung `supabase/templates/code.html` vào cả hai mẫu *Confirm signup* và *Magic Link*; đặt độ dài mã là 6. App đăng nhập bằng mã 6 số, nên thiếu bước này thư sẽ chỉ có đường link.
4. Authentication → SMTP: **nối một dịch vụ gửi thư riêng** (Resend, SES, Brevo...). Thư mặc định của Supabase chỉ để thử, giới hạn rất thấp, không đủ cho nhiều người đăng ký.
5. Muốn có nút Google/Apple: bật provider trong Supabase, rồi đặt `VITE_AUTH_PROVIDERS=google,apple`.

**2. Nhắc việc**

```bash
npx supabase functions deploy send-reminders
npx supabase functions deploy calendar --no-verify-jwt   # link lịch mở được từ Google, Apple, Outlook
```

Sau đó mở `supabase/schedule.sql`, thay `<PROJECT_REF>` và chạy một lần trong SQL Editor. Máy chủ tự sinh mọi khoá và cất trong Vault. Khoảng 2 phút sau, lấy khoá công khai bằng câu lệnh ở cuối tệp đó để đặt vào `VITE_VAPID_PUBLIC_KEY`. Không bao giờ đặt khoá riêng hay khoá `service_role` vào biến `VITE_*`.

**3. Trang web (Vercel)**

Import thư mục này (Vercel tự nhận Vite) và đặt các biến trong `.env.example`. `vercel.json` đã lo phần định tuyến. Nơi khác cũng được, miễn là có HTTPS, trỏ mọi đường dẫn về `index.html`, và không cache `sw.js`.

**4. Xem Google Docs, Sheets (không bắt buộc)**

Chưa làm bước này thì người dùng vẫn thêm được tài liệu bằng cách dán link. App xin quyền `drive.readonly`: chỉ đọc, không sửa hay xoá được gì. Trong [Google Cloud Console](https://console.cloud.google.com), cùng một dự án:

1. *APIs & Services*, *Library*: bật *Google Drive API*.
2. *Google Auth Platform*: đặt tên app, email liên hệ, *Audience* là *External*. Ở *Data Access* thêm quyền `.../auth/drive.readonly`. Ở *Audience*, *Test users* thêm từng Gmail sẽ dùng.
3. *Clients*, *Create client*, loại *Web application*. *Authorized redirect URIs*: `https://<địa chỉ app>/sheets`. Không dùng tới client secret.
4. Đặt Client ID vào `VITE_GOOGLE_CLIENT_ID` rồi dựng lại.

`drive.readonly` thuộc nhóm quyền hạn chế: chưa được Google xác minh thì chỉ dùng được tối đa 100 người và có màn hình cảnh báo. Mở cho mọi người thì phải [gửi Google xác minh](https://support.google.com/cloud/answer/13463817).

**5. Trợ lý AI (không bắt buộc)**

Chưa đặt khoá thì app không hiện gì về AI. Người dùng phải tự bật trong Cài đặt, và duyệt từng gợi ý trước khi có gì được thêm.

```bash
npx supabase functions deploy assistant --no-verify-jwt
npx supabase secrets set ANTHROPIC_API_KEY=...   # tạo khoá ở platform.claude.com, phải nạp tiền trước
npx supabase secrets set AI_PER_USER=20 AI_PER_DAY=300   # số lượt mỗi người, và cả app, trong một ngày
```

Nên đặt thêm mức chi tối đa trong Claude Console. Mô hình khai báo ở `supabase/functions/assistant/lib.ts`; mô hình này yêu cầu tổ chức cho phép lưu dữ liệu 30 ngày. Yêu cầu bị bộ lọc an toàn từ chối sẽ tự chuyển sang mô hình dự phòng (`fallbacks`).

**6. Trên iPhone, iPad**

Mở bằng Safari → Chia sẻ → Thêm vào MH chính, rồi mở từ biểu tượng và bật nhắc trong Cài đặt. Apple chỉ cho web app đã thêm vào màn hình chính nhận thông báo (iOS/iPadOS 16.4 trở lên).

## Kiểm thử

```bash
npm test                                   # logic, tách câu, đồng bộ, cách ly dữ liệu, nhắc việc (Postgres trong bộ nhớ)
npm run build && npm run preview           # rồi ở cửa sổ khác:
node e2e/run.mjs [phone|pad|laptop|perf]   # thao tác thật, gồm chạm và 10.000 việc
node e2e/files.mjs [iphoneSE|ipadDoc|laptop] # mở, sửa, tải về Excel, Word; xoá hàng loạt
node e2e/sheets.mjs                        # link Google Sheets, Docs
node e2e/drive.mjs                         # danh sách và xem Google Drive (chỉ đọc)
node e2e/layout.mjs                        # bố cục gọn, thanh bên, nút ba chấm của dự án
node e2e/start.mjs                         # màn đăng nhập lúc mở lần đầu
node e2e/library.mjs; node e2e/review.mjs  # Thư viện, Ý tưởng, Mục tiêu; Review, Thống kê
node e2e/slow.mjs                          # máy rất chậm, gõ xong đóng ngay vẫn còn chữ
node e2e/shots.mjs                         # chụp 7 cỡ máy, đo tràn ngang, vùng chạm, cỡ chữ, axe
```

`e2e/tools.mjs`, `e2e/backup.mjs`, `e2e/assist.mjs` thử lịch, tập trung, khôi phục, trợ lý với máy chủ giả; bản build phải đặt `VITE_SUPABASE_URL=https://fake.supabase.co VITE_SUPABASE_ANON_KEY=k`.

`e2e/server.mjs` kiểm tra đăng nhập và đồng bộ hai máy với máy chủ thật: `npx supabase start` (cần Docker), build với `VITE_SUPABASE_URL` và `VITE_SUPABASE_ANON_KEY` cục bộ, rồi `URL=<địa chỉ app> node e2e/server.mjs`. Các tệp e2e cần Playwright (`npm i -g playwright && npx playwright install chromium`).

## Cách hoạt động

- **Ghi vào máy trước.** Mỗi thao tác đổi giao diện ngay, ghi IndexedDB, rồi mới đẩy lên. Mất mạng vẫn dùng bình thường.
- **Đóng trang giữa chừng.** Thay đổi chưa kịp xuống IndexedDB được ghi vào một nhật ký nhỏ ở `localStorage` lúc trang đóng, lần mở sau ghi nốt.
- **Sao lưu.** Mỗi đêm `backup_all()` chép những bản ghi đã đổi, giữ 30 ngày. Khôi phục đưa mọi thứ về mốc đã chọn, thứ mới hơn vào Thùng rác, và luôn chụp lại trước để quay lại được.
- **Gộp theo từng trường.** Máy này sửa tên, máy kia sửa ghi chú thì giữ cả hai. Cùng sửa một trường thì lần sửa sau cùng thắng (đồng hồ lai, không lệ thuộc giờ máy chạy sai).
- **Cách ly.** Mọi bản ghi nằm trong bảng `records` có RLS: người dùng chỉ đọc được dòng của mình, và chỉ ghi được qua hàm `push_changes`. Mỗi tài khoản có một IndexedDB riêng trên máy; đăng xuất thì xoá.

## Chỗ làm khác SRS

| SRS | Ở đây | Vì sao |
|---|---|---|
| Kế hoạch ngày là danh sách riêng | `planDate`, `planTime` trên từng việc | Hai máy cùng sửa kế hoạch không ghi đè cả danh sách |
| Đăng nhập email bằng link | Mã 6 số gửi qua email | Link mở Safari, không quay về được app đã thêm vào màn hình chính trên iOS |
| Nhiều bảng | Một bảng `records` | Một đường đồng bộ và một luật bảo mật cho mọi loại dữ liệu |
| Mục tiêu gắn với dự án | Ô chữ mục tiêu trong dự án | Mô-đun Mục tiêu thuộc giai đoạn 2 |

## Chưa có

- Lịch không đồng bộ hai chiều tức thời: lịch ngoài chỉ để xem, việc đưa ra bằng link iCal nên Google thường mất vài giờ mới cập nhật.
- Tiện ích trên màn hình chính, và nút Chia sẻ trên iPhone: web không làm được. Android, Chrome, Edge thì có nút Chia sẻ.
- Pomodoro cần giữ app mở mới kêu lúc hết giờ; đóng app thì giờ vẫn được cộng khi mở lại.
- Đính kèm tệp vào việc (mới có ô link); mỗi việc chỉ có một lần nhắc.
- Nút Xong/Hoãn trên thông báo chỉ hiện ở trình duyệt có hỗ trợ (Chrome, Edge, Android). Trên iPhone, iPad chạm vào thông báo sẽ mở việc đó.
- Ô chọn ngày của trình duyệt hiện theo định dạng ngôn ngữ của máy; mọi chỗ khác là dd/mm.
