// Module Khach hang, Thiet bi da lap & Anh tem rieng tu (FR-04, BR-05, QAS-2)
const express = require('express');
const crypto = require('crypto');
const kho = require('../kho');
const khoRiengTu = require('../khoRiengTu');
const { KHO_KHACH_HANG, TIEN_TO_ANH_KH, LOI_LUU, chuoi, docKhach } = require('../hangSo');
const { luuTep, docTep, xoaTep } = require('../tepNoiBo');

let hangKhach = Promise.resolve(); // ghi lan luot, tranh de mat thay doi khi bam nhanh
const tuanTuKhach = (viec) => (hangKhach = hangKhach.then(viec, viec));

const ngayChuan = (v) => {
  const t = String(v || '').trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(t) && new Date(`${t}T00:00:00Z`).toISOString().slice(0, 10) === t ? t : '';
};

const chuanKhach = (b = {}) => ({
  ten: chuoi(b.ten, 120),
  sdt: chuoi(b.sdt, 20),
  diaChi: chuoi(b.diaChi, 250),
  ghiChu: chuoi(b.ghiChu, 1000)
});

const soTrongKhoang = (v, min, max, macDinh) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : macDinh;
};

const chuanThietBi = (b = {}) => ({
  ten: chuoi(b.ten, 150),
  soLuong: soTrongKhoang(b.soLuong, 1, 9999, 1),
  congTrinh: chuoi(b.congTrinh, 200),
  ngayLapDat: ngayChuan(b.ngayLapDat),
  baoHanhThang: soTrongKhoang(b.baoHanhThang, 0, 120, 12),
  tenMay: chuoi(b.tenMay, 150),
  ma: chuoi(b.ma ?? b.seri, 120),
  ghiChu: chuoi(b.ghiChu, 1000)
});

const KIEU_ANH_KH = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
const TOI_DA_ANH_KH = 8 * 1024 * 1024;
const ANH_TOI_DA_MOI_THIET_BI = 4;
const xoaAnhThietBi = (tb) => (tb?.anh || []).forEach((a) => xoaTep(a.id));

