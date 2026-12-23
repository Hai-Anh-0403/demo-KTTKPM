# Tài liệu API hệ thống Điện Nước Camera (cameraTD)

Tài liệu mô tả toàn bộ REST API của hệ thống Monolith Express (`backend/index.js` và các module trong `backend/modules/`).

---

## 1. Quy ước chung

### Base URL
- **Môi trường phát triển (local):** `http://localhost:5001` (hoặc qua proxy Vite tại `http://localhost:5174`)
- **Production:** Backend Vercel (`https://demo-kttkpm.vercel.app`), được frontend Vercel (`https://demo-kttkpm-298j.vercel.app`) proxy qua `/api/*`.

### Xác thực (Authentication)
- Các API quản trị yêu cầu header:
  ```http
  Authorization: Bearer <token>
  ```
- Token do `POST /api/admin/login` cấp, ký bằng HMAC-SHA256, thời hạn **7 ngày**.
- Token bị vô hiệu hóa khi gọi `POST /api/admin/logout`, đổi mật khẩu, hoặc gọi `POST /api/admin/dang-xuat-moi-noi`.
- Thiếu hoặc sai token trả về `401 Unauthorized`:
  ```json
  { "error": "Cần đăng nhập quản trị" }
  ```

### Giới hạn lưu lượng (Rate Limiting)
- Áp dụng cho toàn bộ `/api/*` (trừ `/api/health`): mặc định **60 yêu cầu / 60 giây / IP** (cấu hình qua `API_RATE_LIMIT_MAX`, `API_RATE_LIMIT_WINDOW_MS`).
- Response kèm các header: `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset`.
- Vượt ngưỡng trả về `429 Too Many Requests` kèm header `Retry-After`:
  ```json
  {
    "error": "Quá nhiều yêu cầu từ địa chỉ này, vui lòng thử lại sau <N> giây",
    "code": "RATE_LIMIT_EXCEEDED"
  }
  ```

### Định dạng lỗi chuẩn
- Mọi lỗi đều trả về JSON (không lộ stack trace):
  ```json
  {
    "error": "Thông báo lỗi tiếng Việt",
    "code": "MA_LOI_TUY_CHON"
  }
  ```
- JSON body tối đa mặc định: `12mb` (một số route upload binary có giới hạn riêng).
- Route `/api/*` không tồn tại trả về `404`: `{ "error": "Không tìm thấy API: <url>" }`.

---

## 2. Kiểm tra hệ thống (Health Check)

| Method | Endpoint | Quyền | Mô tả |
| --- | --- | --- | --- |
| `GET` | `/health` | Công khai | Kiểm tra trạng thái server |
| `GET` | `/api/health` | Công khai | Kiểm tra trạng thái API (không tính rate limit) |

**Response `200`:**
```json
{ "status": "ok", "time": "2026-12-12T13:20:00.000Z" }
```

---

## 3. Xác thực & Tài khoản quản trị (`backend/modules/xacThuc.js`)

| Method | Endpoint | Quyền | Mô tả |
| --- | --- | --- | --- |
| `POST` | `/api/admin/login` | Công khai | Đăng nhập quản trị (khóa IP 15 phút nếu sai 8 lần liên tiếp) |
| `POST` | `/api/admin/logout` | Admin | Đăng xuất phiên hiện tại |
| `GET` | `/api/admin/check` | Admin | Kiểm tra token còn hợp lệ không |
| `GET` | `/api/admin/tai-khoan` | Admin | Xem thông tin tài khoản & cấu hình kho lưu trữ |
| `PUT` | `/api/admin/tai-khoan` | Admin | Đổi email/SĐT đăng nhập hoặc mật khẩu |
| `POST` | `/api/admin/dang-xuat-moi-noi` | Admin | Thu hồi toàn bộ token cũ và cấp token mới |

### Chi tiết chính
- **`POST /api/admin/login`**
  - Body: `{ "taiKhoan": "0987654321", "password": "..." }`
  - `200`: `{ "token": "<han>.<chuKy>" }`
  - `401`: `{ "error": "Email / số điện thoại hoặc mật khẩu không đúng" }`
  - `429`: `{ "error": "Sai quá nhiều lần, thử lại sau <phut> phút" }`
- **`GET /api/admin/tai-khoan`**
  - `200`:
    ```json
    {
      "taiKhoan": "0987654321",
      "nguon": "kho | bien-moi-truong",
      "doiLuc": "2026-10-16T08:00:00.000Z",
      "kho": {
        "duLieu": "neon | file",
        "file": "kho-neon | cloudinary | kho-du-lieu | may"
      }
    }
    ```
