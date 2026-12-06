# SANSA Zen Garden

Thiền viện An Nhiên là một ngôi chùa 3D có thể ghé thăm cùng bạn bè ngay trong trình duyệt. Từ tam quan, đường đá dẫn đến chính điện, vườn đèn ước, hồ sen và tuyến kinh hành quanh bảo tháp. Bạn có thể vào bằng biệt danh tạm thời. Số khách trong phòng lấy từ các kết nối thật.

![Chính điện và tranh lụa An Nhiên, chụp từ bản build V2](docs/images/main-hall.jpg)

## Chạy trên máy

Dùng Node.js 22.13 trở lên và trình duyệt hỗ trợ WebGL2. Từ thư mục dự án, chạy:

```sh
npm ci
npm run dev
```

Mở [sân chùa trên máy](http://localhost:5173/?room=an-nhien&instance=0&region=apac). Vite chuyển các yêu cầu API và Socket.IO đến cổng 3001. Chế độ phát triển tự tạo cơ sở dữ liệu SQLite trong `.runtime/garden.db`. Hai cửa sổ trình duyệt có thể dùng cùng địa chỉ để vào chung phòng. Hai hồ sơ trình duyệt độc lập có quyền sở hữu lời nhắn riêng.

## Trong chùa

| Hoạt động | Cách sử dụng |
| --- | --- |
| Đi bộ và nhìn quanh | WASD, phím mũi tên, cần cảm ứng hoặc chạm mặt đất. Giữ Shift để chạy. Kéo để xoay, cuộn hoặc chụm hai ngón tay để thu phóng. |
| Thăm địa điểm | Chọn điểm trên bản đồ nhỏ để đi bộ. Mở bản đồ lớn, chọn **Dịch chuyển nhanh**, địa điểm rồi **Đi đến** để tới ngay. |
| Thiền và lễ Phật | Chọn bồ đoàn trống hoặc **Ngồi thiền**. **Sổ thực hành** có thiền đứng, hẹn giờ, lễ một lần, mục tiêu 3/21/108/1080 lễ và nhật ký theo ngày. |
| Chuỗi hạt, mõ và chuông | Chạm hoặc vuốt chuỗi 108 hạt. Trong sổ thực hành, gõ mõ hoặc chọn nhịp tự động. Nhấn E gần gác chuông để thỉnh chuông cho khách ở gần cùng nghe. |
| Dâng hương và kinh hành | Đến trước chính điện để dâng hương theo lượt. Ở bảo tháp, đi theo chiều kinh hành để đếm vòng hoặc chọn chế độ có hướng dẫn. |
| Treo đèn và để lại lời nhắn | Trong **Sổ lưu bút**, chọn vườn, vị trí trống, màu và lời nhắn. Đến địa điểm rồi xác nhận. Bạn cũng có thể chạm móc hoặc phiến đá trong cảnh. Khách cùng phòng có thể đọc, tìm và báo cáo. Chọn **Bản ghi của tôi** để sửa hoặc xóa. |
| Sân Trăng | Bước lên sân rồi chọn **Múa** hoặc nhấn **1**. Mở sổ thực hành để chọn điệu múa, xem tên bản nhạc và chỉnh tiếng nhạc. |
| Thời khóa | Chọn niệm riêng hoặc theo thời khóa. Hai thời chung bắt đầu lúc **03:00 và 16:00 giờ Việt Nam**, tương ứng 05:00 và 18:00 KST. |
| Phòng | Chọn tên phòng, nhánh và vùng. Phòng công khai dành cho các cử chỉ và nghi thức. Phòng riêng có liên kết mời và tùy chọn trò chuyện. |
| Hình ảnh và ngôn ngữ | Trong cài đặt, chọn tiếng Việt, Anh hoặc Hàn, chất lượng từ Nhẹ đến Ultra và ánh sáng theo buổi hoặc chu kỳ 20 phút. |

Nhật ký thực hành và tùy chọn nằm trên thiết bị. Đèn ước và lời suy ngẫm nằm trong cơ sở dữ liệu của máy chủ. Trình duyệt giữ khóa sửa riêng. Xóa dữ liệu trình duyệt có thể làm mất quyền sửa các lời nhắn đã đăng.

## Kiểm tra và đóng gói

```sh
npm test
npm run build
npm run test:e2e
node scripts/production-smoke.mjs
node scripts/record-restart.mjs
node --import tsx scripts/room-load.ts
```

Playwright dùng Chrome, hai cổng thử nghiệm 5173 và 3001 và một worker. Bản build nằm trong `dist/` và `dist-server/`. `npm start` chạy máy chủ đã build. Để dùng lưu bút trên Render, cấu hình dịch vụ libSQL bền vững và thông tin xác thực theo hướng dẫn triển khai.

## Tài liệu

- [Bản đồ và kiến trúc](ARCHITECTURE.md)
- [Tọa độ các điểm đến và số đo diện tích đi bộ](WORLD.md)
- [Ảnh Sân Trăng trong game](docs/images/moon-courtyard.jpg)
- [Đối chiếu tính năng với SANSA Hàn Quốc](FEATURE_PARITY.md)
- [Nguồn hình ảnh, âm thanh và giấy phép](ASSETS.md)
- [Kiểm thử và số đo hiệu năng](TEST_REPORT.md)
- [Render, di chuyển dữ liệu và quay lui](DEPLOYMENT.md)
