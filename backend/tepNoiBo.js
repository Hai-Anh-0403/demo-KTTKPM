// Lop luu/doc/xoa tep noi bo dung chung cho ghi chu dinh kem va anh khach hang.
// Co bucket rieng tu (NEON_S3_RT_*) thi anh khach hang vao do; con lai vao bang anh (Postgres) hoac o dia cuc bo.
const fs = require('fs');
const path = require('path');
const kho = require('./kho');
const khoRiengTu = require('./khoRiengTu');
const { THU_MUC_DU_LIEU, laAnhKhach } = require('./hangSo');

const THU_MUC_TEP = path.join(THU_MUC_DU_LIEU, 'ghi-chu-file');

const luuTep = async (id, kieu, buf) => {
  if (laAnhKhach(id) && khoRiengTu.dangBat()) return khoRiengTu.ghi(id, kieu, buf);
  if (kho.dangDungDB()) return kho.ghiAnh(id, kieu, buf);
  try {
    fs.mkdirSync(THU_MUC_TEP, { recursive: true });
    fs.writeFileSync(path.join(THU_MUC_TEP, id), buf);
    return true;
  } catch (err) {
    console.error('Loi luu tep ghi chu:', err.message);
    return false;
  }
};

const docTep = async (id) => {
  if (laAnhKhach(id) && khoRiengTu.dangBat()) {
    const b = await khoRiengTu.doc(id);
    if (b) return b;
  }
  if (kho.dangDungDB()) return (await kho.docAnh(id))?.du_lieu || null;
  try {
    return fs.readFileSync(path.join(THU_MUC_TEP, id));
  } catch {
    return null;
  }
};

const xoaTep = async (id) => {
  if (laAnhKhach(id) && khoRiengTu.dangBat()) await khoRiengTu.xoa(id);
  if (kho.dangDungDB()) return kho.xoaAnh(id);
  try {
    fs.rmSync(path.join(THU_MUC_TEP, id), { force: true });
    return true;
  } catch {
    return false;
  }
};

module.exports = { THU_MUC_TEP, luuTep, docTep, xoaTep };
