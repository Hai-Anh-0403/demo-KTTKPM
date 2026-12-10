// Module Sao luu / Khoi phuc / Hoan tac ZIP & Theo doi dung luong (FR-08, BR-09, QAS-4)
const express = require('express');
const fs = require('fs');
const path = require('path');
const kho = require('../kho');
const khoRiengTu = require('../khoRiengTu');
const { taoZip, docZip } = require('../zipTinh');
const {
  THU_MUC_DU_LIEU,
  DU_LIEU_SAO_LUU,
  KHO_SAO_LUU_NK,
  KHO_SAO_LUU_TRUOC,
  TIEN_TO_TEP,
  TIEN_TO_ANH_KH,
  LOI_LUU,
  laAnhKhach,
  docKhach
} = require('../hangSo');
const { THU_MUC_TEP } = require('../tepNoiBo');

const TOI_DA_SAO_LUU = 250 * 1024 * 1024;
const MA_TEP_HOP_LE = /^[\w.-]{1,200}$/;

const ghiCacMuc = async (du) => {
  for (const [ten, noiDung] of Object.entries(du)) {
    if (!(await kho.ghi(ten, noiDung))) throw new Error(`Không ghi được "${ten}"`);
  }
};

const dangKySaoLuu = (app, { canQuyen }) => {
  app.get('/api/he-thong/dung-luong', canQuyen, async (req, res) => {
    try {
      const gioiHan = (Number(process.env.NEON_GIOI_HAN_MB) || 1024) * 1048576;
      const khach = docKhach().flatMap((k) => k.thietBi || []).flatMap((t) => t.anh || []);
      const rieng = khach.filter((a) => a.kho === 'rieng');
      const kq = {
        cheDo: kho.dangDungDB() ? 'db' : 'file',
        gioiHan: kho.dangDungDB() ? gioiHan : null,
        khoRieng: { bat: khoRiengTu.dangBat(), soAnh: rieng.length, byte: rieng.reduce((a, x) => a + (x.kichThuoc || 0), 0) },
        tongAnhKhach: khach.length
      };
      if (kho.dangDungDB()) {
        const d = await kho.dungLuong();
        kq.tong = d.tong;
        kq.nhom = d.nhom;
      } else {
        const dem = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir).reduce((a, f) => a + fs.statSync(path.join(dir, f)).size, 0) : 0);
        kq.tong = dem(THU_MUC_DU_LIEU) + dem(THU_MUC_TEP);
        kq.nhom = [];
      }
      res.json(kq);
    } catch (err) {
      console.error('Loi do dung luong:', err.message);
      res.status(500).json({ error: 'Không đo được dung lượng' });
    }
  });

  app.get('/api/sao-luu/thong-tin', canQuyen, (req, res) => {
    res.json({
      lanCuoi: kho.doc(KHO_SAO_LUU_NK, {}).lanCuoi || null,
      banTruoc: kho.doc(KHO_SAO_LUU_TRUOC, null)?.luc || null
    });
  });

  app.get('/api/sao-luu/toan-bo', canQuyen, async (req, res) => {
    try {
      const muc = [];
      const tep = [];
      for (const [ten, macDinh] of Object.entries(DU_LIEU_SAO_LUU)) {
        muc.push({ ten: `du-lieu/${ten}.json`, duLieu: Buffer.from(JSON.stringify(kho.doc(ten, macDinh), null, 2), 'utf8') });
      }
      let tong = 0;
      let boQua = 0;
      const themTep = (id, kieu, buf, anhKhach) => {
        if (tong + buf.length > TOI_DA_SAO_LUU) {
          if (anhKhach) boQua += 1;
          return !anhKhach ? false : true;
        }
        tong += buf.length;
        tep.push({ id, kieu });
        muc.push({ ten: `tep/${id}`, duLieu: buf });
        return true;
      };
      const daCo = new Set();
      if (kho.dangDungDB()) {
        const ds = await kho.lietKeAnh();
        for (const a of [...ds.filter((x) => !laAnhKhach(x.id)), ...ds.filter((x) => laAnhKhach(x.id))]) {
          const x = await kho.docAnh(a.id);
          if (!x) continue;
          if (!themTep(a.id, a.kieu, x.du_lieu, laAnhKhach(a.id))) {
            return res.status(413).json({ error: 'Dữ liệu quá lớn để sao lưu một lần (trên 250MB)' });
          }
          daCo.add(a.id);
        }
      } else if (fs.existsSync(THU_MUC_TEP)) {
        for (const id of fs.readdirSync(THU_MUC_TEP)) {
          themTep(id, 'application/octet-stream', fs.readFileSync(path.join(THU_MUC_TEP, id)), laAnhKhach(id));
          daCo.add(id);
        }
      }
      if (khoRiengTu.dangBat()) {
        for (const a of docKhach().flatMap((k) => k.thietBi || []).flatMap((t) => t.anh || [])) {
          if (daCo.has(a.id)) continue;
          const buf = await khoRiengTu.doc(a.id);
          if (buf) themTep(a.id, a.kieu || 'image/jpeg', buf, true);
        }
      }
      const bay = new Date().toISOString();
      muc.unshift({
        ten: 'manifest.json',
        duLieu: Buffer.from(JSON.stringify({ phienBan: 1, taoLuc: bay, nhom: Object.keys(DU_LIEU_SAO_LUU), tep, boQuaAnh: boQua }, null, 2), 'utf8')
      });
      const zip = taoZip(muc);
      await kho.ghi(KHO_SAO_LUU_NK, { lanCuoi: bay });
      res.setHeader('X-Anh-Bo-Qua', String(boQua));
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', `attachment; filename="sao-luu-smarthometd-${bay.slice(0, 10)}.zip"`);
      res.send(zip);
    } catch (err) {
      console.error('Loi sao luu toan bo:', err.message);
      res.status(500).json({ error: 'Không tạo được bản sao lưu, thử lại sau' });
    }
  });

  app.post('/api/sao-luu/khoi-phuc', canQuyen, express.raw({ type: () => true, limit: '260mb' }), async (req, res) => {
    let muc;
    try { muc = docZip(req.body); } catch (err) { return res.status(400).json({ error: err.message }); }
    let manifest;
    try { manifest = JSON.parse(muc.find((x) => x.ten === 'manifest.json')?.duLieu.toString('utf8')); } catch { manifest = null; }
    if (manifest?.phienBan !== 1) return res.status(400).json({ error: 'Đây không phải file sao lưu của web này' });

    const du = {};
    for (const x of muc) {
      const khop = /^du-lieu\/([\w-]+)\.json$/.exec(x.ten);
      if (!khop || !(khop[1] in DU_LIEU_SAO_LUU)) continue;
      let noiDung;
      try { noiDung = JSON.parse(x.duLieu.toString('utf8')); } catch {
        return res.status(400).json({ error: `Mục "${khop[1]}" trong file bị hỏng` });
      }
      const macDinh = DU_LIEU_SAO_LUU[khop[1]];
      const dungKieu = Array.isArray(macDinh) ? Array.isArray(noiDung) : noiDung && typeof noiDung === 'object' && !Array.isArray(noiDung);
      if (!dungKieu) return res.status(400).json({ error: `Mục "${khop[1]}" trong file sai định dạng` });
      du[khop[1]] = noiDung;
    }
    if (!Object.keys(du).length) return res.status(400).json({ error: 'File không có dữ liệu để khôi phục' });

    try {
      const truoc = {
        luc: new Date().toISOString(),
        duLieu: Object.fromEntries(Object.entries(DU_LIEU_SAO_LUU).map(([t, d]) => [t, kho.doc(t, d)]))
      };
      if (!(await kho.ghi(KHO_SAO_LUU_TRUOC, truoc))) return res.status(500).json(LOI_LUU);
      await ghiCacMuc(du);

      let soTep = 0;
      for (const x of muc) {
        if (!x.ten.startsWith('tep/')) continue;
        const id = x.ten.slice(4);
        if (!MA_TEP_HOP_LE.test(id)) continue;
        const kieu = manifest.tep?.find((t) => t.id === id)?.kieu || 'application/octet-stream';
        if (laAnhKhach(id) && khoRiengTu.dangBat()) {
          if (await khoRiengTu.ghi(id, kieu, x.duLieu)) soTep += 1;
        } else if (kho.dangDungDB()) {
          if (await kho.ghiAnhDe(id, kieu, x.duLieu)) soTep += 1;
        } else if (id.startsWith(TIEN_TO_TEP) || id.startsWith(TIEN_TO_ANH_KH)) {
          fs.mkdirSync(THU_MUC_TEP, { recursive: true });
          fs.writeFileSync(path.join(THU_MUC_TEP, id), x.duLieu);
          soTep += 1;
        }
      }
      res.json({ khoiPhuc: Object.keys(du), soTep });
    } catch (err) {
      console.error('Loi khoi phuc:', err.message);
      res.status(500).json({ error: `${err.message}. Bấm "Hoàn tác" để quay về dữ liệu trước khi khôi phục.` });
    }
  });

  app.post('/api/sao-luu/hoan-tac', canQuyen, async (req, res) => {
    const truoc = kho.doc(KHO_SAO_LUU_TRUOC, null);
    if (!truoc?.duLieu) return res.status(404).json({ error: 'Không có bản nào để hoàn tác' });
    try {
      await ghiCacMuc(truoc.duLieu);
      await kho.ghi(KHO_SAO_LUU_TRUOC, null);
      res.json({ success: true });
    } catch (err) {
      console.error('Loi hoan tac:', err.message);
      res.status(500).json(LOI_LUU);
    }
  });
};

module.exports = { dangKySaoLuu };
