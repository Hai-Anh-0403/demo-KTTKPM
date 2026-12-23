const API_ORIGIN = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');
const API_BASE = `${API_ORIGIN}/api`;

// Token quan tri giu trong sessionStorage: dong tab la mat, khong dinh len may khach
const KEY_TOKEN = 'cameratd_admin_token';
export const adminToken = {
  get: () => { try { return sessionStorage.getItem(KEY_TOKEN); } catch { return null; } },
  set: (t) => { try { sessionStorage.setItem(KEY_TOKEN, t); } catch { /* trinh duyet chan */ } },
  clear: () => { try { sessionStorage.removeItem(KEY_TOKEN); } catch { /* trinh duyet chan */ } }
};

// Goi API kem token, tu bao loi neu phien het han
export const apiAdmin = async (duongDan, tuyChon = {}) => {
  const res = await fetch(`${API_BASE}${duongDan}`, {
    ...tuyChon,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken.get() || ''}`,
      ...(tuyChon.headers || {})
    }
  });
  if (res.status === 401) {
    adminToken.clear();
    throw new Error('Phiên đăng nhập đã hết, vui lòng đăng nhập lại');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Thao tác thất bại');
  return data;
};

// Anh/video giai tri: file tren Cloudinary thi chen bien doi vao sau "/upload/" la Cloudinary
// tu cat, nen, doi dinh dang. File luu tren may (chua co Cloudinary) thi dung nguyen goc.
const laCloudinary = (m) => m.url.includes('/upload/');
const bienDoi = (m, thamSo, duoiMoi) => {
  const url = m.url.replace('/upload/', `/upload/${thamSo}/`);
  return duoiMoi ? url.replace(/\.\w+$/, duoiMoi) : url;
};

// Video luu tren kho Neon co anh bia (poster) do trinh duyet chup luc dang; khong co thi tra null, tu lay khung hinh dau cua video
export const anhNho = (m, rong = 440, tiLe = 0.75) => {
  if (!laCloudinary(m)) return m.loai === 'video' ? (m.poster || null) : m.url;
  const cat = `c_fill,w_${rong},h_${Math.round(rong * tiLe)},q_auto`;
  return m.loai === 'video' ? bienDoi(m, `so_0,${cat}`, '.jpg') : bienDoi(m, `${cat},f_auto`);
};

// Ban xem truoc tren the story: cat doc 9:16, 6 giay dau, bo tieng -> nhe, tu chay duoc
export const videoNgan = (m) =>
  laCloudinary(m) ? bienDoi(m, 'c_fill,w_360,h_640,du_6,ac_none,q_auto', '.mp4') : m.url;

// Video quay iPhone hay la .mov (HEVC), Chrome tren Windows khong phat duoc -> Cloudinary doi sang mp4
export const xemDay = (m) => {
  if (!laCloudinary(m)) return m.url;
  return m.loai === 'video' ? bienDoi(m, 'q_auto', '.mp4') : bienDoi(m, 'c_limit,w_1600,q_auto,f_auto');
};

// "2026-09-15" -> "15/09/2026", ngan = true -> "15/09"
export const ngayVN = (ngay, ngan = false) => {
  const [nam, thang, ngayThang] = String(ngay).split('-');
  return ngan ? `${ngayThang}/${thang}` : `${ngayThang}/${thang}/${nam}`;
};

export const formatPrice = (amount) => {
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND'
  }).format(amount);
};

// Gui file bang XHR (fetch khong bao duoc da tai len bao nhieu %)
const guiFile = (cach, url, than, dauMuc, onTienDo = () => {}) => new Promise((xong, hong) => {
  const xhr = new XMLHttpRequest();
  xhr.open(cach, url);
  Object.entries(dauMuc || {}).forEach(([k, v]) => xhr.setRequestHeader(k, v));
  xhr.upload.onprogress = (e) => e.lengthComputable && onTienDo(Math.round((e.loaded / e.total) * 100));
  xhr.onload = () => {
    let data = {};
    try { data = JSON.parse(xhr.responseText); } catch { /* khong phai JSON, vd kho Neon tra rong */ }
    if (xhr.status < 300) xong(data);
    else hong(new Error(data.error?.message || data.error || `Tải lên thất bại (${xhr.status})`));
  };
  xhr.onerror = () => hong(new Error('Mất kết nối khi đang tải lên'));
  xhr.send(than);
});

// Loại file: ưu tiên file.type, có máy (Windows/Android) để trống với .mov/.mp4 thì suy từ đuôi file
const KIEU_THEO_DUOI = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif',
  mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm'
};
export const kieuFile = (file) =>
  file.type || KIEU_THEO_DUOI[String(file.name).split('.').pop().toLowerCase()] || '';

// Xin giay phep tai thang len kho file Neon. Chua bat kho thi tra { cach: 'server' }
const xinPhep = (file, thuMuc, ten) => apiAdmin('/tai-len/chu-ky', {
  method: 'POST',
  body: JSON.stringify({ ten: ten || file.name, kieu: kieuFile(file), thuMuc })
});

// Chụp khung hình đầu của video làm ảnh bìa (nhẹ hơn nhiều so với để trang tải cả video chỉ để lấy hình).
// Trình duyệt không đọc được video (vd HEVC) hoặc quá 8 giây thì trả null, video vẫn đăng bình thường.
export const layAnhBia = (file) => new Promise((xong) => {
  const url = URL.createObjectURL(file);
  const v = document.createElement('video');
  let da = false;
  const ket = (kq) => { if (da) return; da = true; clearTimeout(han); URL.revokeObjectURL(url); xong(kq); };
  const han = setTimeout(() => ket(null), 8000);
  v.muted = true;
  v.playsInline = true;
  v.preload = 'auto';
  v.onerror = () => ket(null);
  v.onloadeddata = () => { v.currentTime = Math.min(0.5, (v.duration || 1) / 2); };
  v.onseeked = () => {
    if (!v.videoWidth) return ket(null);
    try {
      const rong = 360;
      const c = document.createElement('canvas');
      c.width = rong;
      c.height = Math.round((rong * v.videoHeight) / v.videoWidth);
      c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
      c.toBlob((b) => ket(b ? new File([b], 'bia.jpg', { type: 'image/jpeg' }) : null), 'image/jpeg', 0.8);
    } catch { ket(null); }
  };
  v.src = url;
});

// Nhiều nơi cùng hỏi 1 địa chỉ trong lúc đang chờ thì chỉ gửi 1 yêu cầu (chỉ gộp lúc đang bay,
// không lưu cache nên sửa trong quản trị xong tải lại là thấy ngay)
const dangGoi = new Map();
const layChung = (url, loi) => {
  if (!dangGoi.has(url)) {
    dangGoi.set(url, fetch(url)
      .then((res) => { if (!res.ok) throw new Error(loi); return res.json(); })
      .finally(() => dangGoi.delete(url)));
  }
  return dangGoi.get(url);
};

export const api = {
  // Products
  async getProducts(params = {}) {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        query.append(key, value);
      }
    });
    return layChung(`${API_BASE}/products?${query.toString()}`, 'Không thể tải danh sách sản phẩm');
  },

  // Quan tri
  async login(taiKhoan, password) {
    const res = await fetch(`${API_BASE}/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ taiKhoan, password })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Đăng nhập thất bại');
    adminToken.set(data.token);
    return data;
  },

  // Cai dat & bao mat tai khoan
  taiKhoan: () => apiAdmin('/admin/tai-khoan'),

  async doiTaiKhoan(duLieu) {
    const kq = await apiAdmin('/admin/tai-khoan', { method: 'PUT', body: JSON.stringify(duLieu) });
    if (kq.token) adminToken.set(kq.token);   // doi mat khau -> nhan phien moi, khoi bi day ra
    return kq;
  },

  async dangXuatMoiNoi() {
    const kq = await apiAdmin('/admin/dang-xuat-moi-noi', { method: 'POST' });
    if (kq.token) adminToken.set(kq.token);
    return kq;
  },

  async checkLogin() {
    if (!adminToken.get()) return false;
    try { await apiAdmin('/admin/check'); return true; } catch { return false; }
  },

  async logout() {
    try { await apiAdmin('/admin/logout', { method: 'POST' }); } catch { /* het han roi */ }
    adminToken.clear();
  },

  // Cai dat trang (thanh chay + anh banner)
  async getSettings() {
    return layChung(`${API_BASE}/settings`, 'Không tải được cài đặt');
  },

  saveSettings: (data) => apiAdmin('/settings', { method: 'PUT', body: JSON.stringify(data) }),

  // Anh san pham / banner. Co kho file Neon thi trinh duyet tai thang len kho,
  // khong thi gui base64 qua server nhu cu (server cat vao kho du lieu).
  async taiAnhLen(file, ten, onTienDo) {
    const phep = await xinPhep(file, 'san-pham', ten);
    if (phep.cach === 's3') {
      await guiFile('PUT', phep.uploadUrl, file, phep.dauMuc, onTienDo);
      return { url: phep.url };
    }
    const dataUrl = await new Promise((xong, hong) => {
      const doc = new FileReader();
      doc.onload = () => xong(doc.result);
      doc.onerror = () => hong(new Error('Không đọc được ảnh'));
      doc.readAsDataURL(file);
    });
    return apiAdmin('/upload', { method: 'POST', body: JSON.stringify({ data: dataUrl, name: ten }) });
  },

  // Nhat ky thi cong
  createProject: (data) => apiAdmin('/projects', { method: 'POST', body: JSON.stringify(data) }),
  updateProject: (id, data) => apiAdmin(`/projects/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteProject: (id) => apiAdmin(`/projects/${id}`, { method: 'DELETE' }),

  // Chấm công
  getChamCong: () => apiAdmin('/cham-cong'),
  themNhanVien: (d) => apiAdmin('/cham-cong/nhan-vien', { method: 'POST', body: JSON.stringify(d) }),
  suaNhanVien: (id, d) => apiAdmin(`/cham-cong/nhan-vien/${id}`, { method: 'PUT', body: JSON.stringify(d) }),
  xoaNhanVien: (id) => apiAdmin(`/cham-cong/nhan-vien/${id}`, { method: 'DELETE' }),
  // Khách hàng + thiết bị đã lắp đặt
  getKhachHang: () => apiAdmin('/khach-hang'),
  themKhachHang: (d) => apiAdmin('/khach-hang', { method: 'POST', body: JSON.stringify(d) }),
  suaKhachHang: (id, d) => apiAdmin(`/khach-hang/${id}`, { method: 'PUT', body: JSON.stringify(d) }),
  xoaKhachHang: (id) => apiAdmin(`/khach-hang/${id}`, { method: 'DELETE' }),
  themThietBi: (id, d) => apiAdmin(`/khach-hang/${id}/thiet-bi`, { method: 'POST', body: JSON.stringify(d) }),
  suaThietBi: (id, tid, d) => apiAdmin(`/khach-hang/${id}/thiet-bi/${tid}`, { method: 'PUT', body: JSON.stringify(d) }),
  xoaThietBi: (id, tid) => apiAdmin(`/khach-hang/${id}/thiet-bi/${tid}`, { method: 'DELETE' }),

  async taiAnhThietBi(id, tid, blob, ten) {
    const res = await fetch(`${API_BASE}/khach-hang/${id}/thiet-bi/${tid}/anh?ten=${encodeURIComponent(ten)}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken.get() || ''}`, 'Content-Type': 'application/octet-stream' },
      body: blob
    });
    if (res.status === 401) { adminToken.clear(); throw new Error('Phiên đăng nhập đã hết, vui lòng đăng nhập lại'); }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Không tải được ảnh lên');
    return data;
  },
  xoaAnhThietBi: (id, tid, aid) => apiAdmin(`/khach-hang/${id}/thiet-bi/${tid}/anh/${aid}`, { method: 'DELETE' }),
  async layAnhKhach(aid) {
    const res = await fetch(`${API_BASE}/khach-hang/anh/${aid}`, { headers: { Authorization: `Bearer ${adminToken.get() || ''}` } });
    if (!res.ok) throw new Error('Không tải được ảnh');
    return res.blob();
  },

  // Sao lưu / khôi phục toàn bộ
  saoLuuThongTin: () => apiAdmin('/sao-luu/thong-tin'),
  dungLuong: () => apiAdmin('/he-thong/dung-luong'),
  async saoLuuToanBo() {
    const res = await fetch(`${API_BASE}/sao-luu/toan-bo`, { headers: { Authorization: `Bearer ${adminToken.get() || ''}` } });
    if (res.status === 401) { adminToken.clear(); throw new Error('Phiên đăng nhập đã hết, vui lòng đăng nhập lại'); }
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Không tạo được bản sao lưu');
    return { blob: await res.blob(), boQua: Number(res.headers.get('X-Anh-Bo-Qua')) || 0 };
  },
  async khoiPhucSaoLuu(file) {
    const res = await fetch(`${API_BASE}/sao-luu/khoi-phuc`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken.get() || ''}`, 'Content-Type': 'application/zip' },
      body: file
    });
    if (res.status === 401) { adminToken.clear(); throw new Error('Phiên đăng nhập đã hết, vui lòng đăng nhập lại'); }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Không khôi phục được');
    return data;
  },
  hoanTacKhoiPhuc: () => apiAdmin('/sao-luu/hoan-tac', { method: 'POST' }),
  async xuatChamCong(thang) {
    const res = await fetch(`${API_BASE}/cham-cong/xuat?thang=${thang}`, { headers: { Authorization: `Bearer ${adminToken.get() || ''}` } });
    if (res.status === 401) { adminToken.clear(); throw new Error('Phiên đăng nhập đã hết, vui lòng đăng nhập lại'); }
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Không xuất được file');
    return res.blob();
  },
  luuChamCong: (thayDoi) => apiAdmin('/cham-cong/luu', { method: 'PUT', body: JSON.stringify({ thayDoi }) }),

  // Ghi chu quan tri
  getGhiChu: () => apiAdmin('/ghi-chu'),
  themGhiChu: (data) => apiAdmin('/ghi-chu', { method: 'POST', body: JSON.stringify(data) }),
  suaGhiChu: (id, data) => apiAdmin(`/ghi-chu/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  xoaGhiChu: (id) => apiAdmin(`/ghi-chu/${id}`, { method: 'DELETE' }),

  // Tệp đính kèm ghi chú (Word, Excel...): lưu trên server, tải về phải đăng nhập
  async taiTepGhiChu(id, file) {
    const res = await fetch(`${API_BASE}/ghi-chu/${id}/dinh-kem?ten=${encodeURIComponent(file.name)}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken.get() || ''}`, 'Content-Type': file.type || 'application/octet-stream' },
      body: file
    });
    if (res.status === 401) { adminToken.clear(); throw new Error('Phiên đăng nhập đã hết, vui lòng đăng nhập lại'); }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Không tải được tệp lên');
    return data;
  },
  async layTepGhiChu(fid, xem = false) {
    const res = await fetch(`${API_BASE}/ghi-chu/dinh-kem/${fid}${xem ? '?xem=1' : ''}`, { headers: { Authorization: `Bearer ${adminToken.get() || ''}` } });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Không tải được tệp về');
    return res.blob();
  },
  // Gửi nốt bản đang chờ khi người dùng đóng tab / tải lại trang (keepalive để trình duyệt vẫn gửi xong)
  luuGhiChuKhiDong: (id, data) => fetch(`${API_BASE}/ghi-chu/${id}`, {
    method: 'PUT', keepalive: true,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken.get() || ''}` },
    body: JSON.stringify(data)
  }).catch(() => {}),
  async saoLuuGhiChu() {
    const res = await fetch(`${API_BASE}/ghi-chu-sao-luu`, { headers: { Authorization: `Bearer ${adminToken.get() || ''}` } });
    if (res.status === 401) { adminToken.clear(); throw new Error('Phiên đăng nhập đã hết, vui lòng đăng nhập lại'); }
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Không tạo được bản sao lưu');
    return res.blob();
  },
  xoaTepGhiChu: (id, fid) => apiAdmin(`/ghi-chu/${id}/dinh-kem/${fid}`, { method: 'DELETE' }),
  getThuMucGhiChu: () => apiAdmin('/ghi-chu-thu-muc'),
  themThuMucGhiChu: (ten) => apiAdmin('/ghi-chu-thu-muc', { method: 'POST', body: JSON.stringify({ ten }) }),
  suaThuMucGhiChu: (id, ten) => apiAdmin(`/ghi-chu-thu-muc/${id}`, { method: 'PUT', body: JSON.stringify({ ten }) }),
  xoaThuMucGhiChu: (id) => apiAdmin(`/ghi-chu-thu-muc/${id}`, { method: 'DELETE' }),

  // Danh muc san pham
  async getDanhMuc() {
    return layChung(`${API_BASE}/danh-muc`, 'Không thể tải danh mục');
  },
  themDanhMuc: (data) => apiAdmin('/danh-muc', { method: 'POST', body: JSON.stringify(data) }),
  suaDanhMuc: (id, data) => apiAdmin(`/danh-muc/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  xoaDanhMuc: (id) => apiAdmin(`/danh-muc/${id}`, { method: 'DELETE' }),

  async getProjects() {
    return layChung(`${API_BASE}/projects`, 'Không thể tải nhật ký thi công');
  },

  // Giai tri (hau truong thi cong)
  async getGiaiTri() {
    const res = await fetch(`${API_BASE}/giai-tri`);
    if (!res.ok) throw new Error('Không tải được ảnh/video');
    return res.json();
  },

  getGiaiTriQuanTri: () => apiAdmin('/giai-tri'),   // kem token -> server bo qua cache
  cheDoGiaiTri: () => apiAdmin('/giai-tri/che-do'),
  suaGiaiTri: (bai) => apiAdmin('/giai-tri', { method: 'PUT', body: JSON.stringify(bai) }),
  xoaGiaiTri: (id, loai) => apiAdmin('/giai-tri', { method: 'DELETE', body: JSON.stringify({ id, loai }) }),

  // bai = { chuThich, ngay }. Server tra ve cach tai len:
  //  - co chu ky -> tai thang len Cloudinary (file nang khong di qua server minh)
  //  - khong co  -> gui nguyen file len server minh (che do luu tren may)
  // Dung XHR thay vi fetch vi fetch khong bao duoc da tai len bao nhieu %.
  async taiLenGiaiTri(file, bai, onTienDo) {
    // 1) Co kho file Neon: tai thang len kho roi bao lai server de ghi thanh bai.
    //    Video nang khong di qua server minh nen khong bi nghen.
    const phep = await xinPhep(file, 'giai-tri');
    if (phep.cach === 's3') {
      await guiFile('PUT', phep.uploadUrl, file, phep.dauMuc, onTienDo);
      // Video: chụp + tải ảnh bìa lên cùng chỗ. Lỗi ở bước này không được làm hỏng bài đăng.
      let poster = '';
      if (kieuFile(file).startsWith('video/')) {
        try {
          const bia = await layAnhBia(file);
          if (bia) {
            const p = await xinPhep(bia, 'giai-tri', 'bia');
            if (p.cach === 's3') {
              await guiFile('PUT', p.uploadUrl, bia, p.dauMuc);
              poster = p.url;
            }
          }
        } catch { /* không có ảnh bìa vẫn đăng được */ }
      }
      return apiAdmin('/giai-tri/xong', { method: 'POST', body: JSON.stringify({ url: phep.url, poster, ...bai }) });
    }

    // 2) Chua co kho file: Cloudinary (neu co) hoac gui thang qua server minh
    const { uploadUrl, ...thamSo } = await apiAdmin('/giai-tri/chu-ky', {
      method: 'POST',
      body: JSON.stringify(bai)
    });

    if (thamSo.signature) {
      const form = new FormData();
      Object.entries(thamSo).forEach(([k, v]) => form.append(k, v));
      form.append('file', file);
      return guiFile('POST', uploadUrl, form, null, onTienDo);
    }
    return guiFile('POST', uploadUrl, file, {
      Authorization: `Bearer ${adminToken.get() || ''}`,
      'Content-Type': kieuFile(file) || 'application/octet-stream',
      'X-Ten-File': encodeURIComponent(file.name),
      'X-Bai': encodeURIComponent(JSON.stringify(bai))
    }, onTienDo);
  },

  async getProduct(id) {
    const res = await fetch(`${API_BASE}/products/${id}`);
    if (!res.ok) throw new Error('Không thể tải chi tiết sản phẩm');
    return res.json();
  },

  // San pham (quan tri) - kem token dang nhap
  createProduct: (data) => apiAdmin('/products', { method: 'POST', body: JSON.stringify(data) }),
  updateProduct: (id, data) => apiAdmin(`/products/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteProduct: (id) => apiAdmin(`/products/${id}`, { method: 'DELETE' }),

  // Categories & Brands
  async getCategories() {
    const res = await fetch(`${API_BASE}/categories`);
    return res.json();
  },

  async getBrands() {
    const res = await fetch(`${API_BASE}/brands`);
    return res.json();
  },

  // Stats (yêu cầu quyền quản trị)
  getStats: () => apiAdmin('/stats')
};
