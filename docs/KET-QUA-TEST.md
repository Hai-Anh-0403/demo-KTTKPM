# Báo cáo kết quả kiểm thử (Test Report)

- **Dự án**: ĐIỆN NƯỚC CAMERA
- **Thời gian chạy**: `2026-12-11` (`21:48 +07:00`)
- **Trạng thái tổng quan**: **Đạt 100%** (tất cả bộ kiểm thử và kiểm tra build đều thành công)

---

## 1. Tóm tắt kết quả

| Hạng mục | Lệnh chạy | Kết quả | Thời gian |
| :--- | :--- | :--- | :--- |
| Bộ test Backend (`node --test`) | `npm test` | **20/20 pass** (0 fail, 0 skipped) | 2,126.73 ms |
| Test kho dữ liệu chế độ file | `node backend/kho.test.js` | **Pass** (`kho.js: OK`) | — |
| Kiểm tra mã nguồn Frontend (`oxlint`) | `npm --prefix frontend run lint` | **0 errors** (24 warnings, 44 files) | 47 ms |
| Build sản phẩm Frontend (`vite build`) | `npm --prefix frontend run build` | **Pass** (1,919 modules) | 715 ms |

---

## 2. Chi tiết 20 ca kiểm thử Backend (`npm test`)

### 2.1. API, Xác thực, Nghiệp vụ & Bảo mật (`backend/test/api.test.js`)
1. ✅ **Health check**: cả `/health` và `/api/health` đều trả `200 OK` (`49.04 ms`)
2. ✅ **BR-01**: chặn truy cập không có token vào API riêng tư và `/api/stats` (`43.77 ms`)
3. ✅ **Xác thực**: đăng nhập thành công, kiểm tra token và truy cập `/api/stats` (`53.10 ms`)
4. ✅ **Error handler (`loi.js`)**: JSON hỏng trả `400 JSON` chuẩn thay vì HTML (`17.18 ms`)
5. ✅ **BR-02, BR-03, BR-04**: CRUD danh mục & sản phẩm, chuẩn hóa giá ngược và chặn xóa danh mục còn sản phẩm (`91.11 ms`)
6. ✅ **BR-05 & Concurrency (`tuanTuKhach`)**: giới hạn 4 ảnh không bị vượt khi tải đồng thời (`109.98 ms`)
7. ✅ **BR-07 & QAS-2 (`tuanTuChamCong`)**: chặn ngày tương lai, cập nhật đồng thời không mất dữ liệu và xuất Excel (`108.66 ms`)
8. ✅ **BR-09**: sao lưu ZIP, thay đổi dữ liệu, khôi phục và hoàn tác (`107.16 ms`)
9. ✅ **FR-03, FR-06, FR-07, FR-09**: CRUD công trình, cài đặt, ghi chú đính kèm (`BR-08`), tìm kiếm sản phẩm và dung lượng (`327.13 ms`)
10. ✅ **Tài khoản quản trị**: xem thông tin, đổi mật khẩu (`scrypt`), đăng xuất mọi nơi và thu hồi phiên cũ (`92.76 ms`)
11. ✅ **QAS-6 (HTTP)**: chặn đúng từ request thứ 61 trong 60 giây trên `/api/*` (`860.57 ms`)

### 2.2. Kho dữ liệu, Middleware & Tiện ích (`kho.test.js`, `middleware.test.js`, `utils.test.js`)
12. ✅ **`kho.js`**: khởi tạo chế độ file, đọc mặc định và ghi an toàn (`10.16 ms`)
13. ✅ **`gioiHan` (QAS-6)**: cho qua tối đa 60 yêu cầu/IP và chặn yêu cầu thứ 61 bằng `429` (`1.82 ms`)
14. ✅ **`gioiHan`**: bỏ qua route được cấu hình `skip` (`0.26 ms`)
15. ✅ **`xuLyLoi`**: trả JSON chuẩn cho JSON lỗi, payload quá lớn và lỗi `500` (`1.76 ms`)
16. ✅ **`zipTinh`**: tạo và đọc lại file `.zip` giữ nguyên tiếng Việt UTF-8 (`2.74 ms`)
17. ✅ **`zipTinh`**: báo lỗi với dữ liệu không phải file zip (`0.72 ms`)
18. ✅ **`zipTinh`**: hỗ trợ đọc entry nén deflate (`1.84 ms`)
19. ✅ **`xlsxTinh`**: tạo file Excel hợp lệ có 2 sheet và escape ký tự XML (`2.99 ms`)
20. ✅ **`kyS3`**: ký Presigned PUT URL theo chuẩn AWS Signature V4 (`2.38 ms`)

---

## 3. Kiểm thử độc lập kho dữ liệu (`node backend/kho.test.js`)

- Chạy ở chế độ lưu file cục bộ (không đặt `DATABASE_URL`): **`kho.js: OK`**

---

## 4. Kiểm tra Frontend (`lint` & `build`)

- **`oxlint`**: kiểm tra 44 tệp với 104 quy tắc — **0 errors**, 24 warnings (chỉ là cảnh báo React Compiler / `exhaustive-deps` / `no-unused-vars`).
- **`vite build`**: đóng gói thành công 1,919 modules vào `frontend/dist/` trong `715 ms`.
