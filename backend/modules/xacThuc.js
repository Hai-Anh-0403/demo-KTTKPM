// Module Xac thuc & Tai khoan quan tri:
// - Mat khau bam bang scrypt + muoi ngau nhien (khong luu ban ro).
// - Phien dang nhap ky HMAC-SHA256 co han 7 ngay, vo hieu hoa ngay khi doi mat khau hoac dang xuat moi noi.
// - Khoa tam 15 phut khi nhap sai 8 lan lien tiep tu cung mot IP.
const crypto = require('crypto');
const kho = require('../kho');
const khoFile = require('../khoFile');
const { KHO_QUAN_TRI, LOI_LUU } = require('../hangSo');

const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'diennuoc@2026';
const ADMIN_TAI_KHOAN = process.env.ADMIN_TAI_KHOAN || '0987654321';
if (!process.env.ADMIN_PASSWORD || !process.env.ADMIN_TAI_KHOAN) {
  console.warn('[CANH BAO] Chua dat ADMIN_TAI_KHOAN / ADMIN_PASSWORD, dang dung tai khoan tam.');
}

const chuanTaiKhoan = (v) => String(v || '').trim().toLowerCase().replace(/[\s.()-]/g, '');

const BI_MAT = process.env.ADMIN_SECRET || `${ADMIN_TAI_KHOAN}|${ADMIN_PASSWORD}`;
const HAN_PHIEN = 7 * 24 * 60 * 60 * 1000; // 7 ngay
const daThoat = new Set();

const bamMatKhau = (mk) => {
  const muoi = crypto.randomBytes(16).toString('hex');
  return `scrypt$${muoi}$${crypto.scryptSync(String(mk), muoi, 32).toString('hex')}`;
};
const khopMatKhau = (mk, bam) => {
  const [kieu, muoi, dung] = String(bam || '').split('$');
  if (kieu !== 'scrypt' || !muoi || !dung) return false;
  const thu = crypto.scryptSync(String(mk), muoi, 32).toString('hex');
  return thu.length === dung.length && crypto.timingSafeEqual(Buffer.from(thu), Buffer.from(dung));
};

const taiKhoanTrongKho = () => {
  const t = kho.doc(KHO_QUAN_TRI, {});
  return t && typeof t === 'object' && !Array.isArray(t) ? t : {};
};
const dungTaiKhoanKhong = (nhap) => {
  const luu = taiKhoanTrongKho();
  const ds = luu.taiKhoan ? [luu.taiKhoan] : ADMIN_TAI_KHOAN.split(',');
  return ds.some((tk) => tk.trim() && chuanTaiKhoan(tk) === chuanTaiKhoan(nhap));
};
const dungMatKhauKhong = (nhap) => {
  const luu = taiKhoanTrongKho();
  return luu.matKhauBam ? khopMatKhau(nhap, luu.matKhauBam) : String(nhap) === ADMIN_PASSWORD;
};

const biMatPhien = () => {
  const luu = taiKhoanTrongKho();
  return `${BI_MAT}|${luu.matKhauBam || ''}|${luu.phienTu || 0}`;
};
const kyPhien = (han) => crypto.createHmac('sha256', biMatPhien()).update(String(han)).digest('hex');
const taoPhien = () => {
  const han = Date.now() + HAN_PHIEN;
  return `${han}.${kyPhien(han)}`;
};
const phienHopLe = (token) => {
  const [han, chuKy] = String(token || '').split('.');
  if (!han || !chuKy || !(Number(han) > Date.now()) || daThoat.has(token)) return false;
  const dung = kyPhien(han);
  return chuKy.length === dung.length
    && crypto.timingSafeEqual(Buffer.from(chuKy), Buffer.from(dung));
};

const laToken = (req) => (req.headers.authorization || '').replace('Bearer ', '');

const canQuyen = (req, res, next) => {
  if (phienHopLe(laToken(req))) return next();
  res.status(401).json({ error: 'Cần đăng nhập quản trị' });
};

// Chan do mat khau: sai 8 lan tu cung mot IP thi khoa 15 phut
const CHO_PHEP_SAI = 8;
const KHOA_TRONG = 15 * 60 * 1000;
const demSai = new Map();

