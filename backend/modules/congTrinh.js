// Module Cong trinh, Cai dat trang chu & Hau truong thi cong (FR-03, FR-06)
const express = require('express');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const kho = require('../kho');
const khoFile = require('../khoFile');
const {
  THU_MUC_DU_LIEU,
  KHO_CONG_TRINH,
  KHO_CAI_DAT,
  KHO_GIAI_TRI,
  THU_MUC_GIAI_TRI,
  CAI_DAT_MAC_DINH,
  LIEN_HE_MAC_DINH,
  LOI_LUU,
  soDienThoai
} = require('../hangSo');

const GIAI_TRI_THU_MUC = path.join(THU_MUC_DU_LIEU, 'giai-tri-file');
const URL_FILE_MAY = '/api/giai-tri/file/';
const DUOI_HOP_LE = { image: ['.jpg', '.jpeg', '.png', '.webp', '.gif'], video: ['.mp4', '.mov', '.webm', '.m4v'] };
const KIEU_ANH = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif' };

const chuanHoaBai = (b = {}) => ({
  chuThich: String(b.chuThich || '').trim().slice(0, 300),
  ngay: /^\d{4}-\d{2}-\d{2}$/.test(b.ngay) ? b.ngay : new Date().toISOString().slice(0, 10),
  ghim: Boolean(b.ghim)
});

const thoat = (s) => String(s).replace(/([|=])/g, '\\$1');
const taoContext = (bai) => `caption=${thoat(bai.chuThich)}|ngay=${bai.ngay}|ghim=${bai.ghim ? 1 : 0}`;
const sapXep = (ds) => ds.sort((a, b) => Number(Boolean(b.ghim)) - Number(Boolean(a.ghim)) || b.ngay.localeCompare(a.ngay));
const laBaiHopLe = (id, loai) => /^giai-tri\/[\w-][\w.-]*$/.test(String(id)) && ['image', 'video'].includes(loai);
const trongKho = (id) => kho.doc(KHO_GIAI_TRI).some((b) => b.id === id);
const giaiMa = (s) => { try { return decodeURIComponent(s || ''); } catch { return ''; } };

