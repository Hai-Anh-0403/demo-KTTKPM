// Module Ghi chu quan tri, Thu muc, Tep dinh kem & Sao luu ghi chu (FR-07, BR-08)
const express = require('express');
const crypto = require('crypto');
const kho = require('../kho');
const { taoZip } = require('../zipTinh');
const { KHO_GHI_CHU, KHO_GHI_CHU_TM, TIEN_TO_TEP, LOI_LUU, chuoi, docGhiChu, docThuMuc } = require('../hangSo');
const { luuTep, docTep, xoaTep } = require('../tepNoiBo');

const MAX_GHI_CHU = 500;
const DUOI_TEP = ['doc', 'docx', 'xls', 'xlsx', 'csv', 'ppt', 'pptx', 'pdf', 'txt', 'png', 'jpg', 'jpeg', 'webp'];
const TOI_DA_TEP = 15 * 1024 * 1024;
const TEP_TOI_DA_MOI_GHI_CHU = 20;

const chuanHoaGhiChu = (b = {}) => ({
  thuMuc: docThuMuc().some((t) => t.id === b.thuMuc) ? b.thuMuc : '',
  tieuDe: String(b.tieuDe ?? '').trim().slice(0, 200),
  noiDung: String(b.noiDung ?? '').slice(0, 50000),
  ghim: Boolean(b.ghim)
});

const tenThuMucHopLe = (b, ds, boQuaId) => {
  const ten = chuoi(b?.ten, 60);
  if (!ten) return { loi: 'Nhập tên thư mục' };
  if (ds.some((t) => t.id !== boQuaId && t.ten.toLowerCase() === ten.toLowerCase())) {
    return { loi: 'Đã có thư mục tên này' };
  }
  return { ten };
};

