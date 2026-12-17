# Diễn đàn lịch trình du lịch — ý tưởng và prompt kỹ thuật

Dec 17, 2026 · @phat

## 1. Tổng quan

Diễn đàn lịch trình là nơi người dùng đăng chuyến đi đã trải qua dưới dạng timeline từng ngày: quán ăn, địa điểm, giá tiền, ảnh kỷ niệm và link Google Maps, để người khác sao chép làm kế hoạch của mình. Điểm khiến nó khác một diễn đàn du lịch thông thường là nó nối thẳng vào Hẹn Giờ Rảnh: đọc lịch trình, bấm một nút để tạo kèo đi theo lịch trình đó, đi xong thì đăng lại.

**Vòng lặp sản phẩm**

1. Người dùng đọc một lịch trình và thấy hợp.
2. Bấm “Tạo kèo từ lịch trình”: lịch trình được sao chép vào một phòng mới, nhóm bạn chọn ngày rảnh như bình thường.
3. Đến ngày đi, chế độ “Đang diễn ra” ghi lại check-in và ảnh.
4. Sau chuyến đi, album kỷ niệm được gợi ý đăng thành lịch trình mới, kèm giá thực tế đã chi.

Vòng này tự sinh nội dung và là lý do người dùng quay lại; một diễn đàn đứng riêng sẽ khó có được điều đó.

**Phạm vi giai đoạn đầu**

- Đăng, sửa, xóa lịch trình có ngày, điểm dừng, giá, ảnh, link bản đồ.
- Bảng tin, lọc theo điểm đến, ngân sách, số ngày; tìm kiếm tiếng Việt có và không dấu.
- Thích, lưu, bình luận, sao chép lịch trình, báo cáo bài.
- Tạo kèo từ lịch trình.

**Ngoài phạm vi giai đoạn đầu:** nhắn tin riêng, theo dõi người dùng, bản đồ nhúng dùng API trả phí, đặt chỗ hoặc thanh toán, điểm xếp hạng quán toàn hệ thống.

**Nguyên tắc kỹ thuật**

- Không dùng API bên thứ 3 trả phí. Địa chỉ chỉ lưu link và chữ, bản đồ mở bằng app của điện thoại.
- Dữ liệu có cấu trúc, không phải một khối văn bản: mỗi điểm dừng là một bản ghi để lọc, tính tổng giá và sao chép được.
- Ảnh và nội dung do người dùng đăng luôn bị coi là không đáng tin: kiểm tra ở server, làm sạch khi hiển thị.
- Diễn đàn cần tài khoản để đăng bài, khác với phòng kèo ẩn danh; đọc bài thì không cần đăng nhập.

## 2. Cấu trúc một bài lịch trình

Điểm dừng là đơn vị nhỏ nhất của bài: lọc, cộng giá và sao chép đều làm theo điểm dừng, không theo khối văn bản.

*Diagram: Một chuyến đi gồm nhiều ngày, mỗi ngày gồm nhiều điểm dừng (cấu trúc bài lịch trình · 3 cấp, điểm dừng nổi bật)*

Mỗi điểm dừng gắn với một địa điểm, một khoản chi và nhiều ảnh.

| Cấp | Trường chính | Quy tắc |
| --- | --- | --- |
| Chuyến đi | `title`, `summary`, `destination`, `province`, `days_count`, `party_size`, `month`, `tags`, `cover_photo`, `visibility`, `status` | Tiêu đề tối đa 120 ký tự, mô tả tối đa 500; tối đa 8 thẻ; `status` là nháp, đã đăng, đã ẩn |
| Ngày | `day_index`, `title`, `note` | Thứ tự ngày liên tục từ 1; ghi chú tối đa 1.000 ký tự |
| Điểm dừng | `kind`, `start_time`, `duration_min`, `note`, `rating`, `position` | `kind` là ăn uống, tham quan, lưu trú, di chuyển, mua sắm hoặc khác; giờ và đánh giá không bắt buộc |
| Địa điểm | `name`, `address_text`, `map_url`, `lat`, `lng`, `province` | `map_url` chỉ nhận một số tên miền bản đồ, xem mục 4 |
| Chi phí | `amount_vnd`, `unit`, `label`, `price_date` | Số nguyên VND; `unit` là theo người hoặc theo cả nhóm, xem mục 5 |
| Ảnh | `storage_key`, `width`, `height`, `caption`, `position`, `placeholder` | Tối đa 10 ảnh mỗi điểm dừng, xem mục 6 |

## 3. Ý tưởng tính năng

Giá trị lớn nhất nằm ở ba tính năng làm cho lịch trình dùng lại được: sao chép thành kế hoạch riêng, tạo kèo từ lịch trình, và báo giá còn đúng hay không. Các tính năng còn lại là phần vui và phần tin cậy xếp quanh ba điểm này.

| Nhóm | Ý tưởng | Ưu tiên |
| --- | --- | --- |
| Đọc | Bảng tin lọc theo điểm đến, ngân sách mỗi người, số ngày, tháng đi, thẻ (gia đình, chill, ăn vặt, săn mây) | Giai đoạn 1 |
| Đọc | Xem dạng timeline từng ngày, mỗi điểm dừng có ảnh thu nhỏ, giờ, giá; thu gọn hoặc mở rộng từng ngày | Giai đoạn 1 |
| Đọc | Thanh tổng chi phí cố định ở trên: tổng, mỗi người, chia theo ăn, ở, đi lại, vé | Giai đoạn 1 |
| Đọc | Bản đồ phẳng của chuyến đi: danh sách điểm theo thứ tự, mỗi dòng có nút “Mở bản đồ” | Giai đoạn 1 |
| Đăng | Trình soạn kéo thả sắp xếp điểm dừng, tự lưu nháp, dán link bản đồ là tự điền tên địa điểm nếu đọc được | Giai đoạn 1 |
| Đăng | Đăng từ album kỷ niệm của một kèo đã xong: ảnh, giờ check-in và địa điểm được điền sẵn | Giai đoạn 3 |
| Đăng | Mẫu có sẵn: “Đà Lạt 3 ngày 2 đêm”, “Ăn vặt Sài Gòn một buổi tối” | Giai đoạn 2 |
| Tương tác | Thích, lưu, bình luận theo từng điểm dừng (“quán này còn mở không?”) | Giai đoạn 2 |
| Tương tác | Nút “Mình đã đi theo” kèm ảnh và ghi chú, hiện trên bài gốc như bằng chứng | Giai đoạn 2 |
| Tương tác | Sao chép lịch trình thành bản nháp riêng, sửa thoải mái, bài gốc ghi “được sao chép N lần” | Giai đoạn 2 |
| Kết nối kèo | “Tạo kèo từ lịch trình”: phòng mới có sẵn timeline, nhóm chỉ việc chọn ngày rảnh | Giai đoạn 3 |
| Kết nối kèo | Gợi ý lịch trình khi chủ phòng nhập điểm đến lúc tạo kèo | Giai đoạn 3 |
| Tin cậy | Mỗi mức giá có ngày ghi và nút “Giá còn đúng” / “Giá đã đổi”; giá cũ hơn 12 tháng hiện nhãn mờ | Giai đoạn 2 |
| Tin cậy | Huy hiệu “Đã đi thật” khi người đăng có ảnh với giờ chụp trong khoảng ngày đi | Giai đoạn 4 |
| Tin cậy | Nhãn bắt buộc “Hợp tác quảng cáo” khi quán hoặc tour có trả phí | Giai đoạn 1 |
| Tiện ích | Xuất lịch trình thành PDF hoặc file `.ics` để mở trong lịch; xem ngoại tuyến sau khi lưu | Giai đoạn 4 |
| Tiện ích | Gộp nhiều bài cùng một quán để hiện “quán này được N lịch trình nhắc đến” | Giai đoạn 4 |
| Tiện ích | Chia tiền sau chuyến đi từ chi phí đã nhập (nối với ý VietQR đã bàn trước) | Giai đoạn 4 |