- **`PUT /api/admin/tai-khoan`**
  - Body: `{ "matKhauHienTai": "...", "taiKhoanMoi": "...", "matKhauMoi": "..." }` (`matKhauMoi` tối thiểu 8 ký tự; `taiKhoanMoi` phải là email hoặc SĐT 9–15 ký tự).
  - `200`: `{ "taiKhoan": "...", "token": "..." }` (trả `token` mới nếu có đổi mật khẩu).

---

## 4. Danh mục, Thương hiệu, Sản phẩm & Thống kê (`backend/modules/sanPham.js`)

### Danh mục
| Method | Endpoint | Quyền | Mô tả |
| --- | --- | --- | --- |
| `GET` | `/api/categories` | Công khai | Danh sách tên danh mục (kèm `"Tất cả"` ở đầu) |
| `GET` | `/api/danh-muc` | Công khai | Danh sách object danh mục đầy đủ |
| `POST` | `/api/danh-muc` | Admin | Tạo danh mục mới |
| `PUT` | `/api/danh-muc/:id` | Admin | Cập nhật danh mục (tự đồng bộ tên mới sang sản phẩm) |
| `DELETE` | `/api/danh-muc/:id` | Admin | Xóa danh mục (trả `409` nếu vẫn còn sản phẩm thuộc danh mục) |

- **Body `POST` / `PUT` `/api/danh-muc`:**
  ```json
  {
    "ten": "Thiết bị mạng",
    "icon": "cctv",
    "loai": ["Camera", "Đầu ghi", "Router - Wifi"]
  }
  ```
  `icon` hợp lệ: `cctv`, `zap`, `droplets`, `wifi`, `wrench`, `lightbulb`, `shield`, `package`, `plug`, `sun`.

### Thương hiệu, Sản phẩm & Thống kê
| Method | Endpoint | Quyền | Mô tả |
| --- | --- | --- | --- |
| `GET` | `/api/brands` | Công khai | Danh sách thương hiệu (kèm `"Tất cả"`) |
| `GET` | `/api/products` | Công khai | Lọc và sắp xếp danh sách sản phẩm |
| `GET` | `/api/products/:id` | Công khai | Chi tiết một sản phẩm |
| `POST` | `/api/products` | Admin | Thêm sản phẩm mới (`id` tự sinh `sp-<timestamp>`) |
| `PUT` | `/api/products/:id` | Admin | Cập nhật sản phẩm |
| `DELETE` | `/api/products/:id` | Admin | Xóa sản phẩm |
| `GET` | `/api/stats` | Admin | Thống kê nhanh `{ totalProducts, totalStock, lowStockCount }` |

- **Query `GET /api/products`:**
  - `search`: tìm theo `name`, `brand`, `category`, `description`
  - `category`: lọc theo danh mục (bỏ qua nếu là `"Tất cả"`)
  - `brand`: lọc theo thương hiệu (bỏ qua nếu là `"Tất cả"`)
  - `sensor`: lọc theo `specs.sensor`
  - `minPrice`, `maxPrice`: lọc theo khoảng giá
  - `featured=true`: chỉ lấy sản phẩm nổi bật
  - `sort`: `price-asc` | `price-desc` | `rating-desc` | `name-asc`
- **Các trường chính khi `POST` / `PUT` `/api/products`:**
  - Bắt buộc: `name`, `brand`, `category` (phải tồn tại trong `/api/danh-muc`), `images` (ít nhất 1 ảnh; `image` tự lấy `images[0]`).
  - Tùy chọn: `loai`, `subTitle`, `unit` (mặc định `"chiếc"`), `featured`, `noiBat` (tối đa 4 ô `{ bieuTuong, nhan, giaTri, ghiChu }`), `description`, `highlights`, `thongTin` (`[{ tieuDe, noiDung[] }]`), `specs` (object `{ nhan: giaTri }`), `huongDan`, `baoHanh` (`{ thoiGian, doiTra }`), `giaDuTinh` (`{ tu, den, ghiChu }`).

---

## 5. Nhật ký thi công, Cài đặt trang chủ & Hậu trường (`backend/modules/congTrinh.js`)

### Nhật ký thi công (Công trình)
| Method | Endpoint | Quyền | Mô tả |
| --- | --- | --- | --- |
| `GET` | `/api/projects` | Công khai | Danh sách công trình (sắp xếp mới nhất theo `startDate`) |
| `POST` | `/api/projects` | Admin | Thêm công trình mới (`id` tự sinh `ct-<timestamp>` nếu không truyền) |
| `PUT` | `/api/projects/:id` | Admin | Cập nhật công trình |
| `DELETE` | `/api/projects/:id` | Admin | Xóa công trình |

