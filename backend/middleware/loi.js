// Middleware bat ngoai le tap trung va ghi structured JSON log (Vercel Runtime Logs).
const ghiLog = (muc, suKien, chiTiet = {}) => {
  const dong = JSON.stringify({
    luc: new Date().toISOString(),
    muc,
    suKien,
    ...chiTiet
  });
  if (muc === 'error') console.error(dong);
  else console.log(dong);
};

// Express error-handling middleware: luon tra JSON chuan, khong de lo stack trace ra client.
// eslint-disable-next-line no-unused-vars
const xuLyLoi = (err, req, res, next) => {
  if (res.headersSent) return next(err);

  let status = Number(err?.status || err?.statusCode) || 500;
  let thongBao = 'Lỗi hệ thống, vui lòng thử lại sau';
  let ma = 'INTERNAL_ERROR';

  if (err?.type === 'entity.parse.failed') {
    status = 400;
    thongBao = 'Dữ liệu JSON không hợp lệ';
    ma = 'INVALID_JSON';
  } else if (err?.type === 'entity.too.large') {
    status = 413;
    thongBao = 'Dữ liệu gửi lên vượt quá giới hạn cho phép';
    ma = 'PAYLOAD_TOO_LARGE';
  } else if (status >= 400 && status < 500 && err?.message) {
    thongBao = err.message;
    ma = err.code || 'BAD_REQUEST';
  }

  ghiLog('error', 'api_error', {
    method: req.method,
    path: req.originalUrl || req.url,
    status,
    code: ma,
    ip: req.ip || 'khong-ro',
    message: err?.message || 'Unknown error'
  });

  return res.status(status).json({ error: thongBao, code: ma });
};

module.exports = { ghiLog, xuLyLoi };
