// Module Tai len & Kho anh cong khai:
// - Xin Presigned PUT URL len Neon Object Storage (/api/tai-len/chu-ky)
// - Fallback tai base64 qua server (/api/upload) -> Cloudinary / bang anh Postgres / file cuc bo
// - Phuc vu anh luu trong bang anh Postgres (/api/anh/:id)
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const kho = require('../kho');
const khoFile = require('../khoFile');
const { THU_MUC_GIAI_TRI, TIEN_TO_TEP, TIEN_TO_ANH_KH, LOI_LUU } = require('../hangSo');

const cld = (() => {
  try {
    const u = new URL(process.env.CLOUDINARY_URL);
    return { cloud: u.hostname, key: decodeURIComponent(u.username), secret: decodeURIComponent(u.password) };
  } catch {
    return null;
  }
})();

const kyCloudinary = (thamSo) => crypto.createHash('sha1')
  .update(Object.keys(thamSo).sort().map((k) => `${k}=${thamSo[k]}`).join('&') + cld.secret)
  .digest('hex');

const goiCloudinary = async (duongDan, tuyChon = {}) => {
  const res = await fetch(`https://api.cloudinary.com/v1_1/${cld.cloud}${duongDan}`, {
    ...tuyChon,
    headers: { Authorization: 'Basic ' + Buffer.from(`${cld.key}:${cld.secret}`).toString('base64') }
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error?.message || `Cloudinary lỗi ${res.status}`);
  return data;
};

const taiAnhLenCloudinary = async (buf, tenFile) => {
  const thamSo = {
    folder: 'san-pham',
    public_id: tenFile.replace(/\.\w+$/, ''),
    timestamp: Math.floor(Date.now() / 1000)
  };
  const form = new FormData();
  Object.entries(thamSo).forEach(([k, v]) => form.append(k, String(v)));
  form.append('api_key', cld.key);
  form.append('signature', kyCloudinary(thamSo));
  form.append('file', new Blob([buf]), tenFile);
  const r = await fetch(`https://api.cloudinary.com/v1_1/${cld.cloud}/image/upload`, { method: 'POST', body: form });
  const kq = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(kq.error?.message || `Cloudinary loi ${r.status}`);
  return kq.secure_url;
};

const DUOI_THEO_KIEU = {
  'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/gif': '.gif',
  'video/mp4': '.mp4', 'video/quicktime': '.mov', 'video/webm': '.webm'
};

const dangKyTaiLen = (app, { canQuyen }) => {
  app.post('/api/tai-len/chu-ky', canQuyen, async (req, res) => {
    if (!khoFile.dangBat()) return res.json({ cach: 'server' });

    const kieu = String(req.body?.kieu || '');
    const duoi = DUOI_THEO_KIEU[kieu];
    if (!duoi) return res.status(400).json({ error: 'Chỉ nhận ảnh JPG, PNG, WEBP, GIF hoặc video MP4, MOV, WEBM' });

    const thuMuc = req.body?.thuMuc === THU_MUC_GIAI_TRI ? THU_MUC_GIAI_TRI : 'san-pham';
    const goc = String(req.body?.ten || 'file').replace(/\.\w+$/, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40);
    const ten = `${thuMuc}/${goc || 'file'}-${Date.now()}-${crypto.randomBytes(3).toString('hex')}${duoi}`;

    try {
      res.json({
        cach: 's3',
        ten,
        uploadUrl: await khoFile.kyTaiLen(ten, kieu),
        url: khoFile.diaChi(ten),
        dauMuc: khoFile.dauMucTaiLen(kieu)
      });
    } catch (err) {
      console.error('Loi ky tai len:', err.message);
      res.status(502).json({ error: 'Không xin được phép tải lên, thử lại sau' });
    }
  });

  app.post('/api/upload', canQuyen, async (req, res) => {
    const { data, name } = req.body || {};
    const khop = /^data:image\/(png|jpe?g|webp);base64,(.+)$/.exec(data || '');
    if (!khop) return res.status(400).json({ error: 'Chỉ nhận ảnh PNG, JPG hoặc WEBP' });

    const duoi = khop[1] === 'jpeg' ? 'jpg' : khop[1];
    const buf = Buffer.from(khop[2], 'base64');
    if (buf.length > 6 * 1024 * 1024) {
      return res.status(413).json({ error: 'Ảnh quá nặng, tối đa 6MB. Nén bớt rồi tải lại.' });
    }

    const anToan = String(name || 'anh').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40);
    const tenFile = `${anToan}-${Date.now()}.${duoi}`;

    if (cld) {
      try {
        return res.json({ url: await taiAnhLenCloudinary(buf, tenFile) });
      } catch (err) {
        console.error('Loi tai anh len Cloudinary:', err.message);
        return res.status(502).json({ error: 'Không tải được ảnh lên kho ảnh, thử lại sau' });
      }
    }

    if (kho.dangDungDB()) {
      if (!(await kho.ghiAnh(tenFile, `image/${khop[1]}`, buf))) return res.status(500).json(LOI_LUU);
      return res.json({ url: `/api/anh/${tenFile}` });
    }

    const thuMuc = path.join(__dirname, '..', '..', 'frontend', 'public', 'images', 'tai-len');
    try {
      fs.mkdirSync(thuMuc, { recursive: true });
      fs.writeFileSync(path.join(thuMuc, tenFile), buf);
      res.json({ url: `/images/tai-len/${tenFile}` });
    } catch (err) {
      console.error('Lỗi lưu ảnh:', err);
      res.status(500).json({ error: 'Không lưu được ảnh' });
    }
  });

  app.get('/api/anh/:id', async (req, res) => {
    if (req.params.id.startsWith(TIEN_TO_TEP) || req.params.id.startsWith(TIEN_TO_ANH_KH)) {
      return res.status(404).json({ error: 'Không tìm thấy ảnh' });
    }
    if (!kho.dangDungDB()) return res.status(404).json({ error: 'Không có ảnh' });
    try {
      const anh = await kho.docAnh(req.params.id);
      if (!anh) return res.status(404).json({ error: 'Không tìm thấy ảnh' });
      res.setHeader('Content-Type', anh.kieu);
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      res.send(anh.du_lieu);
    } catch (err) {
      console.error('Loi doc anh:', err.message);
      res.status(500).json({ error: 'Không đọc được ảnh' });
    }
  });
};

module.exports = { cld, kyCloudinary, goiCloudinary, dangKyTaiLen };