const dangKyCongTrinh = (app, { canQuyen, phienHopLe, laToken, cld, kyCloudinary, goiCloudinary }) => {
  // ---- Nhat ky thi cong ----
  app.get('/api/projects', (req, res) => {
    const projects = kho.doc(KHO_CONG_TRINH);
    projects.sort((a, b) => new Date(b.startDate) - new Date(a.startDate));
    res.json(projects);
  });

  app.post('/api/projects', canQuyen, async (req, res) => {
    const projects = kho.doc(KHO_CONG_TRINH);
    const moi = {
      id: req.body.id || 'ct-' + Date.now(),
      title: req.body.title || '',
      address: req.body.address || '',
      customerType: req.body.customerType || '',
      startDate: req.body.startDate || new Date().toISOString().slice(0, 10),
      durationDays: Number(req.body.durationDays) || 0,
      status: req.body.status || 'Hoàn thành',
      description: req.body.description || '',
      image: req.body.image || '/images/cat_tools.jpg'
    };
    projects.push(moi);
    if (!(await kho.ghi(KHO_CONG_TRINH, projects))) return res.status(500).json(LOI_LUU);
    res.status(201).json(moi);
  });

  app.put('/api/projects/:id', canQuyen, async (req, res) => {
    const projects = kho.doc(KHO_CONG_TRINH);
    const i = projects.findIndex((p) => p.id === req.params.id);
    if (i === -1) return res.status(404).json({ error: 'Không tìm thấy công trình' });
    projects[i] = { ...projects[i], ...req.body, id: projects[i].id };
    if (!(await kho.ghi(KHO_CONG_TRINH, projects))) return res.status(500).json(LOI_LUU);
    res.json(projects[i]);
  });

  app.delete('/api/projects/:id', canQuyen, async (req, res) => {
    const projects = kho.doc(KHO_CONG_TRINH);
    const con = projects.filter((p) => p.id !== req.params.id);
    if (con.length === projects.length) return res.status(404).json({ error: 'Không tìm thấy công trình' });
    if (!(await kho.ghi(KHO_CONG_TRINH, con))) return res.status(500).json(LOI_LUU);
    res.json({ success: true });
  });

  // ---- Cai dat trang chu (thanh chay, banner, nut Goi/Zalo) ----
  app.get('/api/settings', (req, res) => {
    const s = kho.doc(KHO_CAI_DAT, CAI_DAT_MAC_DINH);
    const cu = Array.isArray(s) ? { ticker: [], banner: null } : s;
    res.json({ ...cu, lienHe: cu.lienHe || LIEN_HE_MAC_DINH });
  });

  app.put('/api/settings', canQuyen, async (req, res) => {
    const hienTai = kho.doc(KHO_CAI_DAT, CAI_DAT_MAC_DINH);
    const moi = {
      ticker: Array.isArray(req.body.ticker) ? req.body.ticker.filter((t) => t.trim()) : hienTai.ticker,
      banner: 'banner' in req.body ? req.body.banner : hienTai.banner,
      lienHe: req.body.lienHe && typeof req.body.lienHe === 'object'
        ? { dienThoai: soDienThoai(req.body.lienHe.dienThoai), zalo: soDienThoai(req.body.lienHe.zalo) }
        : (hienTai.lienHe || LIEN_HE_MAC_DINH)
    };
    if (!(await kho.ghi(KHO_CAI_DAT, moi))) return res.status(500).json(LOI_LUU);
    res.json(moi);
  });

  // ---- Hau truong thi cong (Giai tri) ----
  let cacheGiaiTri = null;

  app.get('/api/giai-tri', async (req, res) => {
    if (!cld) return res.json(sapXep(kho.doc(KHO_GIAI_TRI)));
    const laQuanTri = phienHopLe(laToken(req));
    if (!laQuanTri && cacheGiaiTri && Date.now() - cacheGiaiTri.luc < 60000) {
      return res.json(cacheGiaiTri.ds);
    }
    try {
      const [anh, video] = await Promise.all(['image', 'video'].map((loai) =>
        goiCloudinary(`/resources/${loai}/tags/${THU_MUC_GIAI_TRI}?context=true&max_results=100`)
      ));
      const ds = [...anh.resources, ...video.resources].map((r) => ({
        id: r.public_id,
        loai: r.resource_type,
        url: r.secure_url,
        chuThich: r.context?.custom?.caption || '',
        ngay: r.context?.custom?.ngay || r.created_at.slice(0, 10),
        ghim: r.context?.custom?.ghim === '1'
      }));
      const co = new Set(ds.map((b) => b.id));
      kho.doc(KHO_GIAI_TRI).forEach((b) => { if (!co.has(b.id)) ds.push(b); });
      sapXep(ds);
      cacheGiaiTri = { luc: Date.now(), ds };
      res.json(ds);
    } catch (err) {
      console.error('Lỗi tải giải trí:', err.message);
      res.status(502).json({ error: 'Không tải được ảnh/video' });
    }
  });

  app.post('/api/giai-tri/chu-ky', canQuyen, (req, res) => {
    if (!cld) return res.json({ uploadUrl: '/api/giai-tri/tai-len' });
    const thamSo = {
      context: taoContext(chuanHoaBai(req.body)),
      folder: THU_MUC_GIAI_TRI,
      tags: THU_MUC_GIAI_TRI,
      timestamp: Math.floor(Date.now() / 1000)
    };
    res.json({
      ...thamSo,
      signature: kyCloudinary(thamSo),
      api_key: cld.key,
      uploadUrl: `https://api.cloudinary.com/v1_1/${cld.cloud}/auto/upload`
    });
  });

  app.get('/api/giai-tri/che-do', canQuyen, (req, res) =>
    res.json({ cheDo: khoFile.dangBat() ? 'kho-neon' : cld ? 'cloudinary' : kho.dangDungDB() ? 'kho-du-lieu' : 'may' }));

  app.post('/api/giai-tri/tai-len', canQuyen, express.raw({ type: () => true, limit: '100mb' }), async (req, res) => {
    if (cld) return res.status(400).json({ error: 'Server đang dùng Cloudinary' });
    const duoi = path.extname(giaiMa(req.headers['x-ten-file'])).toLowerCase();
    const loai = Object.keys(DUOI_HOP_LE).find((k) => DUOI_HOP_LE[k].includes(duoi));
    if (!loai || !req.body?.length) {
      return res.status(400).json({ error: 'Chỉ nhận ảnh JPG, PNG, WEBP, GIF hoặc video MP4, MOV, WEBM' });
    }
    let bai = {};
    try { bai = JSON.parse(giaiMa(req.headers['x-bai']) || '{}'); } catch { /* mac dinh */ }

    const tenFile = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}${duoi}`;
    let url = URL_FILE_MAY + tenFile;

    if (loai === 'image' && kho.dangDungDB()) {
      if (!(await kho.ghiAnh(tenFile, KIEU_ANH[duoi] || 'image/jpeg', req.body))) {
        return res.status(500).json(LOI_LUU);
      }
      url = `/api/anh/${tenFile}`;
    } else {
      try {
        fs.mkdirSync(GIAI_TRI_THU_MUC, { recursive: true });
        fs.writeFileSync(path.join(GIAI_TRI_THU_MUC, tenFile), req.body);
      } catch (err) {
        console.error('Lỗi lưu file giải trí:', err);
        return res.status(500).json({ error: 'Không lưu được file' });
      }
    }

    const moi = { id: `${THU_MUC_GIAI_TRI}/${tenFile}`, loai, url, ...chuanHoaBai(bai) };
    if (!(await kho.ghi(KHO_GIAI_TRI, [...kho.doc(KHO_GIAI_TRI), moi]))) return res.status(500).json(LOI_LUU);
    res.status(201).json(moi);
  });

  app.post('/api/giai-tri/xong', canQuyen, async (req, res) => {
    const ten = khoFile.tenTuDiaChi(req.body?.url);
    if (!ten || !ten.startsWith(`${THU_MUC_GIAI_TRI}/`)) {
      return res.status(400).json({ error: 'Đường dẫn file không hợp lệ' });
    }
    const duoi = path.extname(ten).toLowerCase();
    const loai = Object.keys(DUOI_HOP_LE).find((k) => DUOI_HOP_LE[k].includes(duoi));
    if (!loai) return res.status(400).json({ error: 'Chỉ nhận ảnh hoặc video' });

    const tenBia = khoFile.tenTuDiaChi(req.body.poster);
    const coBia = loai === 'video' && tenBia && tenBia.startsWith(`${THU_MUC_GIAI_TRI}/`)
      && DUOI_HOP_LE.image.includes(path.extname(tenBia).toLowerCase());

    const moi = { id: ten, loai, url: req.body.url, ...(coBia ? { poster: req.body.poster } : {}), ...chuanHoaBai(req.body) };
    if (!(await kho.ghi(KHO_GIAI_TRI, [...kho.doc(KHO_GIAI_TRI), moi]))) return res.status(500).json(LOI_LUU);
    res.status(201).json(moi);
  });

  app.use('/api/giai-tri/file', express.static(GIAI_TRI_THU_MUC, { maxAge: '7d' }));

  app.put('/api/giai-tri', canQuyen, async (req, res) => {
    const { id, loai } = req.body || {};
    if (!laBaiHopLe(id, loai)) return res.status(400).json({ error: 'Bài không hợp lệ' });
    const bai = chuanHoaBai(req.body);

    if (!cld || trongKho(id)) {
      const ds = kho.doc(KHO_GIAI_TRI);
      const i = ds.findIndex((b) => b.id === id);
      if (i === -1) return res.status(404).json({ error: 'Không tìm thấy bài' });
      ds[i] = { ...ds[i], ...bai };
      if (!(await kho.ghi(KHO_GIAI_TRI, ds))) return res.status(500).json(LOI_LUU);
      cacheGiaiTri = null;
      return res.json(ds[i]);
    }
    try {
      await goiCloudinary(`/resources/${loai}/upload/${id}`, {
        method: 'POST',
        body: new URLSearchParams({ context: taoContext(bai) })
      });
      cacheGiaiTri = null;
      res.json({ id, loai, ...bai });
    } catch (err) {
      console.error('Lỗi sửa giải trí:', err.message);
      res.status(502).json({ error: 'Không lưu được, thử lại sau' });
    }
  });

  app.delete('/api/giai-tri', canQuyen, async (req, res) => {
    const { id, loai } = req.body || {};
    if (!laBaiHopLe(id, loai)) return res.status(400).json({ error: 'Bài không hợp lệ' });

    if (!cld || trongKho(id)) {
      const ds = kho.doc(KHO_GIAI_TRI);
      const bai = ds.find((b) => b.id === id);
      if (!bai) return res.status(404).json({ error: 'Không tìm thấy bài' });
      if (!(await kho.ghi(KHO_GIAI_TRI, ds.filter((b) => b.id !== id)))) return res.status(500).json(LOI_LUU);
      cacheGiaiTri = null;
      const tenKho = khoFile.tenTuDiaChi(bai.url);
      const tenBia = khoFile.tenTuDiaChi(bai.poster);
      if (tenBia) await khoFile.xoa(tenBia);
      if (tenKho) await khoFile.xoa(tenKho);
      else if (bai.url.startsWith('/api/anh/')) await kho.xoaAnh(path.basename(bai.url));
      else if (bai.url.startsWith(URL_FILE_MAY)) {
        fs.rmSync(path.join(GIAI_TRI_THU_MUC, path.basename(bai.url)), { force: true });
      }
      return res.json({ success: true });
    }
    try {
      await goiCloudinary(`/resources/${loai}/upload?public_ids[]=${encodeURIComponent(id)}`, { method: 'DELETE' });
      cacheGiaiTri = null;
      res.json({ success: true });
    } catch (err) {
      console.error('Lỗi xóa giải trí:', err.message);
      res.status(502).json({ error: 'Không xóa được, thử lại sau' });
    }
  });
};

module.exports = { dangKyCongTrinh };