const tenAnToan = (v, macDinh) => String(v || '').replace(/[\\/:*?"<>|\r\n]+/g, '_').trim().slice(0, 80) || macDinh;
const duyNhat = (da, ten) => {
  let t = ten;
  for (let n = 2; da.has(t.toLowerCase()); n++) t = `${ten} (${n})`;
  da.add(t.toLowerCase());
  return t;
};

const dangKyGhiChu = (app, { canQuyen }) => {
  app.get('/api/ghi-chu', canQuyen, (req, res) => res.json(docGhiChu()));

  app.post('/api/ghi-chu', canQuyen, async (req, res) => {
    const ds = docGhiChu();
    if (ds.length >= MAX_GHI_CHU) return res.status(400).json({ error: `Tối đa ${MAX_GHI_CHU} ghi chú, hãy xóa bớt` });
    const bay = new Date().toISOString();
    const moi = { id: `gc-${Date.now()}`, ...chuanHoaGhiChu(req.body), taoLuc: bay, suaLuc: bay };
    ds.unshift(moi);
    if (!(await kho.ghi(KHO_GHI_CHU, ds))) return res.status(500).json(LOI_LUU);
    res.status(201).json(moi);
  });

  app.post('/api/ghi-chu/:id/dinh-kem', canQuyen, express.raw({ type: () => true, limit: '16mb' }), async (req, res) => {
    const i = docGhiChu().findIndex((g) => g.id === req.params.id);
    if (i === -1) return res.status(404).json({ error: 'Không tìm thấy ghi chú' });
    const ds = docGhiChu();

    const ten = chuoi(req.query.ten, 150).replace(/[\\/\r\n"]/g, '_') || 'tep';
    const duoi = ten.split('.').pop().toLowerCase();
    if (!DUOI_TEP.includes(duoi)) {
      return res.status(400).json({ error: 'Chỉ nhận Word, Excel, PowerPoint, PDF, TXT, CSV hoặc ảnh' });
    }
    const buf = req.body;
    if (!Buffer.isBuffer(buf) || !buf.length) return res.status(400).json({ error: 'Tệp trống' });
    if (buf.length > TOI_DA_TEP) return res.status(413).json({ error: 'Tệp quá nặng, tối đa 15MB' });
    if ((ds[i].dinhKem || []).length >= TEP_TOI_DA_MOI_GHI_CHU) {
      return res.status(400).json({ error: `Mỗi ghi chú tối đa ${TEP_TOI_DA_MOI_GHI_CHU} tệp` });
    }

    const tep = {
      id: `${TIEN_TO_TEP}${Date.now()}-${crypto.randomBytes(4).toString('hex')}`,
      ten,
      kichThuoc: buf.length,
      luc: new Date().toISOString()
    };
    if (!(await luuTep(tep.id, 'application/octet-stream', buf))) return res.status(500).json(LOI_LUU);

    const moi = docGhiChu();
    const j = moi.findIndex((g) => g.id === req.params.id);
    if (j === -1) { xoaTep(tep.id); return res.status(404).json({ error: 'Ghi chú đã bị xóa' }); }
    moi[j] = { ...moi[j], dinhKem: [...(moi[j].dinhKem || []), tep], suaLuc: new Date().toISOString() };
    if (!(await kho.ghi(KHO_GHI_CHU, moi))) { xoaTep(tep.id); return res.status(500).json(LOI_LUU); }
    res.status(201).json(tep);
  });

  app.get('/api/ghi-chu/dinh-kem/:fid', canQuyen, async (req, res) => {
    const tep = docGhiChu().flatMap((g) => g.dinhKem || []).find((t) => t.id === req.params.fid);
    if (!tep) return res.status(404).json({ error: 'Không tìm thấy tệp' });
    const buf = await docTep(tep.id);
    if (!buf) return res.status(404).json({ error: 'Tệp không còn trên máy chủ' });
    const kieuXem = {
      pdf: 'application/pdf',
      png: 'image/png',
      jpg: 'image/jpeg',
      jpeg: 'image/jpeg',
      webp: 'image/webp',
      txt: 'text/plain; charset=utf-8'
    }[tep.ten.split('.').pop().toLowerCase()];
    const xem = req.query.xem === '1' && kieuXem;
    res.setHeader('Content-Type', xem ? kieuXem : 'application/octet-stream');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Disposition', `${xem ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(tep.ten)}`);
    res.send(buf);
  });

  app.delete('/api/ghi-chu/:id/dinh-kem/:fid', canQuyen, async (req, res) => {
    const ds = docGhiChu();
    const i = ds.findIndex((g) => g.id === req.params.id);
    if (i === -1 || !(ds[i].dinhKem || []).some((t) => t.id === req.params.fid)) {
      return res.status(404).json({ error: 'Không tìm thấy tệp' });
    }
    ds[i] = { ...ds[i], dinhKem: ds[i].dinhKem.filter((t) => t.id !== req.params.fid) };
    if (!(await kho.ghi(KHO_GHI_CHU, ds))) return res.status(500).json(LOI_LUU);
    xoaTep(req.params.fid);
    res.json({ success: true });
  });

  app.put('/api/ghi-chu/:id', canQuyen, async (req, res) => {
    const ds = docGhiChu();
    const i = ds.findIndex((g) => g.id === req.params.id);
    if (i === -1) return res.status(404).json({ error: 'Không tìm thấy ghi chú' });
    ds[i] = { ...ds[i], ...chuanHoaGhiChu(req.body), suaLuc: new Date().toISOString() };
    if (!(await kho.ghi(KHO_GHI_CHU, ds))) return res.status(500).json(LOI_LUU);
    res.json(ds[i]);
  });

  app.delete('/api/ghi-chu/:id', canQuyen, async (req, res) => {
    const ds = docGhiChu();
    const g = ds.find((x) => x.id === req.params.id);
    if (!g) return res.status(404).json({ error: 'Không tìm thấy ghi chú' });
    if (!(await kho.ghi(KHO_GHI_CHU, ds.filter((x) => x.id !== req.params.id)))) return res.status(500).json(LOI_LUU);
    (g.dinhKem || []).forEach((t) => xoaTep(t.id));
    res.json({ success: true });
  });

  app.get('/api/ghi-chu-thu-muc', canQuyen, (req, res) => res.json(docThuMuc()));

  app.post('/api/ghi-chu-thu-muc', canQuyen, async (req, res) => {
    const ds = docThuMuc();
    if (ds.length >= 100) return res.status(400).json({ error: 'Tối đa 100 thư mục' });
    const v = tenThuMucHopLe(req.body, ds);
    if (v.loi) return res.status(400).json({ error: v.loi });
    const moi = { id: `tm-${Date.now()}`, ten: v.ten };
    ds.push(moi);
    if (!(await kho.ghi(KHO_GHI_CHU_TM, ds))) return res.status(500).json(LOI_LUU);
    res.status(201).json(moi);
  });

  app.put('/api/ghi-chu-thu-muc/:id', canQuyen, async (req, res) => {
    const ds = docThuMuc();
    const i = ds.findIndex((t) => t.id === req.params.id);
    if (i === -1) return res.status(404).json({ error: 'Không tìm thấy thư mục' });
    const v = tenThuMucHopLe(req.body, ds, ds[i].id);
    if (v.loi) return res.status(400).json({ error: v.loi });
    ds[i] = { ...ds[i], ten: v.ten };
    if (!(await kho.ghi(KHO_GHI_CHU_TM, ds))) return res.status(500).json(LOI_LUU);
    res.json(ds[i]);
  });

  app.delete('/api/ghi-chu-thu-muc/:id', canQuyen, async (req, res) => {
    const ds = docThuMuc();
    if (!ds.some((t) => t.id === req.params.id)) return res.status(404).json({ error: 'Không tìm thấy thư mục' });
    const ghiChu = docGhiChu().map((g) => (g.thuMuc === req.params.id ? { ...g, thuMuc: '' } : g));
    if (!(await kho.ghi(KHO_GHI_CHU, ghiChu))) return res.status(500).json(LOI_LUU);
    if (!(await kho.ghi(KHO_GHI_CHU_TM, ds.filter((t) => t.id !== req.params.id)))) return res.status(500).json(LOI_LUU);
    res.json({ success: true });
  });

  app.get('/api/ghi-chu-sao-luu', canQuyen, async (req, res) => {
    try {
      const thuMuc = docThuMuc();
      const ghiChu = docGhiChu();
      const muc = [];
      const daThuMuc = new Set();
      const tenThuMuc = new Map([['', 'Chưa phân loại']]);
      thuMuc.forEach((t) => tenThuMuc.set(t.id, duyNhat(daThuMuc, tenAnToan(t.ten, 'Thư mục'))));
      const daGhiChu = new Map();

      for (const g of ghiChu) {
        const tm = tenThuMuc.get(g.thuMuc || '') || 'Chưa phân loại';
        if (!daGhiChu.has(tm)) daGhiChu.set(tm, new Set());
        const dir = `${tm}/${duyNhat(daGhiChu.get(tm), tenAnToan(g.tieuDe || String(g.noiDung).split('\n')[0], 'Ghi chú'))}`;
        const tepTen = new Map((g.dinhKem || []).map((t) => [t.id, t.ten]));
        const chu = String(g.noiDung || '').replace(/\[\[tep:([\w-]+)\]\]/g, (m, id) => `[Tệp đính kèm: ${tepTen.get(id) || 'đã xóa'}]`);
        muc.push({
          ten: `${dir}/ghi-chu.txt`,
          duLieu: Buffer.from(`${g.tieuDe || ''}\r\nCập nhật: ${g.suaLuc || ''}\r\n\r\n${chu.replace(/\n/g, '\r\n')}\r\n`, 'utf8')
        });
        const daTep = new Set();
        for (const t of g.dinhKem || []) {
          const buf = await docTep(t.id);
          if (!buf) continue;
          const duoi = t.ten.includes('.') ? `.${t.ten.split('.').pop()}` : '';
          const goc = duyNhat(daTep, tenAnToan(t.ten.slice(0, t.ten.length - duoi.length), 'tep'));
          muc.push({ ten: `${dir}/${goc}${duoi}`, duLieu: buf });
        }
      }
      muc.unshift({
        ten: 'ghi-chu.json',
        duLieu: Buffer.from(JSON.stringify({ xuatLuc: new Date().toISOString(), thuMuc, ghiChu }, null, 2), 'utf8')
      });

      const zip = taoZip(muc);
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', `attachment; filename="ghi-chu-sao-luu-${new Date().toISOString().slice(0, 10)}.zip"`);
      res.send(zip);
    } catch (err) {
      console.error('Loi sao luu ghi chu:', err.message);
      res.status(500).json({ error: 'Không tạo được bản sao lưu, thử lại sau' });
    }
  });
};

module.exports = { dangKyGhiChu };
