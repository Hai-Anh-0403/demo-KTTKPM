// Cac hang so, khoa kho du lieu va ham tien ich dung chung cho toan bo Monolith Server.
const path = require('path');
const kho = require('./kho');

const THU_MUC_DU_LIEU = process.env.KHO_DATA_DIR || path.join(__dirname, 'data');

// Ten cac muc trong kho du lieu (backend/kho.js)
const KHO_SAN_PHAM = 'products';
const KHO_CONG_TRINH = 'projects';
const KHO_CAI_DAT = 'settings';
const KHO_GIAI_TRI = 'giai-tri';
const KHO_DANH_MUC = 'danh-muc';
const KHO_GHI_CHU = 'ghi-chu';
const KHO_GHI_CHU_TM = 'ghi-chu-thu-muc';
const KHO_CHAM_CONG = 'cham-cong';
const KHO_KHACH_HANG = 'khach-hang';
const KHO_QUAN_TRI = 'quan-tri';
const KHO_SAO_LUU_NK = 'sao-luu-nhat-ky';
const KHO_SAO_LUU_TRUOC = 'sao-luu-truoc-khoi-phuc';

const THU_MUC_GIAI_TRI = 'giai-tri';
const TIEN_TO_TEP = 'gc-tep-';
const TIEN_TO_ANH_KH = 'kh-anh-';

const LIEN_HE_MAC_DINH = { dienThoai: '0987654321', zalo: '0368338988' };
const CAI_DAT_MAC_DINH = { ticker: [], banner: null, lienHe: LIEN_HE_MAC_DINH };

const DANH_MUC_MAC_DINH = [
  { id: 'dm-mang', ten: 'Thiết bị mạng', icon: 'cctv', loai: ['Camera', 'Đầu ghi', 'Ổ cứng', 'Router - Wifi', 'Phụ kiện'], anh: '/images/cat_style_new/prod_3.png' },
  { id: 'dm-dien', ten: 'Thiết bị điện', icon: 'zap', loai: ['Aptomat', 'Ổ cắm - Công tắc', 'Quạt', 'Đèn', 'Dây điện'], anh: '/images/cat_style_new/prod_1.png' },
  { id: 'dm-nuoc', ten: 'Thiết bị nước', icon: 'droplets', loai: ['Máy bơm', 'Vòi sen', 'Bình nóng lạnh', 'Phụ kiện'], anh: '/images/cat_style_new/prod_2.png' }
];

const DU_LIEU_SAO_LUU = {
  [KHO_SAN_PHAM]: [],
  [KHO_CONG_TRINH]: [],
  [KHO_CAI_DAT]: CAI_DAT_MAC_DINH,
  [KHO_DANH_MUC]: DANH_MUC_MAC_DINH,
  [KHO_GIAI_TRI]: [],
  [KHO_GHI_CHU]: [],
  [KHO_GHI_CHU_TM]: [],
  [KHO_CHAM_CONG]: { nhanVien: [], cong: {}, chuThich: {} },
  [KHO_KHACH_HANG]: []
};

const KHO_MAC_DINH = {
  ...DU_LIEU_SAO_LUU,
  [KHO_QUAN_TRI]: {}
};

// Kho hong (mat mang, DB day...) thi bao that cho admin, khong bao "da luu" gia
const LOI_LUU = { error: 'Không lưu được dữ liệu, kiểm tra mạng rồi thử lại' };

// Tien ich lam sach & doc nhanh cac kho dung chung giua nhieu module
const chuoi = (v, max) => String(v ?? '').trim().slice(0, max);
const soDienThoai = (v) => String(v ?? '').replace(/[^\d+]/g, '').slice(0, 15);
const laAnhKhach = (id) => String(id).startsWith(TIEN_TO_ANH_KH);

const docDanhMuc = () => kho.doc(KHO_DANH_MUC, DANH_MUC_MAC_DINH);
const docKhach = () => kho.doc(KHO_KHACH_HANG, []);
const docGhiChu = () => kho.doc(KHO_GHI_CHU, []);
const docThuMuc = () => kho.doc(KHO_GHI_CHU_TM, []);
const docChamCong = () => ({
  nhanVien: [],
  cong: {},
  chuThich: {},
  ...kho.doc(KHO_CHAM_CONG, { nhanVien: [], cong: {}, chuThich: {} })
});

module.exports = {
  THU_MUC_DU_LIEU,
  KHO_SAN_PHAM,
  KHO_CONG_TRINH,
  KHO_CAI_DAT,
  KHO_GIAI_TRI,
  KHO_DANH_MUC,
  KHO_GHI_CHU,
  KHO_GHI_CHU_TM,
  KHO_CHAM_CONG,
  KHO_KHACH_HANG,
  KHO_QUAN_TRI,
  KHO_SAO_LUU_NK,
  KHO_SAO_LUU_TRUOC,
  THU_MUC_GIAI_TRI,
  TIEN_TO_TEP,
  TIEN_TO_ANH_KH,
  LIEN_HE_MAC_DINH,
  CAI_DAT_MAC_DINH,
  DANH_MUC_MAC_DINH,
  DU_LIEU_SAO_LUU,
  KHO_MAC_DINH,
  LOI_LUU,
  chuoi,
  soDienThoai,
  laAnhKhach,
  docDanhMuc,
  docKhach,
  docGhiChu,
  docThuMuc,
  docChamCong
};
