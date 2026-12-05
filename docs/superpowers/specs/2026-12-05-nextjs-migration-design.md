# Chuyển frontend sang Next.js: thiết kế

## Mục đích

Trang công khai phải có nội dung thật trong HTML để lên Google tốt. Hiện HTML chỉ có tiêu đề và mô tả, thân trang rỗng cho tới khi JavaScript chạy.

## Mục tiêu

- Next.js bản mới nhất đã vá lỗi bảo mật (lúc viết: 16.5.0; kiểm tra lại advisory và `npm audit` khi bắt đầu và trước khi phát hành). Kéo theo React 19.
- Đích đến là Next thuần: App Router, bỏ hẳn `react-router-dom` và Vite.
- Trang công khai render ở server.
- Phần đang CSR giữ nguyên logic, chỉ đổi phần điều hướng và khai báo trang.
- Giữ nguyên mọi tính năng, đường dẫn, giao diện và chữ trên màn hình.

## Không làm

- Không đổi cách đăng nhập (token, refresh cookie, OAuth, guard).
- Không viết lại backend, không đổi hình dạng API đang có (chỉ thêm).
- Không thiết kế lại giao diện, không thêm tính năng.
- Không tối ưu toàn hệ thống trong đợt này.

Thất bại nếu: người dùng bị đăng xuất hàng loạt, mất bài đang làm, mất một tính năng hay đường dẫn cũ, hoặc thứ hạng tìm kiếm tụt vì đổi URL.

## Các cách đã cân nhắc

| Cách | Được | Mất |
|---|---|---|
| 1. Bọc app cũ trong Next, SSR dần | Ít rủi ro, đưa lên từng phần | Hai hệ điều hướng trong một app |
| **2. Chuyển hẳn sang App Router (đã chọn)** | Code đồng nhất, một kiểu duy nhất | Phải sửa điều hướng cả app, đưa lên một lần |
| 3. Hai app song song | App cũ gần như không đụng | Hai bản build, trùng component |

Chủ dự án chọn cách 2 vì không muốn trộn react-router với Next.

## Cách render

| Đường dẫn | Cách render |
|---|---|
| `/mon/[code]`, `/kho-de`, `/learn`, `/learn/[code]`, `/flashcard` (danh sách môn) | Server, có dữ liệu thật, ISR |
| `/features`, `/pro`, `/changelog`, `/chinh-sach`, `/dieu-khoan`, `/bao-mat`, `/thanh-toan-hoan-tien` | Server, tĩnh hoặc ISR |
| `/` | Phần giới thiệu cho khách render ở server; lời chào và màn làm bài chạy ở trình duyệt |
| `/exam/*`, `/attempts/*`, `/flashcard/[code]`, `/learn/lessons/*`, `/account/*`, `/admin/*`, `/deposit/[code]` | CSR như hiện nay |
| Đăng nhập, đăng ký, quên/đặt lại mật khẩu, xác minh email, huỷ nhận thư, GitHub callback | CSR như hiện nay, vẫn có tiêu đề và mô tả từ server |

Trong trang server, phần phụ thuộc người dùng (giá ưu đãi, trạng thái đã sở hữu, nút mua) tải ở trình duyệt. HTML server luôn là bản dành cho khách.

## SEO

- `generateMetadata` lấy từ `seo.config.ts` (vẫn là một nguồn duy nhất): title, description, canonical, Open Graph, Twitter, robots.
- Giữ URL có dấu `/` cuối cho khớp canonical và sitemap đã được index.
- `sitemap` và `robots` sinh bằng Next, gồm đủ trang môn. `/learn` và `/learn/[code]` được mở cho index và có trong sitemap; nội dung bài vẫn phải đăng nhập.
- Dữ liệu có cấu trúc (JSON-LD): Organization, WebSite, BreadcrumbList cho trang môn và Bí Kíp.
- Trang môn không tồn tại trả HTTP 404 thật.
- Giữ file xác minh Google, `llms.txt`, manifest PWA, ảnh chia sẻ, GTM.
- Font qua `next/font`; ảnh trang công khai có kích thước cố định để không xô bố cục.

