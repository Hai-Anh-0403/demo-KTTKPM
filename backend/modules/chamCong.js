// Module Nhan vien & Cham cong (FR-05, BR-07, QAS-2)
const kho = require('../kho');
const { taoXlsx } = require('../xlsxTinh');
const { KHO_CHAM_CONG, LOI_LUU, chuoi, docChamCong } = require('../hangSo');

let hangChamCong = Promise.resolve();
const tuanTuChamCong = (viec) => (hangChamCong = hangChamCong.then(viec, viec));

const chuanNhanVien = (b = {}) => ({
  ten: chuoi(b.ten, 80),
  chucVu: chuoi(b.chucVu, 60),
  sdt: chuoi(b.sdt, 20)
});

const ngayHopLe = (ngay) =>
  /^\d{4}-\d{2}-\d{2}$/.test(ngay || '') && new Date(`${ngay}T00:00:00Z`).toISOString().slice(0, 10) === ngay;

const dangKyChamCong = (app, { canQuyen }) => {
  app.get('/api/cham-cong/xuat', canQuyen, (req, res) => {
    const khop = /^(\d{4})-(\d{2})$/.exec(String(req.query.thang || ''));
    if (!khop || +khop[2] < 1 || +khop[2] > 12) return res.status(400).json({ error: 'Tháng không hợp lệ' });
    const nam = +khop[1];
    const thang = +khop[2];
    const d = docChamCong();
    const soNgay = new Date(nam, thang, 0).getDate();
    const homNayVN = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' });
    const tienTo = `${nam}-${String(thang).padStart(2, '0')}-`;
    const daQua = `${tienTo}${String(soNgay).padStart(2, '0')}` < homNayVN;
    const THU = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

    const dau1 = [{ v: 'STT', s: 1 }, { v: 'Họ tên', s: 1 }, { v: 'Chức vụ', s: 1 }];
    const dau2 = [{ v: '', s: 1 }, { v: '', s: 1 }, { v: '', s: 1 }];
    for (let n = 1; n <= soNgay; n++) {
      const thu = new Date(nam, thang - 1, n).getDay();
      dau1.push({ v: n, s: 1 });
      dau2.push({ v: THU[thu], s: thu === 0 || thu === 6 ? 6 : 1 });
    }
    dau1.push({ v: 'Tổng công', s: 1 }, { v: 'Ngày 1 công', s: 1 }, { v: 'Ngày nửa công', s: 1 });
    dau2.push({ v: '', s: 1 }, { v: '', s: 1 }, { v: '', s: 1 });

    const hang = [[{ v: `BẢNG CHẤM CÔNG THÁNG ${thang}/${nam}`, s: 5 }], [], dau1, dau2];
    d.nhanVien.forEach((nv, i) => {
      const cong = d.cong[nv.id] || {};
      const r = [{ v: i + 1, s: 7 }, { v: nv.ten, s: 0 }, { v: nv.chucVu || '', s: 0 }];
      let tong = 0; let du = 0; let nua = 0;
      for (let n = 1; n <= soNgay; n++) {
        const g = cong[`${tienTo}${String(n).padStart(2, '0')}`] || 0;
        tong += g;
        if (g === 1) { du += 1; r.push({ v: 1, s: 2 }); }
        else if (g === 0.5) { nua += 1; r.push({ v: 0.5, s: 3 }); }
        else r.push({ v: '', s: daQua ? 4 : 0 });
      }
      r.push({ v: tong, s: 7 }, { v: du, s: 0 }, { v: nua, s: 0 });
      hang.push(r);
    });
    hang.push([], [{ v: 'Chú giải: xanh = 1 công · vàng = nửa công · đỏ = vắng (tháng đã qua)', s: 0 }]);

    const rong = [5, 24, 18, ...Array.from({ length: soNgay }, () => 4.5), 11, 12, 14];
    const ct = [[{ v: 'Ngày', s: 1 }, { v: 'Nhân viên', s: 1 }, { v: 'Chú thích', s: 1 }]];
    for (const nv of d.nhanVien) {
      Object.entries(d.chuThich[nv.id] || {})
        .filter(([k]) => k.startsWith(tienTo))
        .sort(([a], [b]) => a.localeCompare(b))
        .forEach(([k, v]) => ct.push([{ v: k.split('-').reverse().join('/'), s: 0 }, { v: nv.ten, s: 0 }, { v, s: 0 }]));
    }
    const file = taoXlsx([
      { ten: `Tháng ${thang}-${nam}`, hang, rong, dongKhoa: 4, cotKhoa: 3 },
      { ten: 'Chú thích', hang: ct, rong: [12, 24, 60] }
    ]);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="bang-cong-thang-${thang}-${nam}.xlsx"`);
    res.send(file);
  });

  app.get('/api/cham-cong', canQuyen, (req, res) => res.json(docChamCong()));

  app.post('/api/cham-cong/nhan-vien', canQuyen, (req, res) => tuanTuChamCong(async () => {
    const d = docChamCong();
    const nv = chuanNhanVien(req.body);
    if (!nv.ten) return res.status(400).json({ error: 'Nhập tên nhân viên' });
    if (d.nhanVien.length >= 200) return res.status(400).json({ error: 'Tối đa 200 nhân viên' });
    const moi = { id: `nv-${Date.now()}`, ...nv };
    d.nhanVien.push(moi);
    if (!(await kho.ghi(KHO_CHAM_CONG, d))) return res.status(500).json(LOI_LUU);
    res.status(201).json(moi);
  }));

  app.put('/api/cham-cong/nhan-vien/:id', canQuyen, (req, res) => tuanTuChamCong(async () => {
    const d = docChamCong();
    const i = d.nhanVien.findIndex((n) => n.id === req.params.id);
    if (i === -1) return res.status(404).json({ error: 'Không tìm thấy nhân viên' });
    const nv = chuanNhanVien(req.body);
    if (!nv.ten) return res.status(400).json({ error: 'Nhập tên nhân viên' });
    d.nhanVien[i] = { ...d.nhanVien[i], ...nv };
    if (!(await kho.ghi(KHO_CHAM_CONG, d))) return res.status(500).json(LOI_LUU);
    res.json(d.nhanVien[i]);
  }));

  app.delete('/api/cham-cong/nhan-vien/:id', canQuyen, (req, res) => tuanTuChamCong(async () => {
    const d = docChamCong();
    if (!d.nhanVien.some((n) => n.id === req.params.id)) {
      return res.status(404).json({ error: 'Không tìm thấy nhân viên' });
    }
    d.nhanVien = d.nhanVien.filter((n) => n.id !== req.params.id);
    delete d.cong[req.params.id];
    delete d.chuThich[req.params.id];
    if (!(await kho.ghi(KHO_CHAM_CONG, d))) return res.status(500).json(LOI_LUU);
    res.json({ success: true });
  }));

  app.put('/api/cham-cong/luu', canQuyen, (req, res) => tuanTuChamCong(async () => {
    const homNayVN = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' });
    const ds = req.body?.thayDoi;
    if (!Array.isArray(ds) || ds.length > 3000) return res.status(400).json({ error: 'Dữ liệu không hợp lệ' });
    const d = docChamCong();
    for (const x of ds) {
      if (!d.nhanVien.some((n) => n.id === x?.nhanVienId)) {
        return res.status(404).json({ error: 'Không tìm thấy nhân viên' });
      }
      let hopLe = false;
      try { hopLe = ngayHopLe(x.ngay); } catch { /* ngay vo nghia */ }
      if (!hopLe) return res.status(400).json({ error: 'Ngày không hợp lệ' });
      if (x.gia !== undefined && ![0, 0.5, 1].includes(x.gia)) {
        return res.status(400).json({ error: 'Giá trị công không hợp lệ' });
      }
      if (x.gia > 0 && x.ngay > homNayVN) {
        return res.status(400).json({ error: 'Chưa đến ngày này, không chấm công trước được' });
      }
      if (x.chuThich !== undefined && typeof x.chuThich !== 'string') {
        return res.status(400).json({ error: 'Chú thích không hợp lệ' });
      }
    }
    for (const x of ds) {
      if (x.gia !== undefined) {
        d.cong[x.nhanVienId] = d.cong[x.nhanVienId] || {};
        if (x.gia === 0) delete d.cong[x.nhanVienId][x.ngay];
        else d.cong[x.nhanVienId][x.ngay] = x.gia;
      }
      if (x.chuThich !== undefined) {
        const chu = chuoi(x.chuThich, 200);
        d.chuThich[x.nhanVienId] = d.chuThich[x.nhanVienId] || {};
        if (!chu) delete d.chuThich[x.nhanVienId][x.ngay];
        else d.chuThich[x.nhanVienId][x.ngay] = chu;
      }
    }
    if (!(await kho.ghi(KHO_CHAM_CONG, d))) return res.status(500).json(LOI_LUU);
    res.json({ success: true });
  }));
};

module.exports = { dangKyChamCong };
