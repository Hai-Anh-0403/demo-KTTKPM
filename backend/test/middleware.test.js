const test = require('node:test');
const assert = require('node:assert/strict');
const { taoGioiHan } = require('../middleware/gioiHan');
const { xuLyLoi } = require('../middleware/loi');

const taoResGia = () => {
  const headers = {};
  return {
    headers,
    statusCode: 200,
    body: null,
    headersSent: false,
    setHeader(k, v) { headers[k] = v; },
    status(code) { this.statusCode = code; return this; },
    json(data) { this.body = data; this.headersSent = true; return this; }
  };
};

const ketQuaKiemThu = {
  rateLimit: null,
  healthSkip: null,
  errorHandler: null
};

test('[QAS-6 / NFR-04] Rate Limit: cho phép tối đa 60 req/phút/IP và chặn từ req thứ 61 với HTTP 429', () => {
  const mw = taoGioiHan({ toiDa: 60, cuaSoMs: 60_000 });
  let soReqHopLe = 0;
  let remainingCuoi = null;
  let limitHeader = null;

  for (let i = 1; i <= 60; i++) {
    let called = false;
    const res = taoResGia();
    mw({ ip: '10.0.0.1', path: '/products' }, res, () => { called = true; });
    assert.equal(called, true, `Yêu cầu thứ ${i} phải được đi qua`);
    assert.equal(res.headers['X-RateLimit-Limit'], '60');
    assert.equal(res.headers['X-RateLimit-Remaining'], String(60 - i));
    soReqHopLe++;
    limitHeader = res.headers['X-RateLimit-Limit'];
    remainingCuoi = res.headers['X-RateLimit-Remaining'];
  }

  let called61 = false;
  const res61 = taoResGia();
  mw({ ip: '10.0.0.1', path: '/products' }, res61, () => { called61 = true; });
  assert.equal(called61, false);
  assert.equal(res61.statusCode, 429);
  assert.equal(res61.body.code, 'RATE_LIMIT_EXCEEDED');
  assert.ok(Number(res61.headers['Retry-After']) >= 1);

  // IP khác vẫn đi qua bình thường
  let calledOtherIp = false;
  mw({ ip: '10.0.0.2', path: '/products' }, taoResGia(), () => { calledOtherIp = true; });
  assert.equal(calledOtherIp, true);

  ketQuaKiemThu.rateLimit = {
    soReqHopLe: `${soReqHopLe}/60`,
    limitHeader,
    remainingCuoi,
    status61: res61.statusCode,
    maLoi61: res61.body.code,
    retryAfter: `${res61.headers['Retry-After']}s`,
    ipKhacHopLe: calledOtherIp ? 'Cho qua (OK)' : 'Bị chặn'
  };
});

test('[Availability] Rate Limit: bỏ qua route giám sát /health', () => {
  const mw = taoGioiHan({ toiDa: 1, cuaSoMs: 60_000, boQua: (req) => req.path === '/health' });
  let soReqHealthQua = 0;
  for (let i = 0; i < 5; i++) {
    let called = false;
    mw({ ip: '10.0.0.9', path: '/health' }, taoResGia(), () => { called = true; });
    assert.equal(called, true);
    soReqHealthQua++;
  }

  ketQuaKiemThu.healthSkip = {
    route: '/health',
    gioiHanCauHinh: '1 req/phút',
    ketQuaThucTe: `${soReqHealthQua}/5 req được bỏ qua (Pass)`
  };
});

