# Cấu trúc thư mục mã nguồn — ĐIỆN NƯỚC CAMERA

Mô hình kiến trúc: **Client–Server (Modular Monolith)**.

```text
.
├── backend/                  # Express 5 REST API & phục vụ frontend build
│   ├── data/                 # Dữ liệu JSON cục bộ (khi không dùng DATABASE_URL)
│   ├── middleware/           # Middleware xử lý lỗi & giới hạn lưu lượng API
│   ├── modules/              # Các module nghiệp vụ độc lập (Modular Monolith)
│   ├── test/                 # Bộ kiểm thử backend
│   ├── hangSo.js             # Hằng số & khóa kho dữ liệu dùng chung
│   ├── index.js              # Điểm khởi chạy server Express
│   ├── kho.js                # Lớp lưu trữ dữ liệu (PostgreSQL JSONB / file JSON)
│   ├── kho.test.js           # Test kho dữ liệu chế độ file
│   ├── khoFile.js            # Kho lưu trữ S3 công khai (ảnh/video)
│   ├── khoRiengTu.js         # Kho lưu trữ S3 riêng tư (ảnh khách hàng)
│   ├── kyS3.js               # Ký AWS Signature V4 (không dùng @aws-sdk)
│   ├── tepNoiBo.js           # Lưu/đọc/xóa tệp nội bộ (đính kèm & ảnh khách)
│   ├── xlsxTinh.js           # Tạo file Excel .xlsx (xuất chấm công)
│   └── zipTinh.js            # Tạo file .zip (sao lưu toàn bộ dữ liệu)
│
├── frontend/                 # Giao diện React 19 + Vite
│   ├── public/               # Tài nguyên tĩnh & ảnh giao diện
│   ├── scripts/              # Script kiểm thử giao diện quản trị
│   └── src/
│       ├── assets/           # Tài nguyên đóng gói bởi Vite
│       ├── components/       # Component giao diện khách & trang quản trị (/admin)
│       ├── utils/            # Gọi API, điều hướng, nén ảnh, danh mục
│       ├── App.jsx           # Giao diện trang khách (history.pushState)
│       ├── main.jsx          # Điểm vào: tách luồng /admin và trang khách
│       ├── index.css         # CSS trang khách
│       ├── App.css           # CSS bổ sung
│       └── admin.css         # CSS trang quản trị
│
├── server/                   # Cầu nối Start Command cũ trên Render
│   └── index.js              # Trỏ sang backend/index.js
│
├── package.json              # Script điều phối dev / build / test / lint
├── render.yaml               # Cấu hình deploy 1 service trên Render
└── start.js                  # Chạy song song backend & frontend khi dev
```

## Tóm tắt vai trò các thư mục chính

| Thư mục | Vai trò trong mô hình |
| :--- | :--- |
| `backend/` | Máy chủ Express duy nhất: xử lý REST API (`/api/*`), xác thực, lưu trữ dữ liệu và phục vụ bản build của `frontend/`. |
| `backend/modules/` | Tách nghiệp vụ theo module (`sanPham`, `congTrinh`, `khachHang`, `chamCong`, `ghiChu`, `taiLen`, `xacThuc`, `saoLuu`). |
| `backend/middleware/` | Kiểm soát lưu lượng (`gioiHan.js`) và xử lý lỗi tập trung (`loi.js`). |
| `backend/data/` | Lưu dữ liệu dạng JSON khi chạy cục bộ không có PostgreSQL. |
| `backend/test/` | Kiểm thử API, kho dữ liệu, middleware và hàm tiện ích. |
| `frontend/src/components/` | Giao diện người dùng cuối (trưng bày sản phẩm, công trình) và giao diện quản trị (`/admin`). |
| `frontend/src/utils/` | Lớp giao tiếp API (`api.js`), quản lý lịch sử Back (`luiVe.js`), xử lý ảnh và mẫu dữ liệu. |
| `server/` | Tương thích ngược với lệnh khởi chạy cũ trên Render. |
