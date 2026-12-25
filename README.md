# Scan ảnh thành PDF (PWA)

Ứng dụng chạy trực tiếp trong trình duyệt, không cần cài máy chủ, tài khoản,
framework, npm hay dịch vụ xử lý ảnh.

## Cấu trúc

```text
index.html
manifest.webmanifest
sw.js
scan-geometry.js
.nojekyll
icons/icon-192.png
icons/icon-512.png
icons/apple-touch-icon.png
vendor/jspdf.umd.min.js
README.md
```

## Đưa lên GitHub Pages miễn phí

1. Giải nén file ZIP. Trên GitHub, tạo repository mới (ví dụ: `scan-pdf`).
   Với GitHub Free, chọn **Public** cho repository dùng Pages miễn phí.
   Không tải tài liệu hoặc ảnh cá nhân lên repository.
2. Vào repository, chọn **Add file → Upload files**. Tải **toàn bộ nội dung**
   đã giải nén, giữ nguyên các thư mục `icons/` và `vendor/`, không để
   index.html nằm trong một thư mục ZIP lồng bên ngoài. Commit lên nhánh `main`.
   Có thể tải `.nojekyll` lên cùng các file để phục vụ trực tiếp trang tĩnh.
3. Mở **Settings → Pages**, ở **Build and deployment / Source** chọn
   **Deploy from a branch**, rồi chọn `main` và `/(root)`, bấm **Save**.
4. Đợi GitHub hoàn tất deploy. Vào **Settings → Pages** và chọn **Visit site**.
   Địa chỉ có dạng `https://ten.github.io/ten-kho/` (thay tên thật của bạn).
5. Truy cập bằng HTTPS. Trên điện thoại, mở trang trong Chrome hoặc Safari
   và chọn **Cài đặt ứng dụng / Thêm vào màn hình chính** nếu trình duyệt hỗ trợ.

[Tài liệu cấu hình Pages chính thức](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

## Sử dụng

- Chọn nhiều ảnh hoặc kéo thả; nút **Chụp ảnh bằng camera** yêu cầu camera
  sau trên thiết bị di động nếu trình duyệt hỗ trợ. Có thể chụp từng trang.
- Bấm ↑ / ↓ để sắp xếp, ⟳ để xoay 90°, ✕ để xóa.
- App tự tìm bốn góc tờ giấy khi ảnh có viền đủ rõ. **Chỉnh khung · làm phẳng**
  mở ảnh gốc và bản xem trước đã làm phẳng. Kéo bốn điểm đúng góc giấy,
  chọn hướng giấy Tự động/Dọc/Ngang, rồi **Áp dụng khung**. Có thể chọn
  từng góc và dùng phím mũi tên (Shift để tăng bước). **Tự tìm góc giấy**
  thử lại nhận diện; **Đặt lại khung** đưa bốn điểm về mép ảnh; **Giữ ảnh gốc**
  bỏ vùng cắt; **Hủy** không thay đổi trang. Ảnh gốc luôn được giữ để chỉnh lại.
- Nếu ảnh không có đủ bốn mép rõ, app giữ ảnh gốc thay vì cắt nhầm. Chụp đủ
  bốn góc trên nền có màu tương phản, tránh lóa, bóng tối và đồ vật che mép.
  Việc làm phẳng dùng biến đổi phối cảnh bốn điểm (homography), không chỉ
  cắt hình chữ nhật và không tự nắn giấy bị cong thật.
- Chọn khổ A4/Letter, chất lượng ảnh, tên file và tùy chọn làm rõ đen trắng.
  Khung đã chỉnh được đưa về tỷ lệ giấy được chọn; có thể chọn hướng thủ công
  nếu tự động đoán sai. Nút xoay vẫn xoay bản tài liệu sau khi làm phẳng.
- Bấm **Tải PDF** hoặc **Chia sẻ PDF**. Web Share chỉ hoạt động trên trình
  duyệt hỗ trợ chia sẻ file; nếu không, tải PDF rồi gửi như bình thường.

## Offline và quyền riêng tư

Mở trang một lần khi có mạng và đợi vài giây để service worker cài đặt, sau đó
tải lại trang. Từ đó có thể mở ứng dụng và chuyển ảnh thành PDF khi mất mạng,
miễn là trình duyệt chưa xóa dữ liệu/cache của trang. Việc dùng camera hoặc
gửi file qua ứng dụng chia sẻ tùy thuộc thiết bị và ứng dụng nhận.

Ảnh được đọc bằng blob URL và xử lý trên canvas; jsPDF tạo PDF ngay trên
thiết bị. Không có API tải ảnh lên máy chủ, không lưu ảnh/PDF vào service
worker cache. Ảnh đang chọn chỉ ở bộ nhớ phiên; reload sẽ xóa danh sách ảnh.
Chỉ khi bạn chủ động chọn chia sẻ, file PDF mới được chuyển cho ứng dụng
nhận do bạn chọn.

jsPDF 2.5.1 là bản gốc lấy từ CDN và đóng gói trong `vendor/`; service worker
cache cả bản cục bộ cùng khóa URL CDN tương ứng, tránh gọi CDN lúc sử dụng
và vẫn đảm bảo PDF chạy offline nếu CDN ngừng hoạt động. Giấy phép MIT
và thông báo bản quyền nằm sẵn trong đầu file thư viện.

Nguồn: https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js

Khi cập nhật app hoặc asset, hãy tăng hậu tố phiên bản `v2` trong `sw.js`
(ví dụ `v3`) rồi commit tất cả file thay đổi cùng lúc. Trình duyệt sẽ tải
cache mới và xóa cache cũ thuộc riêng app khi service worker kích hoạt.