**Ba ý nên thử sớm vì rẻ mà khác biệt**

1. **Giá có ngày và có bình chọn.** Phần lớn bài du lịch hỏng vì giá cũ. Chỉ cần thêm `price_date` và một nút bình chọn là đã tốt hơn nhiều blog.
2. **Bình luận theo từng điểm dừng.** Câu hỏi về quán nằm ngay quán đó, không chìm trong dòng bình luận dài của cả bài.
3. **“Mình đã đi theo”.** Biến người đọc thành người đóng góp, và cho người sau thấy lịch trình đã được kiểm chứng.

## 4. Địa chỉ và Google Maps

Mỗi địa điểm lưu ba thứ: tên, địa chỉ bằng chữ và link bản đồ; không gọi API của Google và không cần khóa trả phí. Địa chỉ bằng chữ luôn hiện rõ, vì link có thể hỏng hoặc bị đổi.

**Quy tắc cho link bản đồ**

| Quy tắc | Lý do |
| --- | --- |
| Phân tích bằng `new URL()`, chỉ nhận `https` | Chặn `javascript:`, `data:` và các giao thức lạ |
| So khớp tên miền **chính xác** với danh sách cho phép: `www.google.com` (đường dẫn bắt đầu bằng `/maps`), `maps.google.com`, `maps.app.goo.gl` | So khớp kiểu “có chứa google.com” bị vượt qua bằng `evil.com/google.com` hoặc `google.com.evil.com` |
| Từ chối link có tên đăng nhập hoặc mật khẩu trong URL, và link dài hơn 500 ký tự | Chặn URL đánh lừa và dữ liệu rác |
| Bỏ các tham số theo dõi trước khi lưu | Link gọn, không lộ thông tin người đăng |
| Hiển thị với `target="_blank"` và `rel="noopener noreferrer nofollow ugc"` | Chống chiếm tab, và không truyền uy tín SEO cho link do người dùng đăng |
| Cho phép link cũ dạng `goo.gl/maps` nhưng không đảm bảo còn hoạt động | Link rút gọn cũ của Google có thể ngừng chạy |

**Lấy tọa độ mà không gọi mạng**

- Link dài của Google Maps thường chứa tọa độ trong đường dẫn (`@vĩ độ,kinh độ`) hoặc trong tham số. Dùng biểu thức chính quy để đọc, kiểm tra vĩ độ trong khoảng -90 đến 90 và kinh độ trong khoảng -180 đến 180.
- Link rút gọn `maps.app.goo.gl` không có tọa độ. **Đừng cho server tự mở link để lấy tọa độ** nếu chưa có biện pháp chống SSRF. Cách an toàn là lưu nguyên link, để ô tọa độ trống, và để người dùng tự nhập nếu muốn.
- Nếu sau này bắt buộc phải theo chuyển hướng: chỉ gọi tới tên miền trong danh sách, xử lý chuyển hướng thủ công tối đa 3 lần và kiểm tra lại từng lần, chặn địa chỉ IP nội bộ sau khi phân giải DNS, giới hạn thời gian 3 giây và kích thước phản hồi, và chạy trong tác vụ nền chứ không trong request của người dùng. Kiểm tra điều khoản sử dụng của Google trước khi làm việc này ở quy mô lớn.

**Khi người dùng không có link**

- Tự tạo link tìm kiếm từ tên và địa chỉ theo dạng chính thức của Google: `https://www.google.com/maps/search/?api=1&query=<tên và địa chỉ, đã mã hóa>`. Dạng này không cần khóa và mở được trong app bản đồ trên điện thoại.

**Gộp địa điểm trùng**

- Bảng `places` dùng chung: một quán chỉ có một bản ghi dù nhiều bài nhắc tới. Khóa gợi ý gộp là tên đã bỏ dấu và chuyển thường, cộng tỉnh thành; nếu có tọa độ thì xét thêm khoảng cách dưới khoảng 50 mét.
- Khi nhập tên, hiện gợi ý các quán đã có (tìm theo trigram) để người dùng chọn thay vì tạo mới. **Không tự động gộp**, vì hai quán cùng tên ở hai nơi là chuyện thường. Việc gộp nhầm khó sửa hơn nhiều so với việc để trùng.
- Quản trị viên có thao tác gộp hai địa điểm, và mọi điểm dừng cũ tự trỏ về bản ghi còn lại.

**Quyền riêng tư**

- Không cho đăng địa chỉ nhà riêng của cá nhân. Địa điểm kinh doanh và điểm tham quan thì được. Có nút báo cáo cho từng địa điểm.
- Bản đồ nhúng (ví dụ OpenStreetMap với Leaflet) để giai đoạn sau, vì phải tải ô bản đồ từ bên thứ 3 và có chính sách sử dụng riêng.

## 5. Giá cả và ngân sách

Giá lưu bằng số nguyên VND, luôn kèm ngày ghi và cách tính (theo người hay theo cả nhóm); tổng chi phí mỗi người được tính ở server trong cùng giao dịch với lần lưu bài.

**Quy tắc dữ liệu**