### Cài đặt trang chủ
| Method | Endpoint | Quyền | Mô tả |
| --- | --- | --- | --- |
| `GET` | `/api/settings` | Công khai | Lấy `ticker` (thanh chữ chạy), `banner`, `lienHe` (`{ dienThoai, zalo }`) |
| `PUT` | `/api/settings` | Admin | Cập nhật cài đặt trang chủ |

### Hậu trường thi công (Giải trí)
| Method | Endpoint | Quyền | Mô tả |
| --- | --- | --- | --- |
| `GET` | `/api/giai-tri` | Công khai | Danh sách ảnh/video hậu trường (ưu tiên bài ghim, sau đó mới nhất) |
| `GET` | `/api/giai-tri/che-do` | Admin | Trả về chế độ lưu trữ `{ cheDo: "kho-neon" | "cloudinary" | "kho-du-lieu" | "may" }` |
| `POST` | `/api/giai-tri/chu-ky` | Admin | Xin chữ ký upload Cloudinary hoặc fallback `/api/giai-tri/tai-len` |
| `POST` | `/api/giai-tri/tai-len` | Admin | Upload binary trực tiếp (tối đa `100mb`), header `x-ten-file` và `x-bai` (JSON URL-encoded) |
| `POST` | `/api/giai-tri/xong` | Admin | Xác nhận sau khi upload trực tiếp lên Neon S3 (`{ url, poster?, chuThich, ngay, ghim }`) |
| `GET` | `/api/giai-tri/file/:tenFile` | Công khai | Phục vụ file giải trí lưu cục bộ |
| `PUT` | `/api/giai-tri` | Admin | Cập nhật chú thích / ngày / ghim (`{ id, loai, chuThich, ngay, ghim }`) |
| `DELETE` | `/api/giai-tri` | Admin | Xóa bài và file tương ứng (`{ id, loai }`) |

---

## 6. Tải lên & Phục vụ ảnh công khai (`backend/modules/taiLen.js`)

| Method | Endpoint | Quyền | Mô tả |
| --- | --- | --- | --- |
| `POST` | `/api/tai-len/chu-ky` | Admin | Xin Presigned PUT URL lên Neon S3 (hoặc `{ cach: "server" }` nếu chưa bật S3) |
| `POST` | `/api/upload` | Admin | Upload ảnh base64 (`PNG`, `JPG`, `WEBP`, tối đa `6MB`) qua server |
| `GET` | `/api/anh/:id` | Công khai | Trả ảnh lưu trong bảng ảnh Postgres (chặn tiền tố nội bộ `gc-tep-`, `kh-anh-`) |

- **Body `POST /api/tai-len/chu-ky`:** `{ "ten": "anh.jpg", "kieu": "image/jpeg", "thuMuc": "san-pham" | "giai-tri" }`
- **Body `POST /api/upload`:** `{ "data": "data:image/jpeg;base64,...", "name": "ten-anh" }` → trả `{ "url": "..." }`.

---

## 7. Khách hàng & Thiết bị đã lắp (`backend/modules/khachHang.js`)

Toàn bộ API nhóm này yêu cầu quyền **Admin**. Giới hạn tối đa 5.000 khách hàng, 1.000 thiết bị/khách, 4 ảnh/thiết bị.

| Method | Endpoint | Mô tả |
| --- | --- | --- |
| `GET` | `/api/khach-hang` | Danh sách khách hàng và thiết bị đã lắp |
| `POST` | `/api/khach-hang` | Tạo khách hàng (`{ ten, sdt, diaChi, ghiChu }`, bắt buộc `ten`) |
| `PUT` | `/api/khach-hang/:id` | Cập nhật thông tin khách hàng |
| `DELETE` | `/api/khach-hang/:id` | Xóa khách hàng và toàn bộ ảnh thiết bị liên quan |
| `POST` | `/api/khach-hang/:id/thiet-bi` | Thêm thiết bị (`{ ten, soLuong, congTrinh, ngayLapDat, baoHanhThang, tenMay, ma, ghiChu }`) |
| `PUT` | `/api/khach-hang/:id/thiet-bi/:tid` | Cập nhật thông tin thiết bị |
| `DELETE` | `/api/khach-hang/:id/thiet-bi/:tid` | Xóa thiết bị và ảnh của thiết bị |
| `POST` | `/api/khach-hang/:id/thiet-bi/:tid/anh?ten=<tenFile>` | Upload binary ảnh tem/thiết bị (`JPG/PNG/WEBP`, tối đa `8MB`) |
| `GET` | `/api/khach-hang/anh/:aid` | Xem ảnh riêng tư của thiết bị khách hàng |
| `DELETE` | `/api/khach-hang/:id/thiet-bi/:tid/anh/:aid` | Xóa ảnh của thiết bị |