const conKhoa = (noi) => {
  const d = demSai.get(noi);
  if (!d) return 0;
  if (d.den < Date.now()) { demSai.delete(noi); return 0; }
  return d.so >= CHO_PHEP_SAI ? Math.ceil((d.den - Date.now()) / 60000) : 0;
};
const demThemMotLanSai = (noi) => {
  const d = demSai.get(noi);
  const con = d && d.den > Date.now() ? d.so : 0;
  demSai.set(noi, { so: con + 1, den: Date.now() + KHOA_TRONG });
  if (demSai.size > 500) for (const [k, v] of demSai) if (v.den < Date.now()) demSai.delete(k);
};

const dangKyXacThuc = (app, { cld }) => {
  app.post('/api/admin/login', (req, res) => {
    const noi = req.ip || 'khong-ro';
    const phutConLai = conKhoa(noi);
    if (phutConLai) {
      return res.status(429).json({ error: `Sai quá nhiều lần, thử lại sau ${phutConLai} phút` });
    }
    if (!dungTaiKhoanKhong(req.body?.taiKhoan) || !dungMatKhauKhong(req.body?.password)) {
      demThemMotLanSai(noi);
      return res.status(401).json({ error: 'Email / số điện thoại hoặc mật khẩu không đúng' });
    }
    demSai.delete(noi);
    res.json({ token: taoPhien() });
  });

  app.post('/api/admin/logout', canQuyen, (req, res) => {
    daThoat.add(laToken(req));
    res.json({ success: true });
  });

  app.get('/api/admin/tai-khoan', canQuyen, (req, res) => {
    const luu = taiKhoanTrongKho();
    res.json({
      taiKhoan: luu.taiKhoan || ADMIN_TAI_KHOAN,
      nguon: luu.matKhauBam ? 'kho' : 'bien-moi-truong',
      doiLuc: luu.doiLuc || null,
      kho: {
        duLieu: kho.dangDungDB() ? 'neon' : 'file',
        file: khoFile.dangBat() ? 'kho-neon' : cld ? 'cloudinary' : kho.dangDungDB() ? 'kho-du-lieu' : 'may'
      }
    });
  });

  app.put('/api/admin/tai-khoan', canQuyen, async (req, res) => {
    const { matKhauHienTai, taiKhoanMoi, matKhauMoi } = req.body || {};
    if (!dungMatKhauKhong(matKhauHienTai)) {
      return res.status(401).json({ error: 'Mật khẩu hiện tại không đúng' });
    }

    const moi = { ...taiKhoanTrongKho() };

    if (taiKhoanMoi !== undefined) {
      const tk = String(taiKhoanMoi).trim();
      const laEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(tk);
      const laSo = /^[\d\s.()+-]{9,15}$/.test(tk);
      if (!laEmail && !laSo) return res.status(400).json({ error: 'Cần nhập email hợp lệ hoặc số điện thoại' });
      moi.taiKhoan = tk;
    }

    if (matKhauMoi !== undefined) {
      if (String(matKhauMoi).length < 8) return res.status(400).json({ error: 'Mật khẩu mới cần ít nhất 8 ký tự' });
      moi.matKhauBam = bamMatKhau(matKhauMoi);
    }

    if (!moi.matKhauBam) moi.matKhauBam = bamMatKhau(ADMIN_PASSWORD);
    if (!moi.taiKhoan) moi.taiKhoan = ADMIN_TAI_KHOAN.split(',')[0].trim();
    moi.doiLuc = new Date().toISOString();

    if (!(await kho.ghi(KHO_QUAN_TRI, moi))) return res.status(500).json(LOI_LUU);
    res.json({ taiKhoan: moi.taiKhoan, token: matKhauMoi !== undefined ? taoPhien() : undefined });
  });

  app.post('/api/admin/dang-xuat-moi-noi', canQuyen, async (req, res) => {
    const moi = { ...taiKhoanTrongKho(), phienTu: Date.now() };
    if (!moi.matKhauBam) moi.matKhauBam = bamMatKhau(ADMIN_PASSWORD);
    if (!(await kho.ghi(KHO_QUAN_TRI, moi))) return res.status(500).json(LOI_LUU);
    res.json({ success: true, token: taoPhien() });
  });

  app.get('/api/admin/check', canQuyen, (req, res) => res.json({ ok: true }));
};

module.exports = { canQuyen, phienHopLe, laToken, dangKyXacThuc };
