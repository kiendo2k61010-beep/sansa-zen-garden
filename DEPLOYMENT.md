# Triển khai Sansa Zen Garden

Một Node.js process phục vụ frontend Vite đã build, Express và Socket.IO trên cùng cổng. `room`, `instance` và `region` tiếp tục xác định phòng. `region` là nhãn phân vùng logic. Render điều phối vị trí địa lý ở cấp dịch vụ.

## Chạy trên máy phát triển

Sử dụng Node.js 22.13 trở lên hoặc Node.js 24. SQLite tích hợp cần bản Node này khi chạy với tệp cục bộ.

```powershell
npm ci --include=dev
npm run dev
```

Vite chạy ở cổng 5173 và proxy Socket.IO cùng các đường dẫn `/api` đến cổng 3001. Khi phát triển, server tự tạo `.runtime/garden.db`. Khởi động lại giữ đèn nguyện, lời suy ngẫm, báo cáo và mã xác thực phòng riêng. Cùng trình duyệt và cùng origin sẽ giữ quyền chỉnh sửa sau khi tải lại. Đổi cổng, đổi domain hoặc xoá local storage làm mất quyền của thiết bị đó.

Để thử bản production tại máy này, tạo thư mục dữ liệu do người vận hành quản lý, rồi chỉ định tệp SQLite trong thư mục đó.

```powershell
npm run build
$env:NODE_ENV = 'production'
$env:HOST = '127.0.0.1'
$env:PORT = '3002'
New-Item -ItemType Directory -Force .runtime | Out-Null
$env:RECORDS_DATABASE_URL = 'file:.runtime/production.db'
npm start
```

Mở `http://localhost:3002/?room=an-nhien&instance=0&region=apac`. Có thể nạp tệp cấu hình bằng `node --env-file=.env dist-server/index.mjs`. Các giá trị trong dashboard của hosting được truyền trực tiếp cho `npm start`.

## Render