| Quy tắc | Chi tiết |
| --- | --- |
| Kiểu số | `BIGINT` số nguyên VND, không dùng số thập phân vì VND không có phần lẻ. Có cột `currency` mặc định `VND` để sau này không phải đổi cấu trúc, nhưng giao diện chỉ hỗ trợ VND lúc đầu |
| Không ghi giá so với miễn phí | `NULL` là “chưa ghi giá”, `0` là “miễn phí”. Hai trường hợp này phải tách biệt, nếu không tổng chi phí sẽ sai |
| Khoảng giá | `amount_vnd` là mức thấp, `amount_max_vnd` (không bắt buộc) là mức cao, ví dụ 50.000 đến 70.000. Phép tính tổng dùng mức giữa và hiển thị là “khoảng” |
| Đơn vị | `per_person` hoặc `per_group`. Tiền phòng nhập theo cả nhóm cho cả kỳ ở, ghi rõ trong nhãn (“2 phòng × 2 đêm”) |
| Giới hạn | Từ 0 đến 1.000.000.000 mỗi dòng; `amount_max_vnd` không nhỏ hơn `amount_vnd` (ràng buộc `CHECK` trong cơ sở dữ liệu) |
| Nhóm chi phí | Ăn uống, lưu trú, đi lại, vé, mua sắm, khác; mặc định theo `kind` của điểm dừng và người đăng có thể đổi |
| Ngày ghi giá | `price_date` mặc định là ngày đăng. Khi bài được sao chép, ngày giữ nguyên để giá cũ vẫn lộ ra là cũ |

**Cách tính chi phí mỗi người**

```latex
C_{người} = \sum C_{theo\ người} + \frac{\sum C_{theo\ nhóm}}{số\ người\ trong\ nhóm}
```

Ví dụ nhóm 4 người, phở 50.000 theo người và xe 200.000 theo nhóm: 50.000 + 200.000 ÷ 4 = 100.000 mỗi người. Làm tròn đến hàng nghìn khi hiển thị, và không bao giờ làm tròn trước khi cộng.

Tổng được lưu sẵn ở cột `total_per_person_vnd` của chuyến đi để lọc theo ngân sách được nhanh. Hàm tính này chỉ nằm ở một chỗ trong mã nguồn và có bài kiểm thử cho các trường hợp biên: giá `NULL`, giá `0`, khoảng giá, nhóm một người, và chuyến đi không có chi phí nào.

**Báo giá còn đúng hay đã đổi**

- Người đọc bấm “Giá còn đúng” hoặc “Giá đã đổi” (kèm giá mới, không bắt buộc). Mỗi người một phiếu cho mỗi khoản chi, lưu ở bảng `price_votes` với ràng buộc duy nhất `(cost_id, user_id)`.
- Hiển thị: “N người xác nhận, gần nhất tháng M”. Giá có phiếu “đã đổi” nhiều hơn phiếu “còn đúng” thì hiện nhãn cảnh báo.
- Giá ghi từ hơn 12 tháng hiện nhãn mờ “giá cũ”; tổng chi phí vẫn tính nhưng ghi chú “gồm N khoản giá cũ”.
- Chống lạm dụng: chủ bài không tự bỏ phiếu cho mình, tài khoản mới tạo chưa được bấm, giới hạn số phiếu mỗi giờ, và theo dõi các quán bị bấm hàng loạt trong thời gian ngắn.

**Ảnh làm bằng chứng giá**

- Cho gắn nhãn ảnh là “thực đơn” hoặc “hóa đơn” để người đọc tin giá hơn. Nhắc người đăng che tên, số điện thoại và số thẻ trên hóa đơn trước khi tải lên.

## 6. Ảnh kỷ niệm

Ảnh được nén ở máy để đỡ tốn mạng, nhưng **server mới là nơi xử lý đáng tin**: mọi ảnh đều được mã hóa lại ở server và xóa toàn bộ metadata trước khi phục vụ. Bước xử lý ở máy có thể bị bỏ qua bằng cách gọi API trực tiếp, nên không được dùng làm lớp bảo mật.

**Quy trình**

1. **Ở máy người dùng:** chọn ảnh, giải mã (ảnh HEIC của iPhone được chuyển sang JPEG trước), xoay đúng chiều, thu về cạnh dài tối đa 2.048 px, xuất WebP khoảng 80%. Mỗi ảnh có một `client_id` ngẫu nhiên để gửi lại khi mất mạng mà không tạo bản trùng.
2. **Xin URL tải lên:** API kiểm tra quyền và hạn mức, trả URL có hạn qua `StorageAdapter` vào thư mục tạm `incoming/`.
3. **Tải thẳng lên nơi lưu file**, không đi qua API (giống luồng đã thiết kế ở chế độ “Đang diễn ra”).
4. **Xác nhận:** server kiểm tra file tồn tại, đúng dung lượng, đọc vài byte đầu để xác định đúng JPEG, PNG hoặc WebP, rồi ghi bản ghi `media` ở trạng thái `processing`.
5. **Xử lý nền:** dùng thư viện `sharp` mở ảnh với giới hạn số điểm ảnh (chống ảnh nén bom), tự xoay, xóa toàn bộ EXIF (kể cả GPS), tạo ba kích thước WebP (400, 1.080, 2.048 px), tạo ảnh giữ chỗ nhỏ, ghi kích thước vào cơ sở dữ liệu, xóa file trong `incoming/`, chuyển trạng thái sang `ready`.
6. **Dọn rác:** ảnh đã tải mà quá 24 giờ không gắn vào bài nào sẽ bị xóa bởi một job định kỳ.

Xử lý nền cần một máy chủ chạy liên tục hoặc hàng đợi công việc. Nếu bạn đã chọn VPS cho WebSocket (mục 6 của tài liệu chế độ “Đang diễn ra”) thì chạy chung được; nếu không, cần một worker riêng.

**Giới hạn ban đầu**

| Mục | Giới hạn | Ghi chú |
| --- | --- | --- |
| Ảnh mỗi điểm dừng | 10 | Giữ bài gọn và dễ đọc |
| Ảnh mỗi chuyến đi | 60 |  |
| Dung lượng mỗi ảnh khi tải lên | 3 MB sau nén, server từ chối quá 8 MB | Chống gửi file lớn |
| Định dạng nhận | JPEG, PNG, WebP; HEIC được chuyển ở máy | Không nhận SVG, GIF hoặc PDF |
| Hạn mức mỗi tài khoản | 500 ảnh lúc đầu, tăng dần theo uy tín | Tính theo `media` còn sống |
| Điểm ảnh tối đa khi giải mã | Khoảng 50 triệu điểm ảnh | Đặt trong `sharp`, chống ảnh nén bom |

**Hiển thị và phân phối**