const dangKyKhachHang = (app, { canQuyen }) => {
  app.get('/api/khach-hang', canQuyen, (req, res) => res.json(docKhach()));

  app.post('/api/khach-hang', canQuyen, (req, res) => tuanTuKhach(async () => {
    const ds = docKhach();
    const k = chuanKhach(req.body);
    if (!k.ten) return res.status(400).json({ error: 'Nhập tên khách hàng' });
    if (ds.length >= 5000) return res.status(400).json({ error: 'Tối đa 5000 khách hàng' });
    const moi = { id: `kh-${Date.now()}`, ...k, taoLuc: new Date().toISOString(), thietBi: [] };
    ds.unshift(moi);
    if (!(await kho.ghi(KHO_KHACH_HANG, ds))) return res.status(500).json(LOI_LUU);
    res.status(201).json(moi);
  }));

  app.put('/api/khach-hang/:id', canQuyen, (req, res) => tuanTuKhach(async () => {
    const ds = docKhach();
    const i = ds.findIndex((k) => k.id === req.params.id);
    if (i === -1) return res.status(404).json({ error: 'Không tìm thấy khách hàng' });
    const k = chuanKhach(req.body);
    if (!k.ten) return res.status(400).json({ error: 'Nhập tên khách hàng' });
    ds[i] = { ...ds[i], ...k };
    if (!(await kho.ghi(KHO_KHACH_HANG, ds))) return res.status(500).json(LOI_LUU);
    res.json(ds[i]);
  }));

  app.delete('/api/khach-hang/:id', canQuyen, (req, res) => tuanTuKhach(async () => {
    const ds = docKhach();
    const k = ds.find((x) => x.id === req.params.id);
    if (!k) return res.status(404).json({ error: 'Không tìm thấy khách hàng' });
    if (!(await kho.ghi(KHO_KHACH_HANG, ds.filter((x) => x.id !== req.params.id)))) return res.status(500).json(LOI_LUU);
    (k.thietBi || []).forEach(xoaAnhThietBi);
    res.json({ success: true });
  }));

  app.post('/api/khach-hang/:id/thiet-bi', canQuyen, (req, res) => tuanTuKhach(async () => {
    const ds = docKhach();
    const i = ds.findIndex((k) => k.id === req.params.id);
    if (i === -1) return res.status(404).json({ error: 'Không tìm thấy khách hàng' });
    const tb = chuanThietBi(req.body);
    if (!tb.ten) return res.status(400).json({ error: 'Nhập tên thiết bị' });
    if (!tb.ngayLapDat) return res.status(400).json({ error: 'Chọn ngày lắp đặt' });
    if ((ds[i].thietBi || []).length >= 1000) return res.status(400).json({ error: 'Mỗi khách tối đa 1000 thiết bị' });
    const moi = { id: `tb-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`, ...tb };
    ds[i].thietBi = [...(ds[i].thietBi || []), moi];
    if (!(await kho.ghi(KHO_KHACH_HANG, ds))) return res.status(500).json(LOI_LUU);
    res.status(201).json(moi);
  }));

  app.put('/api/khach-hang/:id/thiet-bi/:tid', canQuyen, (req, res) => tuanTuKhach(async () => {
    const ds = docKhach();
    const i = ds.findIndex((k) => k.id === req.params.id);
    const j = i === -1 ? -1 : (ds[i].thietBi || []).findIndex((t) => t.id === req.params.tid);
    if (j === -1) return res.status(404).json({ error: 'Không tìm thấy thiết bị' });
    const tb = chuanThietBi(req.body);
    if (!tb.ten) return res.status(400).json({ error: 'Nhập tên thiết bị' });
    if (!tb.ngayLapDat) return res.status(400).json({ error: 'Chọn ngày lắp đặt' });
    ds[i].thietBi[j] = { ...ds[i].thietBi[j], ...tb };
    if (!(await kho.ghi(KHO_KHACH_HANG, ds))) return res.status(500).json(LOI_LUU);
    res.json(ds[i].thietBi[j]);
  }));

  app.delete('/api/khach-hang/:id/thiet-bi/:tid', canQuyen, (req, res) => tuanTuKhach(async () => {
    const ds = docKhach();
    const i = ds.findIndex((k) => k.id === req.params.id);
    if (i === -1 || !(ds[i].thietBi || []).some((t) => t.id === req.params.tid)) {
      return res.status(404).json({ error: 'Không tìm thấy thiết bị' });
    }
    const cu = ds[i].thietBi.find((t) => t.id === req.params.tid);
    ds[i].thietBi = ds[i].thietBi.filter((t) => t.id !== req.params.tid);
    if (!(await kho.ghi(KHO_KHACH_HANG, ds))) return res.status(500).json(LOI_LUU);
    xoaAnhThietBi(cu);
    res.json({ success: true });
  }));

  app.post('/api/khach-hang/:id/thiet-bi/:tid/anh', canQuyen, express.raw({ type: () => true, limit: '9mb' }), async (req, res) => {
    const ten = chuoi(req.query.ten, 120).replace(/[\\/\r\n"]/g, '_') || 'anh';
    const kieu = KIEU_ANH_KH[ten.split('.').pop().toLowerCase()];
    if (!kieu) return res.status(400).json({ error: 'Chỉ nhận ảnh JPG, PNG hoặc WEBP' });
    const buf = req.body;
    if (!Buffer.isBuffer(buf) || !buf.length) return res.status(400).json({ error: 'Ảnh trống' });
    if (buf.length > TOI_DA_ANH_KH) return res.status(413).json({ error: 'Ảnh quá nặng, tối đa 8MB' });
    const tb0 = docKhach().find((k) => k.id === req.params.id)?.thietBi?.find((t) => t.id === req.params.tid);
    if (!tb0) return res.status(404).json({ error: 'Không tìm thấy thiết bị' });
    if ((tb0.anh || []).length >= ANH_TOI_DA_MOI_THIET_BI) {
      return res.status(400).json({ error: `Mỗi thiết bị tối đa ${ANH_TOI_DA_MOI_THIET_BI} ảnh` });
    }

    const anh = {
      id: `${TIEN_TO_ANH_KH}${Date.now()}-${crypto.randomBytes(4).toString('hex')}`,
      ten,
      kieu,
      kichThuoc: buf.length,
      kho: khoRiengTu.dangBat() ? 'rieng' : 'db'
    };
    if (!(await luuTep(anh.id, kieu, buf))) return res.status(500).json(LOI_LUU);

    return tuanTuKhach(async () => {
      const ds = docKhach();
      const k = ds.find((x) => x.id === req.params.id);
      const tb = k?.thietBi?.find((t) => t.id === req.params.tid);
      if (!tb) { xoaTep(anh.id); return res.status(404).json({ error: 'Thiết bị đã bị xóa' }); }
      if ((tb.anh || []).length >= ANH_TOI_DA_MOI_THIET_BI) {
        xoaTep(anh.id);
        return res.status(400).json({ error: `Mỗi thiết bị tối đa ${ANH_TOI_DA_MOI_THIET_BI} ảnh` });
      }
      tb.anh = [...(tb.anh || []), anh];
      if (!(await kho.ghi(KHO_KHACH_HANG, ds))) { xoaTep(anh.id); return res.status(500).json(LOI_LUU); }
      res.status(201).json(anh);
    });
  });

  app.get('/api/khach-hang/anh/:aid', canQuyen, async (req, res) => {
    const anh = docKhach().flatMap((k) => k.thietBi || []).flatMap((t) => t.anh || []).find((a) => a.id === req.params.aid);
    if (!anh) return res.status(404).json({ error: 'Không tìm thấy ảnh' });
    const buf = await docTep(anh.id);
    if (!buf) return res.status(404).json({ error: 'Ảnh không còn trên máy chủ' });
    res.setHeader('Content-Type', anh.kieu);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=86400');
    res.send(buf);
  });

  app.delete('/api/khach-hang/:id/thiet-bi/:tid/anh/:aid', canQuyen, (req, res) => tuanTuKhach(async () => {
    const ds = docKhach();
    const tb = ds.find((k) => k.id === req.params.id)?.thietBi?.find((t) => t.id === req.params.tid);
    if (!tb || !(tb.anh || []).some((a) => a.id === req.params.aid)) {
      return res.status(404).json({ error: 'Không tìm thấy ảnh' });
    }
    tb.anh = tb.anh.filter((a) => a.id !== req.params.aid);
    if (!(await kho.ghi(KHO_KHACH_HANG, ds))) return res.status(500).json(LOI_LUU);
    xoaTep(req.params.aid);
    res.json({ success: true });
  }));
};

module.exports = { dangKyKhachHang };
