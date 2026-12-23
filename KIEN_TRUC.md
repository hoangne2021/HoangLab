# Kiến trúc hệ thống & Kết quả thực nghiệm — HoangLab

## 1. Kiến trúc tổng thể

Bản [Netlify](https://hoanglab.netlify.app/) dùng cùng giao diện React. Netlify Functions xử lý suy luận với tham số xuất từ Python. Netlify Blobs tách dữ liệu theo mã tài khoản, dùng đọc nhất quán mạnh và điều kiện ETag khi ghi. Khi đăng nhập bằng tài khoản quản trị, giao diện tự chuyển tới /db. Máy chủ xác minh vai trò từ bản ghi tài khoản ở mỗi yêu cầu. Sáu bảng của Database Explorer hỗ trợ đọc và xuất dữ liệu. Người dùng không thể tự cấp quyền qua đăng ký. Mô tả Gateway và SQL bên dưới áp dụng cho bản Python.

**HoangLab** sử dụng kiến trúc **Modular Gateway + Lazy ASGI / Microservice**:

- **Frontend (`frontend/src` → `web/`)**: React 19 + TypeScript + Vite.
  - **Trang bìa Showreel Video (`Cover.tsx`)**: Màn hình mở đầu mặc định khi truy cập `/` phát video **Showreel 12 giây** (`hoanglab-showreel.mp4`) tổng quan 4 dự án, chuyển chương nhanh, chuyển đổi sang chân dung `hoang-cover.webp` và truy cập nhanh các mô hình (hoặc Database Viewer khi đăng nhập Admin).
  - **Cài đặt, Song ngữ & Chiều sâu trường ảnh (`i18n.ts`, `AmbientStage.tsx`, `Lab.tsx`)**: Hỗ trợ chuyển đổi tức thì **Tiếng Việt / English**, **Sáng / Tối**, **Hiệu ứng Đầy đủ / Giảm nhẹ**, **Bố cục Lưới / Danh sách** và bật/tắt Trang bìa khởi động. Mỗi tab DA có lớp loang màu chủ đề cùng 7 phần tử vector chuyển động nổi 3 lớp chiều sâu DoF (xa `blur 5px`, giữa `blur 1px`, tiền cảnh `blur 3.5px`).
  - **Nhập liệu `+/-`, Trình phát Video DA3 & Lịch sử gắn sao (`Experiments.tsx`, `shared.tsx`)**: Nâng cấp nút điều chỉnh bước nhảy `+/-` (`NumberStepper`) tại DA1, DA2, DA3; chế độ phát lại DA3 tự động phát liên tục dạng video có tua nhanh `1x/2x/3x`, tạm dừng, tua ngược/tới 6 giờ; lưu lịch sử suy luận và lọc/đánh dấu nhiều mẫu sao ngay trong từng tab cùng bộ xuất JSON / CSV / In PDF.
  - **Database Explorer phân quyền Admin (`DatabaseView.tsx`)**: Ẩn hoàn toàn trên điều hướng đối với khách và thành viên thường; chỉ hiển thị khi đăng nhập tài khoản có quyền `admin` để xem, lọc, tìm kiếm, xuất bảng dữ liệu và xóa log trên bản Python.
- **API Gateway và SSO (`gateway.py`, `sso/`)**: FastAPI phục vụ tệp tĩnh SPA (`/`, `/cover`, `/db`, `/da1`–`/da4`), bảo vệ CSRF qua header `X-HoangLab-Request`, xác thực phiên, **đổi mật khẩu (`POST /api/change-password`)**, khóa quyền Admin (`/api/db/*` trả HTTP 403 nếu không phải `admin`), định tuyến tới 4 mô đun ML và tự động ghi log lịch sử suy luận vào `prediction_logs`.
- **4 Dịch vụ ML độc lập (`da1`..`da4`)**: Có thể chạy trong cùng tiến trình (ASGI lười tải bằng `@lru_cache`, tối ưu RAM < 512MB cho Render Free) hoặc tách thành 4 dịch vụ HTTP qua `DA1_URL`..`DA4_URL` / Docker Compose.

---

## 2. Thiết kế Cơ sở dữ liệu (PostgreSQL & SQLite)

`storage.py` tự động chuyển đổi giữa **Render PostgreSQL** (khi có biến `DATABASE_URL`) và **SQLite thống nhất** (`state/hoanglab.sqlite` khi chạy local):

| Bảng | Nguồn | Vai trò & Trường chính |
| --- | --- | --- |
| `users` | PostgreSQL / `hoanglab.sqlite` | Tài khoản người dùng (`uid`, `name` duy nhất không phân biệt hoa thường, `role` là `'admin'`/`'user'`, `salt`, `password_hash` scrypt, `created_at`). Chỉ tạo tài khoản Admin mới khi cấu hình `ADMIN_USER` / `ADMIN_PASSWORD`. Mật khẩu và salt bị ẩn hoàn toàn ở API xem DB. |
| `sessions` | PostgreSQL / `hoanglab.sqlite` | Phiên đăng nhập (`token` băm SHA-256, `uid`, `expires` 24 giờ, `created_at`). |
| `saved_samples` | PostgreSQL / `hoanglab.sqlite` | Mẫu đầu vào chuẩn của người dùng theo từng cặp khóa `(uid, project)`. |
| `starred_items` | PostgreSQL / `hoanglab.sqlite` | Danh sách nhiều mẫu gắn sao (`id`, `uid`, `project`, `label`, `input_json`, `output_json`, `created_at`) phục vụ lọc và khôi phục 1-click. |
| `prediction_logs` | PostgreSQL / `hoanglab.sqlite` | Lịch sử các lần suy luận (`id`, `project`, `uid`, `actor`, `input_json`, `output_json`, `latency_ms`, `created_at`), tự giữ tối đa 2.000 bản ghi mới nhất cho mỗi cặp uid và project. |
| `movie`, `neighbor` | `da4/results/catalog.sqlite` (Read-only) | 9.742 bộ phim và 45.324 cạnh tương đồng kNN phục vụ tìm kiếm & gợi ý tốc độ cao. |

---

## 3. Hợp đồng API

| Đường dẫn | Phương thức | Mô tả |
| --- | --- | --- |
| `/api/health` | GET | Trạng thái hệ thống, loại Database (`postgresql`/`sqlite`) và chế độ định tuyến 4 mô hình |
| `/api/daN/info`, `/api/daN/health` | GET | Metadata, chỉ số đánh giá và trạng thái mô đun `N ∈ {1..4}` |
| `/api/da1/predict` | POST | `{"x":[5.1,3.5,1.4,0.2]}` → `label`, `p`, `species`, `confidence`, `margin`, `decision_scores`, `centroid_distances` |
| `/api/da2/predict` | POST | `{"x":[...30 floats...]}` → `label`, `p`, `diagnosis`, `decision_margin`, `risk_level`, `top_features` (Z-score) |
| `/api/da3/predict` | POST | `{"station":3,"hour":74,"value":80}` → `forecast`, `current`, `delta`, `aqi_band`, `models`, `window_stats` |
| `/api/da3/live?station=3` | GET | Lấy luồng mô phỏng thời gian thực (yêu cầu ≥ 25 giờ liên tiếp) |
| `/api/da4/search?q=Toy` | GET | Tìm tối đa 12 phim theo tên |
| `/api/da4/predict` | POST | `{"id":1,"limit":10}` → `movie`, `items`, `analytics` (độ tương đồng TB, thể loại trùng khớp) |
| `/api/change-password` | POST | Đổi mật khẩu tài khoản đang đăng nhập (kiểm tra `current_password`, tạo `salt` scrypt mới) |
| `/api/{project}/history` | GET | Lấy lịch sử suy luận & danh sách mẫu gắn sao cho dự án (`da1`..`da4`) |
| `/api/{project}/history/{id}` | DELETE | Xóa đúng một phiên thuộc tài khoản hiện tại và dự án đang chọn |
| `/api/{project}/history` | DELETE | Xóa toàn bộ phiên của tài khoản trong một dự án |
| `/api/history` | DELETE | Xóa lịch sử 4 dự án của tài khoản hiện tại, giữ mẫu lưu và sao |
| `/api/{project}/stars`, `/api/{project}/stars/{star_id}` | POST / DELETE | Thêm hoặc xóa mẫu đánh dấu sao của người dùng |
| `/api/db/overview` | GET | Thống kê động cơ DB và số dòng từng bảng (chỉ `role='admin'`, trả 403 nếu không phải Admin) |
| `/api/db/table/{name}` | GET | Đọc bảng (`prediction_logs`, `saved_samples`, `starred_items`, `users`, `catalog_movies`, `catalog_neighbors`) có phân trang & tìm kiếm (chỉ `admin`) |
| `/api/db/export/{name}` | GET | Tải dữ liệu bảng dưới dạng CSV (UTF-8 BOM) hoặc JSON (chỉ `admin`) |
| `/api/db/logs` | DELETE | Xóa lịch sử suy luận (chỉ `admin`, yêu cầu header `X-HoangLab-Request: 1`) |

---

## 4. Kết quả thực nghiệm các mô hình

- **DA1 · Iris (Linear SVM)**: 150 mẫu, 4 đặc trưng. Kiểm tra chéo phân tầng 5 phần đạt **98,67%** (`[1.0, 1.0, 0.9333, 1.0, 1.0]`).
- **DA2 · Wisconsin (SVM RBF, `C=10, γ=0.01`)**: Huấn luyện 455 mẫu, kiểm thử 114 mẫu. Accuracy **97,37%** (111/114), Sensitivity **97,62%**, Specificity **97,22%**, ROC-AUC **0,9967**, F1 **0,9647** (1 âm tính giả mẫu #73, 2 dương tính giả).
- **DA3 · AirScope (UCI Beijing 420.768 dòng, 12 trạm, 52 đặc trưng)**: Kiểm thử trên 49.095 mẫu (09/2016–02/2017): Stacking đạt **MAE = 9,810**, **RMSE = 19,267 µg/m³**, **R² = 0,9623**, giảm **16,2%** RMSE so với mốc Persistence (**22,986 µg/m³**).
- **DA4 · MovieMatch (MovieLens 100.836 lượt chấm, 610 người, 9.742 phim)**: 2.269 phim đủ điều kiện gợi ý, 45.324 cạnh tương đồng. Trên 7.312 truy vấn kiểm thử, Hit Rate@10 đạt **60,81%** và độ phủ **1.870** phim (gấp 170 lần so với baseline Popular chỉ phủ 11 phim). Popular có Hit Rate@10 cao hơn (80,51%).