- Ảnh đã xử lý của bài **công khai** đặt dưới đường dẫn có khóa ngẫu nhiên (UUID) và phục vụ qua CDN để được lưu đệm. URL ký có hạn không dùng cho ảnh công khai vì nó phá bộ nhớ đệm và SEO.
- Ảnh của bản nháp và bài ẩn đi qua URL ký có hạn ngắn. Khi bài bị ẩn hoặc xóa, xóa file khỏi nơi lưu và đặt thời gian lưu đệm CDN ngắn.
- Luôn ghi `width` và `height` vào thẻ ảnh để trang không bị giật khi tải; dùng `loading="lazy"`, `srcset` cho ba kích thước và ảnh giữ chỗ mờ trong lúc chờ.
- Mỗi ảnh có trường mô tả ngắn (`caption`) dùng làm chú thích và văn bản thay thế cho người dùng trình đọc màn hình.

**Quyền ảnh**

- Điều khoản yêu cầu người đăng là chủ ảnh, và cấp cho diễn đàn quyền hiển thị ảnh trong bài. Có biểu mẫu báo vi phạm bản quyền, và quy trình gỡ ảnh nhanh khi có khiếu nại.
- Khi tài khoản bị xóa, xóa luôn ảnh của họ khỏi nơi lưu, không chỉ đánh dấu đã xóa.

**Ước tính dung lượng (để ngân sách, cần đo lại bằng ảnh thật)**

- Ba kích thước WebP của một ảnh thường chỉ vào khoảng 0,5 đến 1 MB cộng lại, vậy 1.000 ảnh tương đương khoảng 0,5 đến 1 GB. Đây là ước tính từ kinh nghiệm, không phải số đo.

## 7. Mô hình dữ liệu

Bản SQL dưới đây viết cho PostgreSQL, đóng vai trò bản tham khảo để giao cho AI lập trình; nếu bạn đang dùng cơ sở dữ liệu khác phải dịch lại kiểu dữ liệu. Bảng `users` là bảng tài khoản đã có (hoặc sẽ có, vì diễn đàn cần đăng nhập). Mọi ràng buộc quan trọng nằm trong cơ sở dữ liệu, không chỉ trong mã ứng dụng.

**Bảng cốt lõi**

```sql
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TYPE trip_status  AS ENUM ('draft', 'published', 'hidden');
CREATE TYPE stop_kind    AS ENUM ('food', 'sight', 'stay', 'transport', 'shopping', 'other');
CREATE TYPE cost_unit    AS ENUM ('per_person', 'per_group');
CREATE TYPE media_status AS ENUM ('processing', 'ready', 'failed');

CREATE TABLE trips (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  slug text NOT NULL UNIQUE,
  title text NOT NULL CHECK (char_length(title) BETWEEN 5 AND 120),
  summary text CHECK (char_length(summary) <= 500),
  destination text NOT NULL,
  province text NOT NULL,
  days_count smallint NOT NULL CHECK (days_count BETWEEN 1 AND 30),
  party_size smallint NOT NULL DEFAULT 1 CHECK (party_size BETWEEN 1 AND 50),
  travel_month smallint CHECK (travel_month BETWEEN 1 AND 12),
  tags text[] NOT NULL DEFAULT '{}' CHECK (cardinality(tags) <= 8),
  cover_media_id uuid,
  status trip_status NOT NULL DEFAULT 'draft',
  total_per_person_vnd bigint,          -- tính ở server, xem mục 5
  search_text text NOT NULL DEFAULT '', -- chữ thường, bỏ dấu, do ứng dụng cập nhật
  copied_from uuid REFERENCES trips(id) ON DELETE SET NULL,
  source_room_id uuid,                  -- kèo mà bài được đăng từ đó (nếu có)
  like_count int NOT NULL DEFAULT 0,
  save_count int NOT NULL DEFAULT 0,
  copy_count int NOT NULL DEFAULT 0,
  version int NOT NULL DEFAULT 1,       -- khóa lạc quan
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE TABLE trip_days (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id uuid NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  day_index smallint NOT NULL CHECK (day_index >= 1),
  title text,
  note text CHECK (char_length(note) <= 1000),
  UNIQUE (trip_id, day_index)
);

CREATE TABLE places (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  name_norm text NOT NULL,              -- chữ thường, bỏ dấu
  address_text text,
  province text NOT NULL,
  map_url text CHECK (char_length(map_url) <= 500),
  lat numeric(9,6) CHECK (lat BETWEEN -90 AND 90),
  lng numeric(9,6) CHECK (lng BETWEEN -180 AND 180),
  merged_into uuid REFERENCES places(id),
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE stops (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  day_id uuid NOT NULL REFERENCES trip_days(id) ON DELETE CASCADE,
  place_id uuid REFERENCES places(id),
  position int NOT NULL,
  kind stop_kind NOT NULL DEFAULT 'other',
  start_time time,
  duration_min smallint CHECK (duration_min BETWEEN 5 AND 1440),
  note text CHECK (char_length(note) <= 1000),
  rating smallint CHECK (rating BETWEEN 1 AND 5),
  UNIQUE (day_id, position) DEFERRABLE INITIALLY DEFERRED
);

CREATE TABLE costs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  stop_id uuid NOT NULL REFERENCES stops(id) ON DELETE CASCADE,
  label text NOT NULL CHECK (char_length(label) <= 100),
  category text NOT NULL DEFAULT 'other',
  amount_vnd bigint CHECK (amount_vnd BETWEEN 0 AND 1000000000), -- NULL = chưa ghi giá, 0 = miễn phí
  amount_max_vnd bigint,
  unit cost_unit NOT NULL DEFAULT 'per_person',
  currency char(3) NOT NULL DEFAULT 'VND',
  price_date date NOT NULL DEFAULT current_date,
  CHECK (amount_max_vnd IS NULL OR (amount_vnd IS NOT NULL AND amount_max_vnd >= amount_vnd))
);

CREATE TABLE media (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  trip_id uuid NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  stop_id uuid REFERENCES stops(id) ON DELETE SET NULL,
  client_id uuid NOT NULL,              -- chống tải trùng khi gửi lại
  storage_key text NOT NULL,
  status media_status NOT NULL DEFAULT 'processing',
  kind text NOT NULL DEFAULT 'photo' CHECK (kind IN ('photo', 'menu', 'bill')),
  width int, height int,
  placeholder text,                     -- ảnh giữ chỗ rất nhỏ
  caption text CHECK (char_length(caption) <= 200),
  position int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (owner_id, client_id)
);
```

**Bảng tương tác, kiểm duyệt và chỉ mục**