test('[Security / Logging] Middleware xuLyLoi: chuẩn hóa JSON cho lỗi 400, 413, 500 và ẩn thông tin nhạy cảm', () => {
  const req = { method: 'POST', originalUrl: '/api/products', ip: '127.0.0.1' };
  const origErr = console.error;
  const logs = [];
  console.error = (line) => logs.push(line);

  try {
    const resJson = taoResGia();
    xuLyLoi({ type: 'entity.parse.failed', message: 'Unexpected token' }, req, resJson, () => {});
    assert.equal(resJson.statusCode, 400);
    assert.equal(resJson.body.code, 'INVALID_JSON');

    const resLarge = taoResGia();
    xuLyLoi({ type: 'entity.too.large', message: 'Payload too large' }, req, resLarge, () => {});
    assert.equal(resLarge.statusCode, 413);
    assert.equal(resLarge.body.code, 'PAYLOAD_TOO_LARGE');

    const res500 = taoResGia();
    xuLyLoi(new Error('DB crash'), req, res500, () => {});
    assert.equal(res500.statusCode, 500);
    assert.equal(res500.body.code, 'INTERNAL_ERROR');
    assert.doesNotMatch(res500.body.error, /DB crash/);

    // Log phải là JSON hợp lệ
    assert.equal(logs.length, 3);
    const parsed = JSON.parse(logs[2]);
    assert.equal(parsed.muc, 'error');
    assert.equal(parsed.suKien, 'api_error');
    assert.equal(parsed.status, 500);

    ketQuaKiemThu.errorHandler = {
      loi400: `${resJson.statusCode} (${resJson.body.code})`,
      loi413: `${resLarge.statusCode} (${resLarge.body.code})`,
      loi500: `${res500.statusCode} (${res500.body.code})`,
      anChiTietNoiBo: !/DB crash/.test(res500.body.error) ? 'Đã ẩn "DB crash"' : 'Bị lộ',
      logJsonHopLe: `${logs.length}/3 dòng JSON hợp lệ (muc=${parsed.muc}, suKien=${parsed.suKien})`
    };
  } finally {
    console.error = origErr;
  }
});

test.after(() => {
  const width = 92;
  const line = '='.repeat(width);
  const sep = '-'.repeat(width);
  const fullRow = (text) => `| ${text.padEnd(width - 4)} |`;
  const pad = (label, val) => `| ${label.padEnd(34)} | ${String(val).padEnd(width - 41)} |`;

  console.log('\n' + line);
  console.log(fullRow('BÁO CÁO NGHIỆM THU KỸ THUẬT - KIỂM THỬ MIDDLEWARE (RATE LIMIT & ERROR HANDLER)'));
  console.log(line);

  if (ketQuaKiemThu.rateLimit) {
    const r = ketQuaKiemThu.rateLimit;
    console.log(fullRow('[1] QAS-6 / NFR-04: Rate Limit (60 req/phút/IP)'));
    console.log(sep);
    console.log(pad('Số request hợp lệ đi qua', r.soReqHopLe));
    console.log(pad('Header X-RateLimit-Limit', r.limitHeader));
    console.log(pad('X-RateLimit-Remaining (req #60)', r.remainingCuoi));
    console.log(pad('Mã HTTP tại request #61', r.status61));
    console.log(pad('Mã lỗi phản hồi (req #61)', r.maLoi61));
    console.log(pad('Header Retry-After', r.retryAfter));
    console.log(pad('Cách ly theo IP (10.0.0.2)', r.ipKhacHopLe));
    console.log(line);
  }

  if (ketQuaKiemThu.healthSkip) {
    const h = ketQuaKiemThu.healthSkip;
    console.log(fullRow('[2] Availability: Ngoại lệ Rate Limit cho route giám sát'));
    console.log(sep);
    console.log(pad('Route giám sát', h.route));
    console.log(pad('Ngưỡng áp dụng chung', h.gioiHanCauHinh));
    console.log(pad('Kết quả kiểm chứng', h.ketQuaThucTe));
    console.log(line);
  }

  if (ketQuaKiemThu.errorHandler) {
    const e = ketQuaKiemThu.errorHandler;
    console.log(fullRow('[3] Security / Logging: Chuẩn hóa phản hồi lỗi JSON (xuLyLoi)'));
    console.log(sep);
    console.log(pad('Lỗi cú pháp JSON', e.loi400));
    console.log(pad('Lỗi vượt kích thước payload', e.loi413));
    console.log(pad('Lỗi hệ thống nội bộ', e.loi500));
    console.log(pad('Bảo mật thông tin lỗi 500', e.anChiTietNoiBo));
    console.log(pad('Định dạng log hệ thống', e.logJsonHopLe));
    console.log(line + '\n');
  }
});
