// Module San pham & Danh muc (FR-01, FR-02, FR-09; BR-02, BR-03, BR-04)
const kho = require('../kho');
const { KHO_SAN_PHAM, KHO_DANH_MUC, LOI_LUU, chuoi, docDanhMuc } = require('../hangSo');

const ICON_DANH_MUC = ['cctv', 'zap', 'droplets', 'wifi', 'wrench', 'lightbulb', 'shield', 'package', 'plug', 'sun'];
const trungTen = (ds, ten, boQuaId) =>
  ds.some((d) => d.id !== boQuaId && d.ten.toLowerCase() === ten.toLowerCase());

const kiemDanhMuc = (b, ds, boQuaId) => {
  const ten = chuoi(b.ten, 60);
  if (!ten) return { loi: 'Nhập tên danh mục' };
  if (ten.toLowerCase() === 'tất cả') return { loi: '"Tất cả" là mục có sẵn, chọn tên khác' };
  if (trungTen(ds, ten, boQuaId)) return { loi: 'Đã có danh mục tên này' };
  const loai = [];
  for (const l of (Array.isArray(b.loai) ? b.loai : []).map((x) => chuoi(x, 40)).filter(Boolean)) {
    if (!loai.some((x) => x.toLowerCase() === l.toLowerCase())) loai.push(l);
  }
  return { ten, icon: ICON_DANH_MUC.includes(b.icon) ? b.icon : 'package', loai: loai.slice(0, 30) };
};

const dsChuoi = (v, soDong, max = 500) =>
  (Array.isArray(v) ? v : []).map((x) => chuoi(x, max)).filter(Boolean).slice(0, soDong);

const soTien = (v) => {
  const n = Number(String(v ?? '').replace(/[^\d]/g, ''));
  return n > 0 && n < 1e12 ? n : null;
};

const chuanHoaGia = (g) => {
  let tu = soTien(g?.tu);
  let den = soTien(g?.den);
  if (tu && den && tu > den) [tu, den] = [den, tu];
  return { tu, den, ghiChu: chuoi(g?.ghiChu, 120) };
};

const dsThongTin = (v) => (Array.isArray(v) ? v : [])
  .map((m) => ({ tieuDe: chuoi(m?.tieuDe, 120), noiDung: dsChuoi(m?.noiDung, 30, 1000) }))
  .filter((m) => m.tieuDe && m.noiDung.length)
  .slice(0, 20);

const chuanHoaSanPham = (b = {}) => {
  const images = dsChuoi(b.images, 12);
  const specs = {};
  for (const [nhan, giaTri] of Object.entries(b.specs && typeof b.specs === 'object' ? b.specs : {})) {
    if (chuoi(nhan, 80) && chuoi(giaTri, 300)) specs[chuoi(nhan, 80)] = chuoi(giaTri, 300);
  }
  return {
    name: chuoi(b.name, 200),
    brand: chuoi(b.brand, 80),
    category: chuoi(b.category, 80),
    loai: chuoi(b.loai, 40),
    subTitle: chuoi(b.subTitle, 200),
    unit: chuoi(b.unit, 20) || 'chiếc',
    featured: Boolean(b.featured),
    image: images[0] || '',
    images,
    noiBat: (Array.isArray(b.noiBat) ? b.noiBat : [])
      .map((o) => ({ bieuTuong: chuoi(o?.bieuTuong, 20), nhan: chuoi(o?.nhan, 60), giaTri: chuoi(o?.giaTri, 60), ghiChu: chuoi(o?.ghiChu, 60) }))
      .filter((o) => o.nhan && o.giaTri)
      .slice(0, 4),
    description: chuoi(b.description, 5000),
    highlights: dsChuoi(b.highlights, 12),
    thongTin: dsThongTin(b.thongTin),
    specs,
    huongDan: dsChuoi(b.huongDan, 12),
    baoHanh: { thoiGian: chuoi(b.baoHanh?.thoiGian, 60), doiTra: chuoi(b.baoHanh?.doiTra, 120) },
    giaDuTinh: chuanHoaGia(b.giaDuTinh)
  };
};

const loiSanPham = (sp) =>
  ((!sp.name || !sp.brand || !sp.category || !sp.image) && 'Cần có tên, danh mục, thương hiệu và ít nhất 1 ảnh')
  || (!docDanhMuc().some((d) => d.ten === sp.category) && 'Danh mục không còn tồn tại, chọn lại danh mục');