```sql
CREATE TABLE trip_likes (
  trip_id uuid REFERENCES trips(id) ON DELETE CASCADE,
  user_id uuid REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (trip_id, user_id)
);
-- trip_saves, trip_follows ("mình đã đi theo", thêm note) có cùng dạng

CREATE TABLE comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id uuid NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  stop_id uuid REFERENCES stops(id) ON DELETE CASCADE,
  parent_id uuid REFERENCES comments(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 2000),
  created_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE TABLE price_votes (
  cost_id uuid REFERENCES costs(id) ON DELETE CASCADE,
  user_id uuid REFERENCES users(id) ON DELETE CASCADE,
  verdict text NOT NULL CHECK (verdict IN ('ok', 'changed')),
  new_amount_vnd bigint CHECK (new_amount_vnd BETWEEN 0 AND 1000000000),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (cost_id, user_id)
);

CREATE TABLE reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  target_type text NOT NULL CHECK (target_type IN ('trip', 'comment', 'media', 'place')),
  target_id uuid NOT NULL,
  reason text NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'actioned', 'dismissed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (reporter_id, target_type, target_id)
);

CREATE TABLE audit_log (
  id bigserial PRIMARY KEY,
  actor_id uuid,
  action text NOT NULL,
  target_type text NOT NULL,
  target_id uuid NOT NULL,
  detail jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Bảng tin: chỉ bài đã đăng, phân trang theo con trỏ (published_at, id)
CREATE INDEX trips_feed ON trips (published_at DESC, id DESC)
  WHERE status = 'published' AND deleted_at IS NULL;
CREATE INDEX trips_province_feed ON trips (province, published_at DESC, id DESC)
  WHERE status = 'published' AND deleted_at IS NULL;
CREATE INDEX trips_budget ON trips (total_per_person_vnd)
  WHERE status = 'published' AND deleted_at IS NULL;
CREATE INDEX trips_tags ON trips USING gin (tags);
CREATE INDEX trips_search ON trips USING gin (search_text gin_trgm_ops);
CREATE INDEX places_name_trgm ON places USING gin (name_norm gin_trgm_ops);
CREATE INDEX stops_day ON stops (day_id, position);
CREATE INDEX costs_stop ON costs (stop_id);
CREATE INDEX media_trip ON media (trip_id, position);
CREATE INDEX comments_trip ON comments (trip_id, created_at) WHERE deleted_at IS NULL;
```

**Những quyết định thiết kế cần giữ**

- **Tìm kiếm tiếng Việt không dấu.** Ứng dụng chuẩn hóa chuỗi (chuyển thường, bỏ dấu, đổi `đ` thành `d`, gộp khoảng trắng) mỗi khi ghi `search_text` và `name_norm`, và chuẩn hóa cả từ khóa người dùng gõ. Nhờ đó gõ “da lat” tìm được “Đà Lạt”, và không phụ thuộc hàm `unaccent` vốn không được đánh dấu bất biến để lập chỉ mục. Chuẩn hóa ở một hàm duy nhất, có bài kiểm thử.
- **Xóa mềm cho nội dung, xóa cứng cho dữ liệu cá nhân.** Bài và bình luận dùng `deleted_at` để khôi phục và điều tra khi bị báo cáo. Khi người dùng yêu cầu xóa tài khoản, xóa cứng qua `ON DELETE CASCADE`, kèm xóa file ảnh.
- **Bộ đếm lưu sẵn** (`like_count`, `save_count`, `copy_count`) được cập nhật trong cùng giao dịch với lượt thích hay lưu. Có job định kỳ đối chiếu lại để phát hiện lệch.
- **Phân trang theo con trỏ**, không dùng `OFFSET`: bảng tin luôn sắp theo `(published_at, id)` nên không bị trùng hoặc sót bài khi có bài mới xen vào.
- **Migration có thể hoàn tác** và được chạy thử trên bản sao dữ liệu trước khi áp vào sản phẩm.

## 8. API và kiến trúc

Phần diễn đàn dùng lại đúng các lớp đã có: `StoreAdapter` cho dữ liệu, `StorageAdapter` cho ảnh, `lib/permissions.ts` cho phân quyền, `lib/ratelimit.ts` cho giới hạn tần suất và `lib/validation.ts` cho kiểm tra dữ liệu. Lược đồ kiểm tra dùng chung giữa trình duyệt và server để hai bên không lệch nhau.

**Các endpoint**

| Method và đường dẫn | Quyền | Việc làm |
| --- | --- | --- |
| `GET /api/trips?cursor=&province=&budget_max=&days=&tag=&q=&sort=` | Công khai | Bảng tin, phân trang theo con trỏ |
| `GET /api/trips/[slug]` | Công khai (bài đã đăng) | Toàn bộ bài: ngày, điểm dừng, chi phí, ảnh |
| `POST /api/trips` | Đã đăng nhập | Tạo bản nháp rỗng |
| `PUT /api/trips/[id]/content` | Chủ bài | Lưu toàn bộ nội dung bản nháp, gửi kèm `version` |
| `POST /api/trips/[id]/publish` | Chủ bài | Kiểm tra đủ điều kiện rồi đăng |
| `POST /api/trips/[id]/unpublish` | Chủ bài | Đưa về bản nháp |
| `DELETE /api/trips/[id]` | Chủ bài | Xóa mềm |
| `POST /api/trips/[id]/copy` | Đã đăng nhập | Sao chép thành bản nháp của mình |
| `POST /api/trips/[id]/room` | Đã đăng nhập | Tạo kèo từ lịch trình |
| `PUT` và `DELETE /api/trips/[id]/like` và `/save` | Đã đăng nhập | Thích, lưu (lặp lại không tạo bản ghi thêm) |
| `POST /api/trips/[id]/comments` | Đã đăng nhập | Bình luận, có thể gắn vào một điểm dừng |
| `PUT /api/costs/[id]/vote` | Đã đăng nhập, không phải chủ bài | Báo giá còn đúng hoặc đã đổi |
| `POST /api/media/upload-url` và `POST /api/media` | Chủ bài | Xin URL tải lên và xác nhận ảnh, như mục 6 |
| `POST /api/reports` | Đã đăng nhập | Báo cáo bài, bình luận, ảnh, địa điểm |
| `GET /api/places/suggest?q=&province=` | Đã đăng nhập | Gợi ý địa điểm đã có khi nhập tên |

**Quy tắc kiến trúc**