## Điểm bắt buộc giữ đúng

1. `/` và `/exam/[id]` dùng chung một thể hiện của màn làm bài (layout chung), đổi địa chỉ không mất bài.
2. Cùng domain và cùng khoá `localStorage`/`sessionStorage`, nên không ai bị đăng xuất.
3. `AuthContext` hiện đọc token ngay lúc render đầu. Server không có token nên phải dời việc đọc sang sau khi trang hiện ở trình duyệt. Đây là thay đổi duy nhất trong phần đăng nhập, hành vi giữ nguyên. Theme và giao diện mùa xử lý tương tự.
4. Năm chỗ truyền `state` khi chuyển trang (quay lại trang cũ sau đăng nhập, tiếp tục bài đang dở) phải có cách thay thế giữ đúng hành vi.
5. Đường dẫn cũ vẫn chuyển hướng: `/fetch`, `/account/catalog`, `/account/chapters`, `/account/pe`, `/exam/[id]/view`, `/admin/settings`, `/admin/crawler`, `/admin/fuo-sources`.
6. Service worker đổi tên cache và đường dẫn tệp tĩnh (`/_next/static/`), xoá cache cũ.
7. Biến môi trường `VITE_*` đổi sang `NEXT_PUBLIC_*`.
8. Server Next gọi API công khai sẽ dồn về một địa chỉ và dính giới hạn tốc độ. Backend cần cho phép cuộc gọi nội bộ từ chính máy chủ, không nới giới hạn cho người ngoài.
9. API lỗi lúc render: giữ bản ISR cũ; không cache trang rỗng hay trang 404 giả.

## Tối ưu

Chỉ trong các trang được SSR và API chúng gọi: bớt truy vấn thừa và N+1, kiểm tra index bằng EXPLAIN, cache ở Next, giảm JavaScript gửi xuống. Ghi số đo trước và sau.

## Vận hành

- Next chạy `standalone` thành một tiến trình PM2 riêng trên VPS, Nginx phục vụ `fepass.top`; `api.fepass.top` giữ nguyên.
- Bỏ quy trình zip lên hosting tĩnh; viết quy trình deploy mới. Hosting cũ giữ nguyên để quay lại bằng cách trỏ DNS.
- Đo RAM còn trống trên VPS trước khi chuyển.
- Không deploy, không đổi DNS khi chủ dự án chưa yêu cầu.

Trong lúc chuyển, chủ dự án không thêm tính năng mới.

## Trình tự và kiểm chứng

0. Lập danh sách mọi đường dẫn và tính năng làm checklist; đo Lighthouse hiện tại.
1. Dựng Next, cấu hình, layout, provider.
2. Chuyển điều hướng và toàn bộ trang CSR theo nhóm (đăng nhập, làm bài, tài khoản, quản trị).
3. SSR và SEO cho trang công khai.
4. Tối ưu.
5. PWA, redirect, deploy script, rà soát theo checklist.

Làm trên một nhánh tích hợp; `main` vẫn deploy được bản cũ cho tới khi chuyển. Mỗi giai đoạn phải qua type-check, build và checklist tay. Dự án chưa có test tự động: thêm một bài kiểm tra khói (mọi đường dẫn trả đúng mã trạng thái, trang công khai có title, canonical và nội dung trong HTML).

## Để người làm quyết định

Cấu trúc thư mục `app/`, thời gian ISR của từng trang, cách thay `state` điều hướng, cách chia PR.

## Các quyết định mặc định (người viết đề xuất, chủ dự án có thể đổi)

- Người đã đăng nhập không được thấy thoáng giao diện khách: một script chạy trước khi vẽ đánh dấu "có token", CSS giữ chỗ cho khối phụ thuộc người dùng. Nội dung SEO vẫn nằm trong HTML.
- Dữ liệu công khai được làm mới theo chu kỳ vài phút, không cần backend gọi sang Next. Môn mới có trang mà không phải build lại.
- Build ở máy phát triển (đúng nền tảng Linux) hoặc CI rồi đưa bản `standalone` lên VPS. Nếu RAM không đủ để chạy: thêm swap trước, rồi mới tính nâng máy.