1. Dùng một Web Service và một instance. Trong Blueprint, `render.yaml` đặt Node 22, cài dev dependencies để build, chạy `npm start` và kiểm tra `/api/health`. Giữ nhánh production hiện tại cho đến khi bản nâng cấp được phê duyệt.
2. Chuẩn bị một database libSQL độc lập với vòng đời của Web Service. Điền `RECORDS_DATABASE_URL` và `RECORDS_AUTH_TOKEN` trong **Environment** của service. Với Turso, dùng URL và token cấp riêng cho database ứng dụng. Đặt `RECORDS_MODERATOR_TOKEN` để bật công cụ kiểm duyệt. Các biến này chỉ thuộc backend. [Turso TypeScript reference](https://docs.turso.tech/sdk/ts/reference)
3. Xem lại gói dịch vụ và giới hạn lưu trữ của nhà cung cấp. Khi Render cấp URL, Blueprint lấy `PUBLIC_ORIGIN` từ `RENDER_EXTERNAL_URL`. Nếu dùng domain riêng, thêm origin chính xác vào allowlist. Render dùng TLS cho HTTP và WebSocket. [Render Web Services](https://render.com/docs/web-services) · [Render WebSockets](https://render.com/docs/websocket)
4. Sau khi triển khai được phê duyệt, mở `/api/health` và kiểm tra `ok: true`, `sharedRecords: "ready"`, capacity và số thành viên thực tế. Với hai browser profile độc lập, thử tạo hai lời ở cùng vị trí, sửa/xoá bằng thiết bị sở hữu, vào lại phòng riêng từ URL mời và kiểm tra sau một lần restart. Kiểm tra trực tiếp URL có ba tham số phòng.

Khi vắng `RECORDS_DATABASE_URL`, production vẫn cho khách vào chùa, health trả `sharedRecords: "unconfigured"`, còn bảng lưu bút hiển thị lỗi cấu hình. Nếu đã khai báo database mà migration ban đầu thất bại, tiến trình khởi động trả lỗi để người vận hành sửa URL hoặc quyền truy cập. Render chặn mọi cấu hình ghi lưu bút vào tệp của Web Service vì ổ đĩa mặc định là ephemeral. [Render storage](https://render.com/docs/disks)

## Biến môi trường

| Biến | Sử dụng |
| --- | --- |
| `NODE_ENV` | `production` khi triển khai. |
| `HOST`, `PORT` | Render dùng `0.0.0.0` và cổng do platform cấp. Cổng mặc định là 3001. |
| `PUBLIC_ORIGIN`, `ALLOWED_ORIGINS` | HTTPS origin chính và danh sách origin phụ phân cách bằng dấu phẩy. Socket handshake kiểm tra host thực tế. |
| `ROOM_CAPACITY` | Mặc định 24, giới hạn trong khoảng 1–100. Chọn theo băng thông và tải đo được tại dịch vụ. |
| `MAX_CONNECTIONS` | Trần socket cho toàn process, mặc định 240. |
| `RECORDS_DATABASE_URL` | URL database libSQL từ xa trên Render. SQLite cục bộ trên máy có ổ lưu trữ bền vững dùng tiền tố `file:`. |
| `RECORDS_AUTH_TOKEN` | Secret của server có quyền đọc/ghi database và tạo schema. |
| `RECORDS_MODERATOR_TOKEN` | Secret độc lập, ít nhất 32 ký tự ngẫu nhiên, xác thực thao tác kiểm duyệt. |
| `VITE_CEREMONY_TIMES_ICT` | Tùy chọn lúc build. Các giờ bổ sung theo giờ Việt Nam, ví dụ `07:30,19:00`. Build lại frontend sau khi đổi. Hai thời 03:00 và 16:00 ICT được giữ cố định. |

Socket.IO dùng heartbeat 15 giây và timeout 10 giây. Khi tải lại tab hoặc nối lại mạng, server giữ vị trí di chuyển hợp lệ tối đa 10 phút trong cùng process, với bộ nhớ giới hạn. Chỗ ngồi được giải phóng khi rời phòng. Sau restart, khách bắt đầu lại ở sân vào. Chat dành cho phòng riêng có lời mời, mỗi phòng giữ tối đa 50 tin trong bộ nhớ. Mã mời riêng sống qua restart khi kho lưu bút đã được cấu hình.

## Cơ sở dữ liệu, sao lưu và rollback

Migration V1 chạy trước khi server nhận kết nối. Bảng `garden_migrations` ghi phiên bản đã áp dụng. Việc tạo bảng lưu bút, chỉ mục vị trí, báo cáo, mã băm lời mời và ghi version nằm trong một transaction. Mỗi phòng có 24 móc đèn và 24 vị trí suy ngẫm. Chỉ mục unique bảo đảm chỉ một khách có thể chiếm mỗi vị trí. Nội dung chung của V1 cũ chỉ từng nằm trong bộ nhớ ngắn hạn. Dữ liệu thực hành riêng đã lưu trên thiết bị tiếp tục thuộc về thiết bị.

1. Ghi lại deployment đang chạy, version schema hiện hành và thông số kết nối. Tạo bản sao database trước khi nâng cấp. Với Turso, dùng `turso db shell TEN_DATABASE .dump` và lưu output UTF-8 ở nơi riêng. Thử phục hồi sang một database riêng rồi kiểm tra số lượng bản ghi. Với SQLite cục bộ, dừng tiến trình trước khi sao chép database cùng các tệp journal/WAL liên quan. [Turso database dump and restore](https://docs.turso.tech/cli/db/shell)
2. Chạy build mới trước trên staging với bản sao. Kiểm tra `SELECT version FROM garden_migrations`, chạy thử tạo/sửa/xoá, giữ nguyên URL mời và kiểm tra dữ liệu sau restart.
3. Để quay lại code, chọn deployment hoạt động gần nhất trong **Render → Deploys → Rollback**. Migration V1 chỉ thêm bảng mới. Giữ nguyên database và bản sao để bảo toàn những bài đã viết bằng V2. Dashboard rollback cũng tắt autodeploy cho đến khi được bật lại. [Render Rollbacks](https://render.com/docs/rollbacks)
4. Nếu dữ liệu cần phục hồi, tạo database khác từ bản sao, đối chiếu dữ liệu phát sinh sau backup rồi mới thay đổi URL/token của dịch vụ. Giữ bản hiện tại cho đến khi việc đối chiếu hoàn tất.

## Kiểm duyệt

Khách gửi báo cáo cho một lưu bút trong phòng. Mỗi danh tính ẩn danh được báo cáo mỗi bài một lần. Endpoint quản trị dùng HTTPS, header `Authorization: Bearer <RECORDS_MODERATOR_TOKEN>` và `Content-Type: application/json`. Dashboard không cấp secret này cho frontend.

| POST `/api/moderation` | Kết quả |
| --- | --- |
| `{"operation":"list"}` | Tối đa 100 bài đang bị báo cáo, gồm ID, nội dung, số báo cáo và thời điểm báo cáo đầu tiên. |
| `{"operation":"dismiss","id":"…"}` | Khép báo cáo sau khi xem xét. |
| `{"operation":"hide","id":"…"}` | Ẩn bài, giải phóng vị trí, thông báo thay đổi cho phòng và ghi log ID thao tác. |

## Kiểm tra trước khi mở phòng đông người

- `npm test` kiểm tra hạn mức phòng, đặt chỗ, thao tác nghi lễ, quyền sở hữu, báo cáo, nối lại mạng, nội dung riêng và giới hạn dữ liệu qua socket.
- `npm run build` rồi `node scripts/record-restart.mjs` chạy các tiến trình production độc lập, xác minh ghi lưu bút, đọc lại sau restart và kiểm tra chế độ thiếu database. Để chạy cùng libSQL server riêng trên máy kiểm thử, đặt `TEST_SQLD_URL` tới HTTP loopback của một database thử nghiệm.
- `node --import tsx scripts/room-load.ts` chạy 100 Socket.IO client trong 15 giây trên loopback. Đổi thời gian và số khách bằng `LOAD_SECONDS`, `LOAD_VISITORS`. Báo cáo ghi p95 của ACK, dữ liệu snapshot, RSS toàn tiến trình client và server. Cần đo riêng Render và thiết bị hiển thị thực tế trước khi tăng `ROOM_CAPACITY`.

## Docker và đường hầm cục bộ

Dockerfile dùng Node 22 và chạy bằng user `node`. Khi sử dụng database từ xa, truyền secret bằng cấu hình runtime của host. Nếu tự quản SQLite trong Docker, mount volume ghi được cho user `node` rồi đặt `RECORDS_DATABASE_URL=file:/data/garden.db`. Reverse proxy cần hỗ trợ TLS và WebSocket Upgrade.

Để thử qua Internet từ máy phát triển, chạy `node scripts/download-tunnel.mjs` sau khi build rồi dùng `scripts/launch-services.ps1 -Mode public`. Dùng `scripts/verify-public.mjs` để kiểm tra URL trong `.runtime/public-preview.json`. Dùng `scripts/stop-public-preview.ps1` để dừng tunnel. Hướng dẫn cũ và thông tin preview theo từng lần chạy nằm ở [PUBLIC_PREVIEW.md](PUBLIC_PREVIEW.md).