- **Lưu bản nháp tự động, gửi cả cây dữ liệu.** Trình soạn gửi toàn bộ nội dung sau khoảng 2 giây ngừng gõ (một bài đầy đủ dưới 100 KB). Mỗi ngày, điểm dừng và chi phí có `id` do trình duyệt tạo sẵn.
- **Server so sánh theo `id`, không xóa rồi tạo lại.** Chỉ thêm cái mới, sửa cái đã đổi và xóa cái bị gỡ. Nếu xóa rồi tạo lại, bình luận và phiếu báo giá gắn với điểm dừng sẽ mất theo.
- **Khóa lạc quan.** Mỗi lần lưu gửi `version` hiện có; server chỉ chấp nhận khi trùng, rồi tăng lên 1. Lệch thì trả `409` kèm bản mới để giao diện hỏi người dùng giữ bản nào (ví dụ mở hai thiết bị cùng lúc).
- **Một giao dịch cho mỗi lần lưu.** Cập nhật ngày, điểm dừng, chi phí, `search_text` và `total_per_person_vnd` cùng một giao dịch, nếu không dữ liệu tính sẵn sẽ lệch.
- **Idempotency.** Các lệnh tạo (`POST`) nhận đầu `Idempotency-Key`; gửi lại cùng khóa thì trả kết quả cũ, không tạo thêm. Thích, lưu và báo giá dùng `PUT` nên tự an toàn khi lặp.
- **Đăng bài có kiểm tra điều kiện.** Cần ít nhất 1 ngày, 1 điểm dừng, tiêu đề, điểm đến, và mọi ảnh đã ở trạng thái `ready`. `slug` được tạo lúc đăng (bỏ dấu, thêm hậu tố ngẫu nhiên ngắn) và không đổi về sau để link không chết.
- **Sao chép không kéo theo ảnh và bình luận.** Bản sao giữ điểm dừng, địa điểm, ghi chú và chi phí với `price_date` cũ, còn ảnh là tài sản của người đăng gốc. Bản sao ghi `copied_from` để dẫn về bài gốc và tăng `copy_count`.
- **Lỗi trả về theo một dạng thống nhất:** `{ code, message, fields }`, với mã `code` ổn định để giao diện dịch sang thông báo tiếng Việt.
- **Bộ nhớ đệm.** Trang bài đã đăng được dựng sẵn phía server và làm mới theo thẻ (tag) mỗi khi chủ bài sửa, để người đọc chưa đăng nhập cũng vào nhanh. Bình luận và số thích tải riêng để không làm hỏng bộ nhớ đệm này.

**Không cần WebSocket cho diễn đàn.** Bình luận và lượt thích tải lại khi người dùng mở trang hoặc bấm làm mới. Chỉ chế độ “Đang diễn ra” của kèo mới cần thời gian thực.

**Tạo kèo từ lịch trình**

- Endpoint tạo phòng nhận `trip_id`, chụp lại (snapshot) ngày, điểm dừng và chi phí vào phòng, không liên kết sống. Bài gốc sửa sau đó không được làm đổi kế hoạch của nhóm đang đi.
- Phòng lưu `source_trip_id` để hiện dòng “dựa trên lịch trình của A”, và sau chuyến đi có nút đăng lại (mục 3).

## 9. Bảo mật, kiểm duyệt và pháp lý

Diễn đàn nhận nội dung từ người lạ, nên mọi đầu vào đều coi là không đáng tin và mọi quyền đều kiểm tra ở server. Phần pháp lý dưới đây có hai thay đổi mà các tài liệu trước chưa phản ánh, và bạn nên cho luật sư xem trước khi mở công khai.

**Bảo mật ứng dụng**

| Rủi ro | Biện pháp |
| --- | --- |
| XSS qua tiêu đề, ghi chú, bình luận | Chỉ hiển thị văn bản thuần qua cơ chế thoát ký tự của React, không dùng `dangerouslySetInnerHTML`. Nếu sau này cho phép định dạng, lọc bằng danh sách thẻ cho phép và cấm HTML thô. Thêm header `Content-Security-Policy` |
| IDOR (đổi `id` để xem hoặc sửa bài người khác) | Mỗi endpoint kiểm tra người gọi có phải chủ tài nguyên hay không, không chỉ kiểm tra đã đăng nhập. Bản nháp và bài ẩn của người khác trả `404`, không trả `403`, để không lộ việc bài có tồn tại. Có bài kiểm thử cho từng endpoint |
| Mass assignment (gửi thêm trường như `author_id`, `like_count`, `status`) | Lược đồ kiểm tra ở chế độ nghiêm ngặt, chỉ nhận danh sách trường cho phép; không bao giờ trải nguyên nội dung request vào câu lệnh ghi dữ liệu |
| CSRF | Cookie phiên `HttpOnly`, `Secure`, `SameSite=Lax`, cộng kiểm tra header `Origin` cho mọi yêu cầu thay đổi dữ liệu |
| SSRF | Giai đoạn đầu server không tự mở URL do người dùng cung cấp (mục 4) |
| Tải file độc hại | Theo mục 6: kiểm tra nội dung, mã hóa lại ở server, giới hạn điểm ảnh, không nhận SVG |
| Spam và quảng cáo lén | Giới hạn tần suất theo tài khoản và IP qua `lib/ratelimit.ts`; tài khoản mới bị giới hạn chặt hơn và chưa được để link trong bình luận; link người dùng đăng đều có `nofollow ugc`; phát hiện bài trùng nội dung |
| Lạm dụng phiếu báo giá và thích | Mỗi người một phiếu, chủ bài không tự bấm, tài khoản mới chưa được bấm, theo dõi bất thường theo từng quán |
| Lộ thông tin trong log | Không ghi mã phiên, token hoặc nội dung bài vào log lỗi; che các trường nhạy cảm trước khi gửi đi |
| Thao tác của quản trị viên | Mọi lần ẩn, xóa, gộp địa điểm, khóa tài khoản đều ghi `audit_log` kèm người thực hiện và lý do |

**Kiểm duyệt nội dung**

- Mỗi bài, bình luận, ảnh và địa điểm có nút **Báo cáo** với lý do chọn sẵn (spam, quảng cáo không gắn nhãn, thông tin sai, hình ảnh nhạy cảm, vi phạm quyền riêng tư hay bản quyền, khác). Mỗi người chỉ báo cáo một mục một lần.
- Khi có nhiều báo cáo từ nhiều tài khoản khác nhau, mục được **ẩn tạm thời chờ xem xét**, chứ không xóa. Ngưỡng ẩn đặt thấp cho nội dung nhạy cảm và cao hơn cho spam, để nhóm người có thể ác ý báo cáo hàng loạt không tự gỡ được bài hợp lệ.
- Quản trị viên có hàng chờ, thao tác gỡ, ẩn, khóa tài khoản; người đăng được thông báo lý do và có nút kháng nghị.
- **Nhãn “Hợp tác quảng cáo”** là ô bắt buộc khi đăng bài nếu quán, khách sạn hoặc tour có trả phí hoặc tặng miễn phí; nhãn hiện rõ trên bài.

**Pháp lý (chỉ là thông tin tham khảo, mình không phải luật sư)**

