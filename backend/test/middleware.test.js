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

test('gioiHan (QAS-6): cho qua toi da 60 yeu cau/IP va chan yeu cau thu 61 bang 429', () => {
  const mw = taoGioiHan({ toiDa: 60, cuaSoMs: 60_000 });

  for (let i = 1; i <= 60; i++) {
    let called = false;
    const res = taoResGia();
    mw({ ip: '10.0.0.1', path: '/products' }, res, () => { called = true; });
    assert.equal(called, true, `yeu cau thu ${i} phai duoc di qua`);
    assert.equal(res.headers['X-RateLimit-Limit'], '60');
    assert.equal(res.headers['X-RateLimit-Remaining'], String(60 - i));
  }

  let called61 = false;
  const res61 = taoResGia();
  mw({ ip: '10.0.0.1', path: '/products' }, res61, () => { called61 = true; });
  assert.equal(called61, false);
  assert.equal(res61.statusCode, 429);
  assert.equal(res61.body.code, 'RATE_LIMIT_EXCEEDED');
  assert.ok(Number(res61.headers['Retry-After']) >= 1);

  // IP khac van di qua binh thuong
  let calledOtherIp = false;
  mw({ ip: '10.0.0.2', path: '/products' }, taoResGia(), () => { calledOtherIp = true; });
  assert.equal(calledOtherIp, true);
});

test('gioiHan: bo qua route duoc cau hinh skip', () => {
  const mw = taoGioiHan({ toiDa: 1, cuaSoMs: 60_000, boQua: (req) => req.path === '/health' });
  for (let i = 0; i < 5; i++) {
    let called = false;
    mw({ ip: '10.0.0.9', path: '/health' }, taoResGia(), () => { called = true; });
    assert.equal(called, true);
  }
});

test('xuLyLoi: tra JSON chuan cho JSON loi, payload qua lon va loi 500', () => {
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

    // Log phai la JSON hop le
    assert.equal(logs.length, 3);
    const parsed = JSON.parse(logs[2]);
    assert.equal(parsed.muc, 'error');
    assert.equal(parsed.suKien, 'api_error');
    assert.equal(parsed.status, 500);
  } finally {
    console.error = origErr;
  }
});
