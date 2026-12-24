# HoangLab · Hệ thống 4 ứng dụng Học máy

**[Mở HoangLab trên Netlify](https://hoanglab.netlify.app/)** · [Iris](https://hoanglab.netlify.app/da1) · [Wisconsin](https://hoanglab.netlify.app/da2) · [AirScope](https://hoanglab.netlify.app/da3) · [MovieMatch](https://hoanglab.netlify.app/da4)

**Nguyễn Minh Hoàng** · MSSV 3110524013 · Lớp 24CKDL  
Trường Đại học Sư phạm – Đại học Đà Nẵng

Hệ thống web tương tác tích hợp 4 bài toán Học máy hoàn chỉnh, mặc định mở **Trang bìa (Cover Page)** kèm **Video Showreel**, **Cài đặt cá nhân hóa** (Dark Mode, Song ngữ Việt–Anh, tùy chỉnh Animation), **hiệu ứng chiều sâu trường ảnh (DoF)** theo chủ đề từng dự án, **nút `+/-` chỉnh số liệu**, **Lịch sử dự đoán & Đánh dấu sao (★)**, **Đổi mật khẩu**, **Admin Database Explorer** (Netlify Blobs, PostgreSQL hoặc SQLite) và **Đầu ra ngoài web**.

| Dự án | Mô hình & Thuật toán | Tính năng & Đầu ra nổi bật |
| --- | --- | --- |
| **DA1 · Iris** (`/da1`) | Linear SVM (One-vs-One + Platt Calibration) | Nền loang tím + hoa Iris chuyển động DoF 3 lớp; nút `+/-` chỉnh số đo; xác suất, độ tin cậy, khoảng cách tâm cụm; gắn sao & xuất JSON/CSV/PDF. |
| **DA2 · Wisconsin** (`/da2`) | RBF SVM (`C=10, γ=0.01`) + StandardScaler | Nền hồng + tế bào chuyển động DoF; nút `+/-` cho 30 đặc trưng; mức nguy cơ, biên quyết định RBF, Top 6 Z-score `σ`, ma trận nhầm lẫn. |
| **DA3 · AirScope** (`/da3`) | Ensemble Stacking (RF + ExtraTrees + HistGB + Ridge) | Nền xanh khí quyển + hạt gió DoF; trình phát lại dạng Video tự động phát (Tạm dừng, Tua ngược/tới 6h, tốc độ **1x / 2x / 3x**); nút `+/-` kịch bản PM2.5; mức AQI & 5 mô hình. |
| **DA4 · MovieMatch** (`/da4`) | Item-based kNN (Mean-centered Cosine + Shrinkage) | Nền cam điện ảnh + khung phim DoF; KPI tương đồng, thể loại trùng khớp, gắn sao phim & xuất CSV/JSON/PDF. |
| **Admin Database** (`/db`) | Netlify Blobs / PostgreSQL (`DATABASE_URL`) / SQLite (`hoanglab.sqlite`) | **Chỉ tài khoản quản trị được xem dữ liệu**. Xem bảng `prediction_logs`, `starred_items`, `saved_samples`, `users` (ẩn mật khẩu), `catalog_movies`, `catalog_neighbors` & tải CSV/JSON. |

---

## Cấu trúc thư mục và cách chấm thử

Thư mục `py/` trong bài nộp tương ứng với thư mục gốc của [GitHub](https://github.com/hoangne2021/HoangLab). Các đường dẫn và lệnh sau tính từ đây. Tài liệu của bài nộp nằm ở `../document/tieu-luan/` và `../document/slide/`.

| Đường dẫn | Nội dung và điểm bắt đầu |
| --- | --- |
| `da1/` | Iris. `train.py` tạo mô hình tuyến tính và kết quả kiểm tra chéo trong `iris.json`. `api.py` nhận bốn số đo. |
| `da2/` | Wisconsin. `scripts/train.py` chuẩn hóa, chọn tham số SVM rồi xuất `artifacts/`. Xem các nhãn và xác suất trong `holdout.csv`. |
| `da3/` | AirScope. `uci.zip` chứa dữ liệu gốc. `app/features.py` tạo biến theo giờ, `training/train.py` huấn luyện và `artifacts/` lưu mô hình, số liệu, đoạn phát lại. |
| `da4/` | MovieMatch. `data/` chứa MovieLens và điều khoản sử dụng. `scripts/build_recommendations.py` tạo các gợi ý. `build_db.py` tạo danh mục chỉ đọc trong `results/catalog.sqlite`. |
| `frontend/`, `web/` | Mã nguồn React tại `frontend/src/`, tài nguyên tại `frontend/public/`. Thư mục `web/` đã biên dịch sẵn để chạy ngay với Python. |
| `gateway.py`, `service.py`, `common.py` | Web trung tâm, định tuyến đến từng mô hình, kiểm tra đầu vào, phản hồi và quyền truy cập. Có thể chạy cùng tiến trình hoặc tách thành bốn dịch vụ. |
| `sso/`, `storage.py` | Dịch vụ đăng nhập chung của bản Python. Router xử lý đăng ký, đăng nhập, phiên, đổi mật khẩu và đăng xuất. Tầng lưu trữ quản lý tài khoản, phiên, lịch sử và mẫu cá nhân. |
| `netlify/`, `netlify.toml` | Cấu hình bản công khai. `functions/api.mjs` nhận yêu cầu, `lib/api.mjs` quản lý phiên dùng chung, `lib/database.mjs` phục vụ quản trị, `lib/models.mjs` và `model/` phục vụ suy luận. |
| `scripts/`, `tests/` | `python scripts/check_report.py` tái tính các bảng chính từ kết quả đã lưu, chỉ cần thư viện chuẩn. `tests/test_lab.py` và `tests/netlify.test.mjs` kiểm tra API và mô hình. |
| Các tệp ở gốc | `run.py` khởi động hệ thống. `train.py` dùng khi cần huấn luyện lại. `export_edge.py` xuất tham số, `batch_export.py` xuất kết quả. Xem thêm `KIEN_TRUC.md`, `Dockerfile` và `compose.yaml`. |

Để kiểm tra đăng nhập dùng chung (SSO), tạo một tài khoản thử từ DA1, dự đoán một bông hoa, rồi chuyển đến DA2, DA3 và DA4 trong cùng trình duyệt. Cả bốn ứng dụng nhận cùng một phiên trên tên miền hiện tại. Khi đăng xuất, phiên dùng chung kết thúc. Dữ liệu khách nằm trên trình duyệt. Tài khoản trực tuyến độc lập với bản Python.

### Quản trị Netlify

Chọn **Quản trị** trên trang bìa hoặc vào [Database Explorer](https://hoanglab.netlify.app/db). Dùng mật khẩu của tài khoản quản trị đã cấp trên Netlify. Bản Python có tài khoản và mật khẩu riêng. Nếu trình duyệt điền mật khẩu cũ, hãy xóa giá trị đó và nhập lại. Sau khi máy chủ xác nhận phiên quản trị, trang mở bảng người dùng. Bạn cũng có thể mở lại Database từ menu tài khoản. Để thay mật khẩu, chọn tên tài khoản rồi chọn **Đổi mật khẩu**.

Máy chủ kiểm tra quyền quản trị cho từng yêu cầu đọc và ghi. Sáu bảng cho phép tìm kiếm, phân trang và xuất CSV hoặc JSON. Các giá trị xác thực và phiên không nằm trong bảng xuất. Lịch sử, sao và mẫu lưu thuộc về từng tài khoản. Bản Netlify không hỗ trợ xóa nhật ký của nhiều người từ trang quản trị.

Chỉ chủ sở hữu một bản triển khai mới cần cấp quyền lần đầu. Triển khai mã nguồn, cài và đăng nhập Netlify CLI, liên kết đúng site, rồi chạy `node scripts/create-netlify-admin.mjs SITE_ID /duong/dan/rieng/admin.txt`. Thay hai tham số bằng ID site và đường dẫn mới ngoài kho mã nguồn trên máy cá nhân. Công cụ chỉ tạo khi tên còn trống. Đổi mật khẩu sau khi đăng nhập. Tuyệt đối không đưa tệp mật khẩu, dữ liệu người dùng hay mã truy cập vào bài nộp.

#### Kiểm tra và chỉnh sửa dữ liệu trên web

1. Sau khi đăng nhập HoangLab trên cùng trình duyệt, mở [DA1](https://hoanglab.netlify.app/da1). Chọn một mẫu hoa, bấm **Dự đoán loài hoa** và ghi nhớ bốn số đo. Khách chỉ lưu lịch sử trên trình duyệt.
2. Mở [Database](https://hoanglab.netlify.app/db) bằng tài khoản quản trị. Trong **Lịch sử dự đoán**, chọn **DA1**, nhập tên đăng nhập và bấm **Tìm kiếm**. Đối chiếu thời điểm tạo và số đo. Có thể xuất CSV hoặc JSON trước khi chỉnh sửa.
3. Chọn **Sửa** ở đầu dòng, điều chỉnh số đo, bấm **Lưu thay đổi** rồi **Làm mới**. Kiểm tra đầu vào mới, kết quả tính lại và cột **Lần sửa cuối**. Nếu có người vừa cập nhật bản ghi, hãy tải lại để xem giá trị mới trước khi sửa tiếp.
4. Để dọn phiên thử, chọn **Xóa** trên đúng dòng rồi **Xác nhận xóa**. Việc xóa một bản ghi không thể hoàn tác. Các mẫu gắn sao và mẫu lưu nhanh độc lập với lịch sử.

| Bảng trên Netlify | Thao tác của quản trị viên |
| --- | --- |
| Tài khoản | Chỉnh tên hiển thị, khóa hoặc mở khóa thành viên. Khóa sẽ kết thúc phiên đăng nhập. Không thể khóa quản trị viên, cấp quyền, đổi tên đăng nhập hay mật khẩu của người khác. Bản xuất tài khoản chỉ gồm tên đăng nhập, vai trò và ngày tạo. |
| Lịch sử dự đoán | Sửa đầu vào để hệ thống chạy lại mô hình và thay kết quả trong chính phiên đó. Thời gian tạo giữ nguyên. Có thể xóa từng phiên. |
| Mẫu gắn sao | Đổi nhãn hoặc xóa từng mẫu. |
| Mẫu lưu nhanh | Sửa số đo Iris, mã mẫu Wisconsin, trạm và giờ AirScope hoặc mã phim MovieLens. Có thể xóa từng mẫu. |
| Danh mục phim và đồ thị láng giềng | Tra cứu và xuất dữ liệu. Hai bảng chỉ đọc này nằm trong gói mô hình DA4. |

Chủ dự án có thể [mở Netlify Blobs](https://app.netlify.com/projects/hoanglab/blobs) bằng tài khoản Netlify có quyền trên dự án. Vào **Data & Storage → Blobs → hoanglab-v1 → data/**. Mỗi tệp tương ứng với một tài khoản từng ghi dữ liệu. Tải tệp để xem dữ liệu JSON của từng dự án với các mục `history`, `stars` và `item`. Khóa tệp là mã nội bộ. Để tìm theo tên đăng nhập, dùng Database trên HoangLab. Không chia sẻ tệp dữ liệu tài khoản hoặc phiên đăng nhập. Xem [hướng dẫn Netlify Blobs](https://docs.netlify.com/build/data-and-storage/netlify-blobs/#netlify-blobs-ui).

## 1. Dự đoán và quản lý lịch sử

Có thể thử cả bốn dự án ngay khi mở web. Hãy dùng dữ liệu mẫu trong Wisconsin và tránh nhập thông tin của bệnh nhân.

- Khách lưu tối đa 25 phiên mỗi dự án trên trình duyệt. Đăng ký hoặc đăng nhập trước khi dự đoán để đồng bộ trên nhiều thiết bị. Dữ liệu khách tách riêng.
- Mỗi tài khoản lưu tối đa 2.000 phiên cho từng mô hình. Bấm **Xem thêm** để xem các phiên cũ. Chọn **Áp dụng** để khôi phục đầu vào. Việc mở sẵn trang MovieMatch không tự thêm một phiên.
- Biểu tượng thùng rác xóa một phiên. **Xóa lịch sử** kèm tên mô hình xóa mọi phiên của mô hình đó. **Xóa toàn bộ lịch sử (4 mô hình)** áp dụng cho tài khoản hiện tại hoặc dữ liệu khách trên trình duyệt. Mọi thao tác đều cần xác nhận. Mẫu lưu nhanh và mẫu gắn sao được giữ lại.
- Bản công khai dùng Netlify Functions và Netlify Blobs, độc lập với SQLite hoặc PostgreSQL của bản Python. Trang quản trị chỉ hiện cho tài khoản được cấp quyền trên cùng bản triển khai. Tài khoản và lịch sử trên máy cá nhân không được đưa lên web.
- Bản Python chỉ tạo quản trị viên mới khi đặt biến môi trường `ADMIN_PASSWORD` trước lúc khởi tạo. Đặt `ADMIN_USER` nếu muốn dùng tên khác `admin`. Chọn mật khẩu riêng dài ít nhất 10 ký tự. Với cơ sở dữ liệu cũ, đổi mật khẩu quản trị qua trang tài khoản trước khi đưa máy chủ ra Internet.

## 2. Chạy trên máy (Local)

```bash
bash Chay_Mac.command
```

Hoặc chạy thủ công từ thư mục `HoangLab` (Python 3.12):

```bash
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python run.py
```

Mở [http://127.0.0.1:8000/](http://127.0.0.1:8000/) (mặc định hiển thị Trang bìa kèm Video Showreel).

---

## 3. Triển khai trên Netlify

Dùng Node.js 22. Chạy `npm ci`, `npm test` rồi `npm run build` ở thư mục gốc. Netlify dùng `netlify.toml`, phát thư mục `web/` và đóng gói hàm `netlify/functions/api.mjs` cho `/api/*`. Khi đã đăng nhập và liên kết đúng dự án, có thể chạy `npx netlify-cli deploy --prod --no-build --dir web`. Cần triển khai cùng Functions để dự đoán và đăng nhập hoạt động. Trên ổ ngoài macOS, dùng bản sao Git sạch để tránh các tệp ẩn AppleDouble khi đóng gói.

Các mô hình dùng tham số đã học trong thư mục da1, da2 và dữ liệu xuất từ da3, da4. Sau khi huấn luyện lại, chạy `python export_edge.py netlify/model da3 da4` rồi kiểm thử. `python -m unittest tests.test_lab` chạy các kiểm thử Python với dữ liệu tạm.

## 4. Triển khai bản Python trên Render (tùy chọn)

Dự án đã được cấu hình sẵn bằng **Render Blueprint** (`render.yaml`):

1. Dùng bản đã đẩy lên GitHub hoặc đẩy một bản riêng của dự án:
   ```bash
   cd HoangLab
   git init && git add . && git commit -m "Deploy HoangLab"
   git branch -M main
   git remote add origin https://github.com/<tai-khoan>/<repo>.git
   git push -u origin main
   ```
2. Trên [dashboard.render.com](https://dashboard.render.com/) -> chọn **New +** -> **Blueprint** -> chọn repo GitHub. Render sẽ tạo:
   - Web Service Python 3.12 (`uvicorn gateway:app --host 0.0.0.0 --port $PORT`).
   - PostgreSQL Database (`hoanglab-db`, gói Free) gắn biến `DATABASE_URL`.
3. Đăng nhập bằng tài khoản **Admin** trên web để mở tab **Database** (`/db`) kiểm tra trực tiếp dữ liệu.

---

## 5. Xuất kết quả

- **Xuất từ giao diện DA1–DA4**: Tải JSON, CSV (UTF-8 BOM) và In/Xuất PDF kết quả.
- **Xuất hàng loạt (Batch CLI)**: `python batch_export.py` -> ghi các tệp CSV & JSON vào `exports/`.

Dữ liệu phim sử dụng MovieLens của GroupLens theo [điều kiện đi kèm](da4/data/ml-latest-small/README.txt). Xem F. Maxwell Harper và Joseph A. Konstan, [The MovieLens Datasets: History and Context](https://doi.org/10.1145/2827872), 2015.