1. **Dữ liệu cá nhân đã đổi quy định.** Các tài liệu trước của chúng ta nhắc Nghị định 13/2023/NĐ-CP, nhưng theo bản tin của [PwC Việt Nam](https://www.pwc.com/vn/vn/publications/legal-news-brief/20260128-new-rules-personal-data-protection.html), Nghị định 356/2025/NĐ-CP hướng dẫn Luật Bảo vệ dữ liệu cá nhân có hiệu lực từ 01/01/2026 và **thay thế** Nghị định 13/2023. Các điểm được bài nêu có liên quan đến diễn đàn: sự đồng ý không được đặt sẵn theo mặc định (không tích sẵn ô đồng ý), giao diện đồng ý không được làm người dùng lẫn giữa đồng ý và từ chối, và thời hạn trả lời yêu cầu của chủ thể dữ liệu là tối đa 30 ngày (có thể gia hạn). Ảnh có khuôn mặt và lịch sử đi lại đều là dữ liệu cá nhân, nên cần nêu rõ mục đích sử dụng, cho người dùng xóa và rút lại đồng ý. Những nội dung như dữ liệu nhạy cảm, dữ liệu trẻ em, hình phạt, và miễn trừ cho doanh nghiệp nhỏ **mình chưa đọc được trong nguồn**, cần luật sư xác nhận.
2. **Quy định về tài khoản mạng xã hội có thể áp dụng.** Theo bài tổng hợp trên [LuatVietnam](https://luatvietnam.vn/tin-van-ban-moi/tu-25-12-2024-tai-khoan-mang-xa-hoi-da-xac-thuc-bang-so-dien-thoai-moi-duoc-dang-bai-186-99855-article.html), Nghị định 147/2024/NĐ-CP (hiệu lực đối với phần này từ 25/12/2024) yêu cầu nền tảng mạng xã hội xác thực tài khoản bằng số điện thoại di động Việt Nam (hoặc số định danh cá nhân), chỉ tài khoản đã xác thực mới được đăng bài và bình luận, lưu thông tin đăng ký và nhật ký đăng nhập ít nhất 2 năm, và tài khoản dưới 16 tuổi phải đăng ký theo thông tin cha mẹ hoặc người giám hộ. **Mình không xác nhận được diễn đàn của bạn có bị coi là mạng xã hội hay không**, và trang nguồn ghi nghị định này “hết hiệu lực một phần”, nên cần luật sư đối chiếu văn bản hiện hành, kể cả ngưỡng quy mô nếu có.
3. **Thiết kế để không bị kẹt.** Thêm cột `phone_verified_at` (không bắt buộc) vào `users`, và giữ các bản ghi hoạt động (giờ đăng, IP) trong bảng riêng dễ điều chỉnh thời hạn lưu. Lưu ý: xác thực số điện thoại bằng mã OTP thường phải dùng dịch vụ nhắn tin trả phí, trái với nguyên tắc hạn chế bên thứ ba.
4. **Điều khoản và chính sách.** Cần điều khoản sử dụng (người đăng là chủ ảnh, cấp quyền hiển thị, quy trình gỡ nội dung vi phạm) và chính sách quyền riêng tư nêu rõ dữ liệu thu thập, mục đích, thời hạn lưu và cách xóa.

## 10. Hiệu năng, tìm kiếm và SEO

Trang bài phải mở nhanh trên điện thoại Android tầm trung dùng 4G, vì đa số người đọc đến từ link dán trong Zalo hoặc Messenger. Các mục tiêu dưới đây là ngưỡng “tốt” theo Core Web Vitals; đo trên máy thật trước khi kết luận đạt.

| Chỉ số | Mục tiêu | Cách đạt |
| --- | --- | --- |
| LCP (ảnh hoặc tiêu đề lớn nhất hiện ra) | 2,5 giây trở xuống | Dựng trang sẵn ở server, ảnh bìa ưu tiên tải, đúng kích thước, CDN |
| INP (độ trễ khi bấm) | 200 mili giây trở xuống | Giữ JavaScript phía client nhỏ, không render cả trang trong luồng bấm |
| CLS (trang bị giật) | 0,1 trở xuống | Luôn khai báo `width` và `height` cho ảnh, đặt chỗ cho nội dung tải muộn |
| API bảng tin | Dưới 300 mili giây ở server | Một truy vấn có chỉ mục phù hợp, không truy vấn lặp theo từng bài |

**Ảnh và bảng tin**

- File ảnh đã xử lý có khóa UUID nên cache được lâu: `Cache-Control: public, max-age=31536000, immutable`. Ảnh đổi thì đổi khóa, không ghi đè.
- Thẻ bài trong bảng tin chỉ gồm ảnh bìa cỡ 400 px, tiêu đề, tỉnh, số ngày, ngân sách mỗi người, số thích. Không gửi toàn bộ chuyến đi trong danh sách.
- Một trang trả 12 đến 20 bài, tải thêm khi cuộn tới cuối (có nút “Xem thêm” dự phòng cho người dùng trình đọc màn hình).
- Trong môi trường serverless, dùng bộ gom kết nối cơ sở dữ liệu (connection pooler) để tránh cạn kết nối khi có nhiều người vào cùng lúc.
- Chạy `EXPLAIN ANALYZE` cho truy vấn bảng tin và tìm kiếm trên dữ liệu mẫu vài chục nghìn bài trước khi đóng tính năng; chỉ mục chỉ có ý nghĩa khi được kiểm chứng bằng dữ liệu lớn.

**Tìm kiếm tiếng Việt**

- Chuẩn hóa hai chiều (cả dữ liệu lưu và từ khóa gõ) bằng một hàm dùng chung, như mục 7. Bộ kiểm thử gồm ít nhất: “da lat”, “Đà Lạt”, “DA LAT”, “dalat”, gõ sai một ký tự, và “dà lạt” so với “đà lạt”.
- Truy vấn dùng độ giống trigram (`pg_trgm`), xếp hạng theo độ giống cộng độ mới của bài; bộ lọc theo tỉnh, ngân sách, số ngày, thẻ áp dụng cùng lúc.
- Khi số bài vượt khoảng vài trăm nghìn hoặc cần gợi ý gõ tự động mượt, cân nhắc một công cụ tìm kiếm riêng tự host (như Meilisearch hoặc Typesense). Con số này là ước lượng, cần đo lại.

**SEO và xem trước link**

- Trang bài đã đăng được dựng sẵn ở server, có `<title>` và mô tả riêng, `canonical`, `lang="vi"`. Bản nháp và bài ẩn có `noindex`.
- Thẻ Open Graph (tên bài, mô tả, ảnh bìa) phải nằm trong HTML server trả về, vì Zalo và Messenger không chạy JavaScript khi tạo bản xem trước. Ảnh xem trước chỉ dùng ảnh bìa của bài công khai.
- Dữ liệu có cấu trúc JSON-LD: `BreadcrumbList` và `ItemList` cho danh sách điểm dừng. Không có đảm bảo Google sẽ hiển thị kết quả đặc biệt, nên đây là việc làm sau khi các phần khác ổn.
- `sitemap.xml` chia trang khi nhiều bài; trang tỉnh và thẻ chỉ được cho lên chỉ mục khi có ít nhất vài bài, tránh trang mỏng nội dung.
- Link do người dùng đăng (bản đồ, ngoại trang) luôn có `nofollow ugc`.

## 11. Kiểm thử và vận hành

Một tính năng chỉ được coi là xong khi có bài kiểm thử cho các trường hợp biên và trường hợp bị tấn công, không chỉ cho đường chạy đúng. Đừng đuổi theo tỷ lệ phủ mã; ưu tiên các đường quan trọng dưới đây.

**Kiểm thử**

| Tầng | Phải kiểm tra |
| --- | --- |
| Đơn vị | Hàm chuẩn hóa tiếng Việt; tính tổng chi phí (giá `NULL`, giá `0`, khoảng giá, nhóm một người, không có chi phí); mã hóa và giải mã con trỏ; tạo `slug`; bộ kiểm tra link bản đồ với các cách vượt qua quen thuộc (`https://www.google.com.evil.com/maps`, `https://www.google.com@evil.com/maps`, `javascript:`, đường dẫn có link khác trong tham số) |
| Tích hợp (cơ sở dữ liệu thật) | Lưu nội dung theo `id` giữ nguyên bình luận và phiếu báo giá; khóa lạc quan trả `409`; đăng bài thiếu điều kiện bị từ chối; sao chép không kéo ảnh; xóa tài khoản xóa hết dữ liệu liên quan; các ràng buộc `CHECK` từ chối dữ liệu sai (khoảng giá ngược, vĩ độ ngoài miền); migration chạy lên và hoàn tác được |
| Phân quyền (theo bảng) | Với mỗi endpoint và mỗi vai trò (khách, người khác, chủ bài, quản trị), kết quả mong đợi. Đặc biệt: người A không đọc được, sửa được, xóa được bản nháp hay ảnh của người B |
| Bảo mật | Chuỗi XSS trong mọi trường văn bản phải hiện dưới dạng chữ; tải lên file `.exe` đổi đuôi, SVG, ảnh có điểm ảnh cực lớn; gửi thêm trường cấm (`author_id`, `status`); vượt giới hạn tần suất |
| Đầu cuối (Playwright, khung nhìn điện thoại) | Soạn bài kèm ảnh, đăng, xem khi chưa đăng nhập, thích, sao chép, tạo kèo từ lịch trình; mất mạng giữa lúc tải ảnh rồi có mạng lại |
| Hiệu năng | Nạp 50.000 bài mẫu, đo thời gian bảng tin và tìm kiếm; chạy Lighthouse trên trang bài và bảng tin trong CI với ngưỡng ở mục 10 |
| Trợ năng | Chạy `axe` trên các trang chính; thao tác được bằng bàn phím; ảnh có mô tả |

**Quy trình CI**

- Mỗi lần gửi mã: kiểm tra kiểu, lint, kiểm thử đơn vị và tích hợp, build, chạy migration thử trên cơ sở dữ liệu trống, quét bí mật (secret scan) và kiểm tra lỗ hổng thư viện (`npm audit`).
- Migration theo kiểu “mở rộng rồi thu hẹp”: thêm cột mới và cho mã cũ lẫn mới cùng chạy được, rồi mới xóa cột cũ ở lần phát hành sau. Không bao giờ xóa cột trong cùng lần triển khai với mã dùng cột đó.

**Vận hành**

| Mục | Cách làm |
| --- | --- |
| Nhật ký | Dạng có cấu trúc, mỗi request có mã `request_id`; không ghi token hay nội dung nhạy cảm |
| Theo dõi lỗi | Một công cụ gom lỗi (dịch vụ ngoài như Sentry, hoặc tự host như GlitchTip nếu muốn ít bên thứ ba) |
| Số đo cần theo dõi | Tỷ lệ tải ảnh lỗi, thời gian xử lý ảnh, độ dài hàng đợi, tỷ lệ lỗi 5xx, độ trễ p95 của bảng tin, dung lượng lưu trữ tăng theo tuần |
| Cảnh báo | Ảnh ở trạng thái `processing` quá 10 phút; tỷ lệ lỗi vượt ngưỡng; dung lượng lưu trữ chạm 80% hạn mức |
| Sao lưu | Sao lưu cơ sở dữ liệu mỗi ngày, **khôi phục thử mỗi tháng một lần**; bản sao lưu không được giữ lâu hơn thời hạn xóa dữ liệu đã cam kết với người dùng |
| Công tắc khẩn cấp | Cờ tính năng (feature flag) tắt nhanh việc đăng bài, tải ảnh hoặc toàn bộ diễn đàn khi bị tấn công hoặc lỗi nặng |
| Quy trình xử lý lạm dụng | Tài liệu viết sẵn: cách ẩn hàng loạt bài của một tài khoản, khóa tài khoản, gỡ ảnh và xóa bộ nhớ đệm CDN |
| Job định kỳ | Dọn ảnh mồ côi sau 24 giờ, đối chiếu bộ đếm lưu sẵn, xóa dữ liệu tài khoản đã yêu cầu xóa; mỗi job có kiểm thử và cảnh báo khi ngừng chạy |

## 12. Lộ trình

Làm theo thứ tự bốn giai đoạn, và chỉ sang giai đoạn sau khi qua cổng của giai đoạn trước. Giai đoạn 1 đủ để người dùng đăng và đọc lịch trình; phần giữ chân người dùng nằm ở giai đoạn 2 và 3.

*Diagram: Bốn giai đoạn, mỗi giai đoạn chỉ qua cổng khi đạt tiêu chí (lộ trình · 4 giai đoạn, 4 cổng)*

- **Giai đoạn 3 phụ thuộc** chế độ “Đang diễn ra” và album kỷ niệm đã thiết kế ở tài liệu trước, vì đăng lại từ album cần album tồn tại.
- **Ưu tiên nền tảng ở giai đoạn 1:** sơ đồ dữ liệu, bộ kiểm tra dùng chung, phân quyền và quy trình tải ảnh. Sửa những thứ này sau khi có dữ liệu thật tốn kém hơn nhiều so với làm đúng từ đầu.
- **Nghĩa vụ pháp lý** (mục 9) phải được làm xong trước khi mở cho người ngoài nhóm đăng bài, không đợi đến giai đoạn cuối.