---

## 8. Nhân viên & Chấm công (`backend/modules/chamCong.js`)

Toàn bộ API nhóm này yêu cầu quyền **Admin**. Giới hạn tối đa 200 nhân viên.

| Method | Endpoint | Mô tả |
| --- | --- | --- |
| `GET` | `/api/cham-cong` | Lấy `{ nhanVien, cong, chuThich }` |
| `GET` | `/api/cham-cong/xuat?thang=YYYY-MM` | Xuất file Excel (`.xlsx`) bảng chấm công tháng |
| `POST` | `/api/cham-cong/nhan-vien` | Thêm nhân viên (`{ ten, chucVu, sdt }`) |
| `PUT` | `/api/cham-cong/nhan-vien/:id` | Sửa thông tin nhân viên |
| `DELETE` | `/api/cham-cong/nhan-vien/:id` | Xóa nhân viên cùng dữ liệu công/chú thích |
| `PUT` | `/api/cham-cong/luu` | Lưu hàng loạt thay đổi chấm công |

- **Body `PUT /api/cham-cong/luu`:**
  ```json
  {
    "thayDoi": [
      { "nhanVienId": "nv-123", "ngay": "2026-10-16", "gia": 1, "chuThich": "Làm đủ ngày" }
    ]
  }
  ```
  - `gia` hợp lệ: `0` (xóa công), `0.5` (nửa công), `1` (1 công). Không cho chấm công (`gia > 0`) cho ngày tương lai theo giờ Việt Nam.

---

## 9. Ghi chú, Thư mục & Tệp đính kèm (`backend/modules/ghiChu.js`)

Toàn bộ API nhóm này yêu cầu quyền **Admin**. Tối đa 500 ghi chú, 100 thư mục, 20 tệp/ghi chú (mỗi tệp tối đa `15MB`).

| Method | Endpoint | Mô tả |
| --- | --- | --- |
| `GET` | `/api/ghi-chu` | Danh sách ghi chú |
| `POST` | `/api/ghi-chu` | Tạo ghi chú (`{ thuMuc, tieuDe, noiDung, ghim }`) |
| `PUT` | `/api/ghi-chu/:id` | Cập nhật ghi chú |
| `DELETE` | `/api/ghi-chu/:id` | Xóa ghi chú và toàn bộ tệp đính kèm |
| `POST` | `/api/ghi-chu/:id/dinh-kem?ten=<tenFile>` | Upload binary tệp đính kèm (`doc/docx/xls/xlsx/csv/ppt/pptx/pdf/txt/png/jpg/jpeg/webp`) |
| `GET` | `/api/ghi-chu/dinh-kem/:fid` | Tải tệp đính kèm (thêm `?xem=1` để xem inline với PDF/ảnh/TXT) |
| `DELETE` | `/api/ghi-chu/:id/dinh-kem/:fid` | Xóa tệp đính kèm |
| `GET` | `/api/ghi-chu-thu-muc` | Danh sách thư mục ghi chú |
| `POST` | `/api/ghi-chu-thu-muc` | Tạo thư mục (`{ ten }`) |
| `PUT` | `/api/ghi-chu-thu-muc/:id` | Đổi tên thư mục |
| `DELETE` | `/api/ghi-chu-thu-muc/:id` | Xóa thư mục (ghi chú bên trong chuyển về chưa phân loại) |
| `GET` | `/api/ghi-chu-sao-luu` | Tải file `.zip` sao lưu toàn bộ ghi chú và tệp đính kèm |

---

## 10. Hệ thống, Dung lượng & Sao lưu toàn bộ (`backend/modules/saoLuu.js`)

Toàn bộ API nhóm này yêu cầu quyền **Admin**.

| Method | Endpoint | Mô tả |
| --- | --- | --- |
| `GET` | `/api/he-thong/dung-luong` | Thống kê dung lượng DB / file cục bộ / bucket riêng tư |
| `GET` | `/api/sao-luu/thong-tin` | Thời điểm sao lưu gần nhất (`lanCuoi`) và bản hoàn tác (`banTruoc`) |
| `GET` | `/api/sao-luu/toan-bo` | Tải file `.zip` sao lưu toàn bộ dữ liệu + tệp (tối đa `250MB` tệp) |
| `POST` | `/api/sao-luu/khoi-phuc` | Gửi binary file `.zip` (tối đa `260MB`) để khôi phục dữ liệu (tự lưu snapshot trước đó) |
| `POST` | `/api/sao-luu/hoan-tac` | Khôi phục lại trạng thái ngay trước lần `/api/sao-luu/khoi-phuc` gần nhất |
