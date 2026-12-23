const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

// Co lap hoan toan moi truong kiem thu: khong dung backend/data that
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cameratd-api-'));
process.env.NODE_ENV = 'test';
process.env.KHO_DATA_DIR = tmpDir;
process.env.ADMIN_TAI_KHOAN = '0987654321';
process.env.ADMIN_PASSWORD = 'matkhau-test-2026';
delete process.env.DATABASE_URL;
delete process.env.NEON_S3_ENDPOINT;
delete process.env.NEON_S3_RT_ENDPOINT;
delete process.env.CLOUDINARY_URL;

const { app, khoiDongKho, boGioiHanApi } = require('../index');

let server;
let baseUrl;
let token;

const goi = async (duongDan, tuyChon = {}) => {
  const headers = { ...(tuyChon.headers || {}) };
  if (tuyChon.auth && token) headers.Authorization = `Bearer ${token}`;
  if (tuyChon.json !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  const res = await fetch(`${baseUrl}${duongDan}`, {
    method: tuyChon.method || 'GET',
    headers,
    body: tuyChon.json !== undefined ? JSON.stringify(tuyChon.json) : tuyChon.body
  });
  const text = await res.text();
  let data = null;
  try { data = JSON.parse(text); } catch { data = text; }
  return { status: res.status, headers: res.headers, data };
};

test.before(async () => {
  await khoiDongKho();
  server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const { port } = server.address();
  baseUrl = `http://127.0.0.1:${port}`;
});

test.beforeEach(() => {
  boGioiHanApi.datLai();
});

test.after(async () => {
  if (server) await new Promise((r) => server.close(r));
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('Health check: ca /health va /api/health deu tra 200 OK', async () => {
  const r1 = await goi('/health');
  assert.equal(r1.status, 200);
  assert.equal(r1.data.status, 'ok');

  const r2 = await goi('/api/health');
  assert.equal(r2.status, 200);
  assert.equal(r2.data.status, 'ok');
});

test('BR-01: chan truy cap khong co token vao API rieng tu va /api/stats', async () => {
  for (const url of ['/api/khach-hang', '/api/cham-cong', '/api/ghi-chu', '/api/stats', '/api/sao-luu/thong-tin']) {
    const r = await goi(url);
    assert.equal(r.status, 401, `${url} phai tra 401 khi chua dang nhap`);
  }
});

test('Xac thuc: dang nhap thanh cong, check token va truy cap /api/stats', async () => {
  const sai = await goi('/api/admin/login', {
    method: 'POST',
    json: { taiKhoan: '0987654321', password: 'sai' }
  });
  assert.equal(sai.status, 401);

  const ok = await goi('/api/admin/login', {
    method: 'POST',
    json: { taiKhoan: '0987 654 321', password: 'matkhau-test-2026' }
  });
  assert.equal(ok.status, 200);
  assert.ok(ok.data.token);
  token = ok.data.token;

  const chk = await goi('/api/admin/check', { auth: true });
  assert.equal(chk.status, 200);
  assert.equal(chk.data.ok, true);

  const stats = await goi('/api/stats', { auth: true });
  assert.equal(stats.status, 200);
  assert.equal(typeof stats.data.totalProducts, 'number');
});

test('Error handler loi.js: JSON hong tra 400 JSON chuan thay vi HTML', async () => {
  const res = await fetch(`${baseUrl}/api/products`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: '{invalid-json'
  });
  assert.equal(res.status, 400);
  const body = await res.json();
  assert.equal(body.code, 'INVALID_JSON');
});

test('BR-02, BR-03, BR-04: CRUD danh muc & san pham, chuan hoa gia nguoc va chan xoa danh muc con SP', async () => {
  const dm = await goi('/api/danh-muc', {
    method: 'POST',
    auth: true,
    json: { ten: 'Camera Test', icon: 'cctv', loai: ['Camera IP'] }
  });
  assert.equal(dm.status, 201);

  // BR-02: thieu anh -> 400
  const spLoi = await goi('/api/products', {
    method: 'POST',
    auth: true,
    json: { name: 'Camera A', brand: 'Hikvision', category: 'Camera Test', images: [] }
  });
  assert.equal(spLoi.status, 400);

  // BR-03: gia tu > gia den -> tu dao cho
  const sp = await goi('/api/products', {
    method: 'POST',
    auth: true,
    json: {
      name: 'Camera Test 1',
      brand: 'Hikvision',
      category: 'Camera Test',
      images: ['/images/camera_day.jpg'],
      giaDuTinh: { tu: '2.000.000', den: '1.200.000', ghiChu: 'Chưa gồm công lắp' }
    }
  });
  assert.equal(sp.status, 201);
  assert.equal(sp.data.giaDuTinh.tu, 1200000);
  assert.equal(sp.data.giaDuTinh.den, 2000000);

  // BR-04: con san pham -> khong cho xoa danh muc
  const xoaBiChan = await goi(`/api/danh-muc/${dm.data.id}`, { method: 'DELETE', auth: true });
  assert.equal(xoaBiChan.status, 409);

  // BR-04: doi ten danh muc -> san pham doi theo
  const doiTen = await goi(`/api/danh-muc/${dm.data.id}`, {
    method: 'PUT',
    auth: true,
    json: { ten: 'Camera Moi', icon: 'cctv', loai: ['Camera IP'] }
  });
  assert.equal(doiTen.status, 200);

  const spSau = await goi(`/api/products/${sp.data.id}`);
  assert.equal(spSau.data.category, 'Camera Moi');
});

test('BR-05 & Concurrency (tuanTuKhach): gioi han 4 anh khong bi vuot khi tai dong thoi', async () => {
  const kh = await goi('/api/khach-hang', {
    method: 'POST',
    auth: true,
    json: { ten: 'Nguyễn Văn Kiểm Thử', sdt: '0901234567', diaChi: 'Hà Nội' }
  });
  assert.equal(kh.status, 201);

  const tb = await goi(`/api/khach-hang/${kh.data.id}/thiet-bi`, {
    method: 'POST',
    auth: true,
    json: { ten: 'Camera ngoài trời', ngayLapDat: '2026-01-15', baoHanhThang: 24, ma: 'SN-TEST-001' }
  });
  assert.equal(tb.status, 201);

  const fakeJpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);
  const taiAnh = (ten) => goi(`/api/khach-hang/${kh.data.id}/thiet-bi/${tb.data.id}/anh?ten=${ten}`, {
    method: 'POST',
    auth: true,
    headers: { 'Content-Type': 'application/octet-stream' },
    body: fakeJpg
  });

  // Tai truoc 3 anh hop le
  for (let i = 1; i <= 3; i++) {
    const r = await taiAnh(`tem-${i}.jpg`);
    assert.equal(r.status, 201);
  }

  // Gui 2 yeu cau tai anh dong thoi khi da co 3 anh: chi 1 yeu cau thanh cong, 1 yeu cau bi chan 400
  const [c1, c2] = await Promise.all([taiAnh('tem-4a.jpg'), taiAnh('tem-4b.jpg')]);
  const maTrangThai = [c1.status, c2.status].sort();
  assert.deepEqual(maTrangThai, [201, 400]);

  const dsKhach = await goi('/api/khach-hang', { auth: true });
  const khachMoi = dsKhach.data.find((x) => x.id === kh.data.id);
  assert.equal(khachMoi.thietBi[0].anh.length, 4);

  // Xem anh khach khong co token -> 401; co token -> 200
  const anhId = khachMoi.thietBi[0].anh[0].id;
  const xemKhongToken = await goi(`/api/khach-hang/anh/${anhId}`);
  assert.equal(xemKhongToken.status, 401);
  const xemCoToken = await goi(`/api/khach-hang/anh/${anhId}`, { auth: true });
  assert.equal(xemCoToken.status, 200);
});

test('BR-07 & QAS-2 (tuanTuChamCong): chan ngay tuong lai, cap nhat dong thoi khong mat du lieu va xuat Excel', async () => {
  const nv = await goi('/api/cham-cong/nhan-vien', {
    method: 'POST',
    auth: true,
    json: { ten: 'Thợ A', chucVu: 'Kỹ thuật' }
  });
  assert.equal(nv.status, 201);

  // Khong cho cham ngay tuong lai
  const tuongLai = await goi('/api/cham-cong/luu', {
    method: 'PUT',
    auth: true,
    json: { thayDoi: [{ nhanVienId: nv.data.id, ngay: '2099-12-31', gia: 1 }] }
  });
  assert.equal(tuongLai.status, 400);

  // Gui 10 yeu cau cham cong cho 10 ngay khac nhau cung luc -> khong duoc mat ngay nao
  const cacNgay = Array.from({ length: 10 }, (_, i) => `2026-01-${String(i + 1).padStart(2, '0')}`);
  const kqs = await Promise.all(cacNgay.map((ngay, idx) => goi('/api/cham-cong/luu', {
    method: 'PUT',
    auth: true,
    json: { thayDoi: [{ nhanVienId: nv.data.id, ngay, gia: idx % 2 === 0 ? 1 : 0.5 }] }
  })));
  assert.ok(kqs.every((r) => r.status === 200));

  const cc = await goi('/api/cham-cong', { auth: true });
  assert.equal(Object.keys(cc.data.cong[nv.data.id]).length, 10);

  // Xuat Excel thang 2026-01
  const resXlsx = await fetch(`${baseUrl}/api/cham-cong/xuat?thang=2026-01`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  assert.equal(resXlsx.status, 200);
  assert.match(resXlsx.headers.get('content-type'), /spreadsheetml/);
  const buf = Buffer.from(await resXlsx.arrayBuffer());
  assert.equal(buf.readUInt32LE(0), 0x04034b50); // chu ky file ZIP/XLSX
});

test('BR-09: sao luu ZIP, thay doi du lieu, khoi phuc va hoan tac', async () => {
  // Tao 1 ghi chu truoc khi sao luu
  const gc1 = await goi('/api/ghi-chu', {
    method: 'POST',
    auth: true,
    json: { tieuDe: 'Ghi chú gốc', noiDung: 'Bản trước thay đổi' }
  });
  assert.equal(gc1.status, 201);

  // Tai ban sao luu ZIP
  const resZip = await fetch(`${baseUrl}/api/sao-luu/toan-bo`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  assert.equal(resZip.status, 200);
  const zipBuf = Buffer.from(await resZip.arrayBuffer());

  // Xoa ghi chu goc va them ghi chu moi
  await goi(`/api/ghi-chu/${gc1.data.id}`, { method: 'DELETE', auth: true });
  const gc2 = await goi('/api/ghi-chu', {
    method: 'POST',
    auth: true,
    json: { tieuDe: 'Ghi chú sau khi xóa', noiDung: 'Sẽ biến mất sau khôi phục' }
  });
  assert.equal(gc2.status, 201);

  // Khoi phuc tu ZIP -> ghi chu goc quay lai
  const kp = await goi('/api/sao-luu/khoi-phuc', {
    method: 'POST',
    auth: true,
    headers: { 'Content-Type': 'application/zip' },
    body: zipBuf
  });
  assert.equal(kp.status, 200);

  const sauKP = await goi('/api/ghi-chu', { auth: true });
  assert.ok(sauKP.data.some((g) => g.tieuDe === 'Ghi chú gốc'));
  assert.ok(!sauKP.data.some((g) => g.tieuDe === 'Ghi chú sau khi xóa'));

  // Hoan tac khoi phuc -> quay ve trang thai ngay truoc luc khoi phuc
  const ht = await goi('/api/sao-luu/hoan-tac', { method: 'POST', auth: true });
  assert.equal(ht.status, 200);

  const sauHT = await goi('/api/ghi-chu', { auth: true });
  assert.ok(sauHT.data.some((g) => g.tieuDe === 'Ghi chú sau khi xóa'));
});

test('FR-03, FR-06, FR-07, FR-09: CRUD cong trinh, cai dat, ghi chu dinh kem (BR-08), tim kiem SP va dung luong', async () => {
  // Cong trinh (FR-03)
  const ct = await goi('/api/projects', {
    method: 'POST',
    auth: true,
    json: { title: 'Lắp 8 camera xưởng', address: 'Hà Nội', durationDays: 2 }
  });
  assert.equal(ct.status, 201);
  const ctSua = await goi(`/api/projects/${ct.data.id}`, {
    method: 'PUT',
    auth: true,
    json: { status: 'Đang bảo trì' }
  });
  assert.equal(ctSua.status, 200);
  const dsCt = await goi('/api/projects');
  assert.equal(dsCt.status, 200);
  assert.ok(dsCt.data.some((p) => p.id === ct.data.id));
  const ctXoa = await goi(`/api/projects/${ct.data.id}`, { method: 'DELETE', auth: true });
  assert.equal(ctXoa.status, 200);

  // Cai dat trang chu (FR-06)
  const stLuu = await goi('/api/settings', {
    method: 'PUT',
    auth: true,
    json: { ticker: ['Khuyến mãi tháng 10'], banner: '/images/banner.jpg', lienHe: { dienThoai: '0987-654-321', zalo: '0368338988' } }
  });
  assert.equal(stLuu.status, 200);
  assert.equal(stLuu.data.lienHe.dienThoai, '0987654321');
  const stDoc = await goi('/api/settings');
  assert.equal(stDoc.status, 200);
  assert.deepEqual(stDoc.data.ticker, ['Khuyến mãi tháng 10']);

  // Thu muc ghi chu + Ghi chu + Tep dinh kem (FR-07, BR-08)
  const tm = await goi('/api/ghi-chu-thu-muc', { method: 'POST', auth: true, json: { ten: 'Hợp đồng' } });
  assert.equal(tm.status, 201);
  const tmSua = await goi(`/api/ghi-chu-thu-muc/${tm.data.id}`, { method: 'PUT', auth: true, json: { ten: 'Hợp đồng 2026' } });
  assert.equal(tmSua.status, 200);

  const gc = await goi('/api/ghi-chu', {
    method: 'POST',
    auth: true,
    json: { tieuDe: 'HĐ nhà anh Bình', noiDung: 'Chi tiết lắp đặt', thuMuc: tm.data.id }
  });
  assert.equal(gc.status, 201);
  const gcSua = await goi(`/api/ghi-chu/${gc.data.id}`, {
    method: 'PUT',
    auth: true,
    json: { tieuDe: 'HĐ nhà anh Bình (đã ký)', noiDung: 'Cập nhật', thuMuc: tm.data.id, ghim: true }
  });
  assert.equal(gcSua.status, 200);

  // Tu choi duoi tep nguy hiem (.exe)
  const tepCam = await goi(`/api/ghi-chu/${gc.data.id}/dinh-kem?ten=virus.exe`, {
    method: 'POST',
    auth: true,
    headers: { 'Content-Type': 'application/octet-stream' },
    body: Buffer.from('bad')
  });
  assert.equal(tepCam.status, 400);

  // Dinh kem tep .txt hop le, tai lai, sao luu ghi chu ZIP va xoa tep
  const tepOk = await goi(`/api/ghi-chu/${gc.data.id}/dinh-kem?ten=bao-gia.txt`, {
    method: 'POST',
    auth: true,
    headers: { 'Content-Type': 'text/plain' },
    body: Buffer.from('Bao gia camera 5 trieu', 'utf8')
  });
  assert.equal(tepOk.status, 201);
  const taiTep = await goi(`/api/ghi-chu/dinh-kem/${tepOk.data.id}?xem=1`, { auth: true });
  assert.equal(taiTep.status, 200);
  assert.equal(taiTep.data, 'Bao gia camera 5 trieu');

  const zipGc = await fetch(`${baseUrl}/api/ghi-chu-sao-luu`, { headers: { Authorization: `Bearer ${token}` } });
  assert.equal(zipGc.status, 200);

  const xoaTep = await goi(`/api/ghi-chu/${gc.data.id}/dinh-kem/${tepOk.data.id}`, { method: 'DELETE', auth: true });
  assert.equal(xoaTep.status, 200);
  const xoaTm = await goi(`/api/ghi-chu-thu-muc/${tm.data.id}`, { method: 'DELETE', auth: true });
  assert.equal(xoaTm.status, 200);

  // Tim kiem & loc san pham (FR-09) + brands + dung luong + 404 API JSON
  const locSp = await goi('/api/products?search=Camera&category=Camera%20Moi&brand=Hikvision&sort=name-asc');
  assert.equal(locSp.status, 200);
  assert.ok(locSp.data.length >= 1);
  const brands = await goi('/api/brands');
  assert.equal(brands.status, 200);
  const dl = await goi('/api/he-thong/dung-luong', { auth: true });
  assert.equal(dl.status, 200);
  assert.equal(dl.data.cheDo, 'file');
  const api404 = await goi('/api/khong-ton-tai-nao');
  assert.equal(api404.status, 404);
});

test('Tai khoan quan tri: xem thong tin, doi mat khau (scrypt), dang xuat moi noi va thu hoi phien cu', async () => {
  const tt = await goi('/api/admin/tai-khoan', { auth: true });
  assert.equal(tt.status, 200);

  const tokenCu = token;
  const doi = await goi('/api/admin/tai-khoan', {
    method: 'PUT',
    auth: true,
    json: { matKhauHienTai: 'matkhau-test-2026', matKhauMoi: 'matkhau-moi-2026' }
  });
  assert.equal(doi.status, 200);
  assert.ok(doi.data.token);

  // Token cu bi vo hieu ngay sau khi doi mat khau
  const checkCu = await goi('/api/admin/check', { headers: { Authorization: `Bearer ${tokenCu}` } });
  assert.equal(checkCu.status, 401);

  token = doi.data.token;
  // Dang xuat moi noi -> phat token moi, vo hieu token truoc do
  const tokenTruoc = token;
  const dxmn = await goi('/api/admin/dang-xuat-moi-noi', { method: 'POST', auth: true });
  assert.equal(dxmn.status, 200);
  assert.ok(dxmn.data.token);
  const checkTruoc = await goi('/api/admin/check', { headers: { Authorization: `Bearer ${tokenTruoc}` } });
  assert.equal(checkTruoc.status, 401);
  token = dxmn.data.token;
});

test('QAS-6 (HTTP): chan dung tu request thu 61 trong 60 giay tren /api/*', async () => {
  boGioiHanApi.datLai();
  for (let i = 1; i <= 60; i++) {
    const r = await goi('/api/categories');
    assert.equal(r.status, 200, `request ${i} phai thanh cong`);
  }
  const r61 = await goi('/api/categories');
  assert.equal(r61.status, 429);
  assert.equal(r61.data.code, 'RATE_LIMIT_EXCEEDED');

  // /api/health van khong bi chan boi rate limit
  const rHealth = await goi('/api/health');
  assert.equal(rHealth.status, 200);
});

test('Vercel compatibility: default export cua backend/index.js la Express app function', () => {
  const exported = require('../index');
  assert.equal(typeof exported, 'function');
  assert.equal(exported.app, exported);
  assert.equal(typeof exported.khoiDongKho, 'function');
  assert.equal(typeof exported.boGioiHanApi, 'function');
});
