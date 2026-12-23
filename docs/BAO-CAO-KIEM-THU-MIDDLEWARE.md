# Báo cáo nghiệm thu kỹ thuật — Kiểm thử Middleware (Rate Limit & Error Handler)

## 1. Thông tin chung

- **Tệp kiểm thử:** `backend/test/middleware.test.js`
- **Đối tượng kiểm thử:**
  - `taoGioiHan` (`backend/middleware/gioiHan.js`)
  - `xuLyLoi` (`backend/middleware/loi.js`)
- **Môi trường chạy:** Node.js `v24.17.0` (`node:test` & `node:assert/strict`)
- **Lệnh thực thi:**
  ```powershell
  cd backend
  node --test test/middleware.test.js
  ```
- **Kết quả tổng quan:** **3/3 kịch bản đạt (Pass)**, 0 thất bại (Fail), tổng thời gian thực thi `137.9609 ms`.

---

## 2. Chi tiết các kịch bản kiểm thử

### 2.1. `[QAS-6 / NFR-04]` Rate Limit: cho phép tối đa 60 req/phút/IP và chặn từ req thứ 61 với HTTP 429

- **Mục tiêu:** Đảm bảo giới hạn tốc độ truy cập theo từng địa chỉ IP (`60 request / 60.000 ms`), cấp đầy đủ header phản hồi và cô lập theo từng IP.
- **Kết quả thực tế đã kiểm chứng:**

| Thông số kiểm chứng | Giá trị thực tế | Trạng thái |
| :--- | :--- | :---: |
| Số request hợp lệ đi qua | `60/60` | Đạt |
| Header `X-RateLimit-Limit` | `60` | Đạt |
| Header `X-RateLimit-Remaining` (tại req #60) | `0` | Đạt |
| Mã HTTP trả về tại request #61 | `429` | Đạt |
| Mã lỗi phản hồi (`body.code`) tại req #61 | `RATE_LIMIT_EXCEEDED` | Đạt |
| Header `Retry-After` tại req #61 | `60s` (`>= 1`) | Đạt |
| Cách ly theo IP (`10.0.0.2`) | Cho qua (`OK`) | Đạt |

---

### 2.2. `[Availability]` Rate Limit: bỏ qua route giám sát `/health`

- **Mục tiêu:** Đảm bảo route kiểm tra sức khỏe hệ thống `/health` không bị chặn bởi bộ đếm Rate Limit ngay cả khi ngưỡng cấu hình rất thấp.
- **Kết quả thực tế đã kiểm chứng:**

| Thông số kiểm chứng | Giá trị thực tế | Trạng thái |
| :--- | :--- | :---: |
| Route giám sát | `/health` | Đạt |
| Ngưỡng áp dụng chung khi test | `1 req/phút` | Đạt |
| Kết quả kiểm chứng | `5/5 req được bỏ qua (Pass)` | Đạt |

---

### 2.3. `[Security / Logging]` Middleware `xuLyLoi`: chuẩn hóa JSON cho lỗi 400, 413, 500 và ẩn thông tin nhạy cảm

- **Mục tiêu:** Đảm bảo mọi lỗi phát sinh được chuẩn hóa về định dạng JSON thống nhất, không làm rò rỉ chi tiết lỗi nội bộ ra client và ghi nhận log dưới dạng JSON hợp lệ.
- **Kết quả thực tế đã kiểm chứng:**

| Thông số kiểm chứng | Giá trị thực tế | Trạng thái |
| :--- | :--- | :---: |
| Lỗi cú pháp JSON (`entity.parse.failed`) | HTTP `400` (`INVALID_JSON`) | Đạt |
| Lỗi vượt kích thước payload (`entity.too.large`) | HTTP `413` (`PAYLOAD_TOO_LARGE`) | Đạt |
| Lỗi hệ thống nội bộ (`Error('DB crash')`) | HTTP `500` (`INTERNAL_ERROR`) | Đạt |
| Bảo mật thông tin lỗi `500` | Đã ẩn `"DB crash"` khỏi `body.error` | Đạt |
| Định dạng log hệ thống (`console.error`) | `3/3` dòng JSON hợp lệ (`muc=error`, `suKien=api_error`, `status=500`) | Đạt |

---

## 3. Kết quả đầu ra Terminal thực tế

```text
============================================================================================
| BÁO CÁO NGHIỆM THU KỸ THUẬT - KIỂM THỬ MIDDLEWARE (RATE LIMIT & ERROR HANDLER)           |
============================================================================================
| [1] QAS-6 / NFR-04: Rate Limit (60 req/phút/IP)                                          |
--------------------------------------------------------------------------------------------
| Số request hợp lệ đi qua           | 60/60                                               |
| Header X-RateLimit-Limit           | 60                                                  |
| X-RateLimit-Remaining (req #60)    | 0                                                   |
| Mã HTTP tại request #61            | 429                                                 |
| Mã lỗi phản hồi (req #61)          | RATE_LIMIT_EXCEEDED                                 |
| Header Retry-After                 | 60s                                                 |
| Cách ly theo IP (10.0.0.2)         | Cho qua (OK)                                        |
============================================================================================
| [2] Availability: Ngoại lệ Rate Limit cho route giám sát                                 |
--------------------------------------------------------------------------------------------
| Route giám sát                     | /health                                             |
| Ngưỡng áp dụng chung               | 1 req/phút                                          |
| Kết quả kiểm chứng                 | 5/5 req được bỏ qua (Pass)                          |
============================================================================================
| [3] Security / Logging: Chuẩn hóa phản hồi lỗi JSON (xuLyLoi)                            |
--------------------------------------------------------------------------------------------
| Lỗi cú pháp JSON                   | 400 (INVALID_JSON)                                  |
| Lỗi vượt kích thước payload        | 413 (PAYLOAD_TOO_LARGE)                             |
| Lỗi hệ thống nội bộ                | 500 (INTERNAL_ERROR)                                |
| Bảo mật thông tin lỗi 500          | Đã ẩn "DB crash"                                    |
| Định dạng log hệ thống             | 3/3 dòng JSON hợp lệ (muc=error, suKien=api_error)  |
============================================================================================

✔ [QAS-6 / NFR-04] Rate Limit: cho phép tối đa 60 req/phút/IP và chặn từ req thứ 61 với HTTP 429 (1.7286ms)
✔ [Availability] Rate Limit: bỏ qua route giám sát /health (0.249ms)
✔ [Security / Logging] Middleware xuLyLoi: chuẩn hóa JSON cho lỗi 400, 413, 500 và ẩn thông tin nhạy cảm (1.4531ms)
ℹ tests 3
ℹ suites 0
ℹ pass 3
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 137.9609
```
