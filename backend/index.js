// ================= CAMERATD MONOLITH SERVER (CLIENT-SERVER) =================
// 1 tien trinh Express duy nhat phuc vu ca REST API (/api/*) lan React SPA (frontend/dist).
// Nghiep vu duoc tach thanh cac module doc lap trong backend/modules/ (Modular Monolith, khong MVC).
const express = require('express');
const cors = require('cors');
const compression = require('compression');
const fs = require('fs');
const path = require('path');

const kho = require('./kho');
const khoFile = require('./khoFile');
const khoRiengTu = require('./khoRiengTu');
const { KHO_MAC_DINH, laAnhKhach } = require('./hangSo');
const { THU_MUC_TEP } = require('./tepNoiBo');
const { taoGioiHan } = require('./middleware/gioiHan');
const { ghiLog, xuLyLoi } = require('./middleware/loi');

const { cld, kyCloudinary, goiCloudinary, dangKyTaiLen } = require('./modules/taiLen');
const { canQuyen, phienHopLe, laToken, dangKyXacThuc } = require('./modules/xacThuc');
const { dangKySanPham } = require('./modules/sanPham');
const { dangKyCongTrinh } = require('./modules/congTrinh');
const { dangKyKhachHang } = require('./modules/khachHang');
const { dangKyChamCong } = require('./modules/chamCong');
const { dangKyGhiChu } = require('./modules/ghiChu');
const { dangKySaoLuu } = require('./modules/saoLuu');

const app = express();
// Render dung proxy o truoc: bat cai nay moi doc duoc dia chi IP that cua khach
app.set('trust proxy', 1);
const PORT = process.env.PORT || 5001;

// ---- Middleware chung ----
app.use(compression());
const NGUON_CHO_PHEP = (process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);
app.use(cors(NGUON_CHO_PHEP.length
  ? {
    origin: (origin, cb) => {
      if (!origin || NGUON_CHO_PHEP.includes(origin)) return cb(null, true);
      const err = new Error('Nguồn truy cập không được phép (CORS)');
      err.status = 403;
      err.code = 'CORS_FORBIDDEN';
      return cb(err);
    }
  }
  : undefined));
app.use(express.json({ limit: '12mb' }));

// Gioi han luu luong API: 60 yeu cau / phut / IP (QAS-6, NFR-04), bo qua health check
const boGioiHanApi = taoGioiHan({
  boQua: (req) => req.path === '/health'
});
app.use('/api', boGioiHanApi);

// ---- Health check (Render & UptimeRobot) ----
const traSucKhoe = (req, res) => {
  res.json({ status: 'ok', time: new Date().toISOString() });
};
app.get('/health', traSucKhoe);
app.get('/api/health', traSucKhoe);

// ---- Khoi dong kho du lieu (cached promise, an toan cho ca monolith & serverless) ----
let khoSanSangPromise = null;
const khoiDongKho = () => {
  if (!khoSanSangPromise) {
    khoSanSangPromise = (async () => {
      const cheDo = await kho.moKho(KHO_MAC_DINH);

      // Chuyen tep dinh kem ghi chu cuc bo len bang anh Postgres (neu vua chuyen sang DB)
      if (kho.dangDungDB() && fs.existsSync(THU_MUC_TEP)) {
        let moi = 0;
        for (const ten of fs.readdirSync(THU_MUC_TEP)) {
          try {
            if (await kho.docAnh(ten)) continue;
            if (await kho.ghiAnh(ten, 'application/octet-stream', fs.readFileSync(path.join(THU_MUC_TEP, ten)))) moi += 1;
          } catch (err) { console.error(`[KHO] Khong chuyen duoc tep ${ten}:`, err.message); }
        }
        if (moi) console.log(`[KHO] Da chuyen ${moi} tep dinh kem ghi chu tu may len co so du lieu`);
      }

      // Chuyen anh khach hang tu bang anh Postgres sang bucket rieng tu (neu vua bat NEON_S3_RT_*)
      if (kho.dangDungDB() && khoRiengTu.dangBat()) {
        let chuyen = 0;
        try {
          for (const a of (await kho.lietKeAnh()).filter((x) => laAnhKhach(x.id))) {
            const x = await kho.docAnh(a.id);
            if (x && await khoRiengTu.ghi(a.id, a.kieu, x.du_lieu)) { await kho.xoaAnh(a.id); chuyen += 1; }
          }
        } catch (err) { console.error('[KHO RIENG] Loi khi chuyen anh:', err.message); }
        if (chuyen) console.log(`[KHO RIENG] Da chuyen ${chuyen} anh khach hang sang bucket rieng tu`);
      }

      if (khoFile.dangBat()) khoFile.datPhepTrinhDuyet();
      return cheDo;
    })().catch((err) => {
      khoSanSangPromise = null;
      throw err;
    });
  }
  return khoSanSangPromise;
};

// Dam bao kho du lieu da san sang truoc khi xu ly API (can thiet cho serverless nhu Vercel)
app.use('/api', async (req, res, next) => {
  try {
    await khoiDongKho();
    return next();
  } catch (err) {
    return next(err);
  }
});

// ---- Dang ky cac module nghiep vu (Modular Monolith) ----
dangKyXacThuc(app, { cld });
dangKyTaiLen(app, { canQuyen });
dangKySanPham(app, { canQuyen });
dangKyCongTrinh(app, { canQuyen, phienHopLe, laToken, cld, kyCloudinary, goiCloudinary });
dangKyKhachHang(app, { canQuyen });
dangKyChamCong(app, { canQuyen });
dangKyGhiChu(app, { canQuyen });
dangKySaoLuu(app, { canQuyen });

// ---- API 404 & Phuc vu React SPA (frontend/dist) ----
app.use('/api', (req, res) => {
  res.status(404).json({ error: 'Không tìm thấy API: ' + req.originalUrl });
});

app.use('/images/tai-len', express.static(path.join(__dirname, '..', 'frontend', 'public', 'images', 'tai-len'), { maxAge: '7d' }));

const CLIENT_DIST = path.join(__dirname, '..', 'frontend', 'dist');
const CLIENT_INDEX = path.join(CLIENT_DIST, 'index.html');
app.use(express.static(CLIENT_DIST, { maxAge: '1y', index: false }));
app.get('/{*path}', (req, res) => {
  if (fs.existsSync(CLIENT_INDEX)) {
    return res.sendFile(CLIENT_INDEX);
  }
  if (req.path === '/') {
    return res.json({ status: 'ok', service: 'cameratd-backend', health: '/api/health' });
  }
  return res.status(404).json({ error: 'Không tìm thấy đường dẫn: ' + req.originalUrl });
});

// Middleware bat ngoai le tap trung: luon tra JSON chuan va ghi structured JSON log
app.use(xuLyLoi);

if (process.env.NODE_ENV !== 'test' && !process.env.VERCEL) {
  khoiDongKho().then(() => {
    app.listen(PORT, '0.0.0.0', () => {
      ghiLog('info', 'server_started', { port: PORT });
      // Giu Render goi Free khoi ngu sau 15 phut khong co truy cap
      if (process.env.RENDER_EXTERNAL_URL) {
        setInterval(() => {
          fetch(`${process.env.RENDER_EXTERNAL_URL}/api/categories`).catch(() => {});
        }, 10 * 60 * 1000).unref();
      }
    });
  }).catch((err) => {
    ghiLog('error', 'server_boot_failed', { message: err.message });
    process.exit(1);
  });
}

app.app = app;
app.khoiDongKho = khoiDongKho;
app.boGioiHanApi = boGioiHanApi;
module.exports = app;