const dangKySanPham = (app, { canQuyen }) => {
  // ---- Danh muc ----
  app.get('/api/categories', (req, res) => {
    res.json(['Tất cả', ...docDanhMuc().map((d) => d.ten)]);
  });

  app.get('/api/danh-muc', (req, res) => res.json(docDanhMuc()));

  app.post('/api/danh-muc', canQuyen, async (req, res) => {
    const ds = docDanhMuc();
    const v = kiemDanhMuc(req.body, ds);
    if (v.loi) return res.status(400).json({ error: v.loi });
    const moi = { id: `dm-${Date.now()}`, ten: v.ten, icon: v.icon, loai: v.loai, anh: '' };
    ds.push(moi);
    if (!(await kho.ghi(KHO_DANH_MUC, ds))) return res.status(500).json(LOI_LUU);
    res.status(201).json(moi);
  });

  app.put('/api/danh-muc/:id', canQuyen, async (req, res) => {
    const ds = docDanhMuc();
    const i = ds.findIndex((d) => d.id === req.params.id);
    if (i === -1) return res.status(404).json({ error: 'Không tìm thấy danh mục' });
    const v = kiemDanhMuc(req.body, ds, ds[i].id);
    if (v.loi) return res.status(400).json({ error: v.loi });

    const tenCu = ds[i].ten;
    ds[i] = { ...ds[i], ten: v.ten, icon: v.icon, loai: v.loai };
    if (!(await kho.ghi(KHO_DANH_MUC, ds))) return res.status(500).json(LOI_LUU);

    if (tenCu !== v.ten) {
      const sp = kho.doc(KHO_SAN_PHAM).map((p) => (p.category === tenCu ? { ...p, category: v.ten } : p));
      if (!(await kho.ghi(KHO_SAN_PHAM, sp))) return res.status(500).json(LOI_LUU);
    }
    res.json(ds[i]);
  });

  app.delete('/api/danh-muc/:id', canQuyen, async (req, res) => {
    const ds = docDanhMuc();
    const d = ds.find((x) => x.id === req.params.id);
    if (!d) return res.status(404).json({ error: 'Không tìm thấy danh mục' });
    const dem = kho.doc(KHO_SAN_PHAM).filter((p) => p.category === d.ten).length;
    if (dem > 0) {
      return res.status(409).json({ error: `Còn ${dem} sản phẩm thuộc "${d.ten}". Chuyển hoặc xóa các sản phẩm đó trước.` });
    }
    if (!(await kho.ghi(KHO_DANH_MUC, ds.filter((x) => x.id !== d.id)))) return res.status(500).json(LOI_LUU);
    res.json({ success: true });
  });

  // ---- Thuong hieu & San pham ----
  app.get('/api/brands', (req, res) => {
    const products = kho.doc(KHO_SAN_PHAM);
    res.json(['Tất cả', ...new Set(products.map((p) => p.brand))]);
  });

  app.get('/api/products', (req, res) => {
    let products = kho.doc(KHO_SAN_PHAM);
    const { search, category, brand, minPrice, maxPrice, sort, featured, sensor } = req.query;

    if (search) {
      const q = search.toLowerCase().trim();
      products = products.filter(
        (p) =>
          p.name.toLowerCase().includes(q)
          || p.brand.toLowerCase().includes(q)
          || p.category.toLowerCase().includes(q)
          || (p.description && p.description.toLowerCase().includes(q))
      );
    }
    if (category && category !== 'Tất cả') {
      const cat = String(category).trim().toLowerCase();
      products = products.filter((p) => String(p.category || '').trim().toLowerCase() === cat);
    }
    if (brand && brand !== 'Tất cả') {
      products = products.filter((p) => p.brand.toLowerCase() === brand.toLowerCase());
    }
    if (sensor && sensor !== 'Tất cả') {
      products = products.filter(
        (p) => p.specs?.sensor && p.specs.sensor.toLowerCase().includes(sensor.toLowerCase())
      );
    }
    if (minPrice) products = products.filter((p) => p.price >= Number(minPrice));
    if (maxPrice) products = products.filter((p) => p.price <= Number(maxPrice));
    if (featured === 'true') products = products.filter((p) => p.featured);

    if (sort === 'price-asc') products.sort((a, b) => a.price - b.price);
    else if (sort === 'price-desc') products.sort((a, b) => b.price - a.price);
    else if (sort === 'rating-desc') products.sort((a, b) => b.rating - a.rating);
    else if (sort === 'name-asc') products.sort((a, b) => a.name.localeCompare(b.name));

    res.json(products);
  });

  app.get('/api/products/:id', (req, res) => {
    const product = kho.doc(KHO_SAN_PHAM).find((p) => p.id === req.params.id);
    if (!product) return res.status(404).json({ error: 'Không tìm thấy sản phẩm' });
    res.json(product);
  });

  app.post('/api/products', canQuyen, async (req, res) => {
    const sp = chuanHoaSanPham(req.body);
    const loi = loiSanPham(sp);
    if (loi) return res.status(400).json({ error: loi });

    const products = kho.doc(KHO_SAN_PHAM);
    const moi = { id: `sp-${Date.now()}`, ...sp };
    products.unshift(moi);
    if (!(await kho.ghi(KHO_SAN_PHAM, products))) return res.status(500).json(LOI_LUU);
    res.status(201).json(moi);
  });

  app.put('/api/products/:id', canQuyen, async (req, res) => {
    const products = kho.doc(KHO_SAN_PHAM);
    const index = products.findIndex((p) => p.id === req.params.id);
    if (index === -1) return res.status(404).json({ error: 'Không tìm thấy sản phẩm' });

    const sp = chuanHoaSanPham(req.body);
    const loi = loiSanPham(sp);
    if (loi) return res.status(400).json({ error: loi });

    products[index] = { ...products[index], ...sp, id: products[index].id };
    if (!(await kho.ghi(KHO_SAN_PHAM, products))) return res.status(500).json(LOI_LUU);
    res.json(products[index]);
  });

  app.delete('/api/products/:id', canQuyen, async (req, res) => {
    let products = kho.doc(KHO_SAN_PHAM);
    if (!products.some((p) => p.id === req.params.id)) {
      return res.status(404).json({ error: 'Không tìm thấy sản phẩm' });
    }
    products = products.filter((p) => p.id !== req.params.id);
    if (!(await kho.ghi(KHO_SAN_PHAM, products))) return res.status(500).json(LOI_LUU);
    res.json({ success: true, message: 'Đã xóa sản phẩm' });
  });

  // Thong ke nhanh cho trang quan tri (yeu cau dang nhap)
  app.get('/api/stats', canQuyen, (req, res) => {
    const products = kho.doc(KHO_SAN_PHAM);
    const totalProducts = products.length;
    const totalStock = products.reduce((acc, p) => acc + (p.inStock || 0), 0);
    const lowStockProducts = products.filter((p) => p.inStock <= 5);
    res.json({ totalProducts, totalStock, lowStockCount: lowStockProducts.length });
  });
};

module.exports = { dangKySanPham };
