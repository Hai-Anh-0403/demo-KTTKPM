import React, { useState, useEffect, useMemo, useRef, lazy, Suspense } from 'react';
import Navbar from './components/Navbar';
import HeroBanner from './components/HeroBanner';
import CategoryFilter from './components/CategoryFilter';
import ProductCard from './components/ProductCard';
import BottomBanner from './components/BottomBanner';
import MobileBottomNav from './components/MobileBottomNav';
import Footer from './components/Footer';
import PromoTicker from './components/PromoTicker';
import DichVu from './components/DichVu';
import NutLienHe from './components/NutLienHe';
import { api } from './utils/api';
import { useDanhMuc, iconDanhMuc } from './utils/danhMuc';
import { gomAnhTheoDanhMuc } from './utils/anhChay';

// Tach khoi bundle dau: cac man va muc duoi trang chi tai khi can,
// giup giam dung luong JS ban dau va cai thien chi so Lighthouse.
const ProductDetailPage = lazy(() => import('./components/ProductDetailPage'));
const ComparisonModal = lazy(() => import('./components/ComparisonModal'));
const ProductsPage = lazy(() => import('./components/ProductsPage'));
const ProjectDiary = lazy(() => import('./components/ProjectDiary'));
const GiaiTri = lazy(() => import('./components/GiaiTri'));
import { Flame, ArrowRight, Check, Info, SlidersHorizontal, X } from 'lucide-react';

export default function App() {
  // Moi danh muc la 1 nhom o trang chu (danh sach do trang Quan tri > Danh muc quyet dinh)
  const danhMuc = useDanhMuc();
  const [products, setProducts] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState('Tất cả');
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(true);

  // Active view product state (When user clicks a product, switch to detailed page)
  const [viewingProduct, setViewingProduct] = useState(null);

  // Trang danh sach san pham: null = dang o trang chu, chuoi = danh muc dang mo
  // Ho tro truy cap truc tiep /san-pham (hoac ?danh-muc=...)
  const docDanhMucTuUrl = () => {
    if (window.location.pathname === '/san-pham') {
      return new URLSearchParams(window.location.search).get('danh-muc') || 'Tất cả';
    }
    return null;
  };
  const [productsPageCat, setProductsPageCat] = useState(() => docDanhMucTuUrl());

  // ---- Điều hướng bằng lịch sử trình duyệt ----
  // Mỗi lần sang trang mới là 1 mục lịch sử: bấm "Quay lại" (hoặc vuốt/nút back của điện thoại)
  // về đúng trang vừa xem, giữ nguyên vị trí cuộn. n = số bước đã đi trong web này.
  const apDung = (st) => {
    setViewingProduct(st.v === 'detail' ? st.product : null);
    setProductsPageCat(st.v === 'products' ? st.cat : null);
  };
  const dieuHuong = (st) => {
    const hienTai = window.history.state || {};
    if (hienTai.v === st.v && hienTai.cat === st.cat && st.v !== 'detail') {
      apDung(st);   // đang ở đúng trang này rồi, không thêm mục lịch sử
      return;
    }
    const urlMoi = st.v === 'detail'
      ? `/#product=${st.product.id}`
      : st.v === 'products'
        ? (st.cat && st.cat !== 'Tất cả' ? `/san-pham?danh-muc=${encodeURIComponent(st.cat)}` : '/san-pham')
        : '/';
    window.history.replaceState({ ...hienTai, y: window.scrollY }, '');   // nhớ vị trí cuộn trang đang rời
    window.history.pushState(
      { ...st, n: (hienTai.n || 0) + 1 },
      '',
      urlMoi
    );
    apDung(st);
    window.scrollTo({ top: 0 });
  };
  // Quay lại trang trước; mở thẳng bằng link (chưa đi bước nào) thì về trang chủ
  const quayLai = () => {
    if ((window.history.state?.n || 0) > 0) {
      window.history.back();
    } else {
      window.history.replaceState({ v: 'home', n: 0 }, '', '/');
      apDung({ v: 'home' });
    }
  };
  const veTrangChu = () => dieuHuong({ v: 'home' });

  useEffect(() => {
    window.history.scrollRestoration = 'manual';
    if (!window.history.state) {
      const catUrl = docDanhMucTuUrl();
      window.history.replaceState(
        catUrl !== null ? { v: 'products', cat: catUrl, n: 0 } : { v: 'home', n: 0 },
        ''
      );
    }
    const khiLui = (e) => {
      const st = e.state || { v: 'home', n: 0 };
      apDung(st);
      setTimeout(() => window.scrollTo(0, st.y || 0), 60);   // chờ trang vẽ xong rồi cuộn về chỗ cũ
    };
    window.addEventListener('popstate', khiLui);
    return () => window.removeEventListener('popstate', khiLui);
  }, []);

  const openProductsPage = (cat = 'Tất cả') => dieuHuong({ v: 'products', cat });

  // Comparison state (up to 3 items)
  const [compareList, setCompareList] = useState([]);

  // Modals state
  const [isCompareOpen, setIsCompareOpen] = useState(false);

  const toggleCompare = (product) => {
    setCompareList((prev) => {
      const exists = prev.some((p) => p.id === product.id);
      if (exists) {
        showToast(`Đã bỏ "${product.name}" khỏi so sánh`);
        return prev.filter((p) => p.id !== product.id);
      }
      if (prev.length >= 3) {
        showToast('Chỉ so sánh tối đa 3 sản phẩm cùng lúc', 'error');
        return prev;
      }
      showToast(`Đã thêm "${product.name}" vào so sánh (${prev.length + 1}/3)`);
      return [...prev, product];
    });
  };

  // Bam "Tài khoản" -> sang trang quan tri rieng (chua dang nhap thi hien trang dang nhap)
  const moQuanTri = () => window.location.assign('/admin');

  // Đếm số sản phẩm + gom ảnh đại diện mỗi danh mục (cho số đỏ và ảnh tự đảo trên ô danh mục)
  const [demDanhMuc, setDemDanhMuc] = useState({});
  const [anhTheoDanhMuc, setAnhTheoDanhMuc] = useState({});
  const [tatCa, setTatCa] = useState([]);   // toàn bộ sản phẩm, 1 lần tải cho số đếm, ảnh danh mục và các nhóm trang chủ
  useEffect(() => {
    api.getProducts()
      .then((ds) => {
        setTatCa(ds);
        const d = { 'Tất cả': ds.length };
        ds.forEach((p) => { d[p.category] = (d[p.category] || 0) + 1; });
        setDemDanhMuc(d);
        setAnhTheoDanhMuc(gomAnhTheoDanhMuc(ds));
      })
      .catch(() => {});
  }, []);


  // Toast Notification
  const [toast, setToast] = useState(null);
  const productsRef = useRef(null);

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => {
      setToast(null);
    }, 3000);
  };

  // Fetch products
  const fetchProductsList = async () => {
    setLoading(true);
    try {
      const params = {};
      if (searchTerm.trim()) params.search = searchTerm.trim();
      if (selectedCategory !== 'Tất cả') params.category = selectedCategory;

      const data = await api.getProducts(params);
      setProducts(data);
    } catch (err) {
      console.error(err);
      showToast('Không thể tải danh sách sản phẩm', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // Chỉ chờ 200ms khi đang gõ tìm kiếm; vào trang hay đổi danh mục thì tải ngay
    const timer = setTimeout(fetchProductsList, searchTerm.trim() ? 200 : 0);
    return () => clearTimeout(timer);
  }, [searchTerm, selectedCategory]);

  // 4 sản phẩm đầu mỗi danh mục: lọc ngay từ danh sách đã tải, không gọi thêm API cho từng nhóm
  const homeGroups = useMemo(() => {
    if (selectedCategory !== 'Tất cả' || searchTerm.trim()) return [];
    return danhMuc
      .map((m) => ({ name: m.ten, icon: iconDanhMuc(m.icon), items: tatCa.filter((p) => p.category === m.ten).slice(0, 4) }))
      .filter((g) => g.items.length > 0);
  }, [danhMuc, tatCa, selectedCategory, searchTerm]);

  // Sync with URL hash for direct product view
  useEffect(() => {
    if (products.length > 0) {
      const hash = window.location.hash;
      if (hash && hash.includes('product=')) {
        const prodId = hash.split('product=')[1];
        const found = products.find((p) => p.id === prodId);
        if (found) {
          setViewingProduct(found);
        }
      }
    }
  }, [products]);

  const handleSelectProduct = (product) => {
    if (product) dieuHuong({ v: 'detail', product }); else quayLai();
  };

  // Chua nhap san pham nao (khong phai do loc hay tim kiem): an bot cac muc trong
  const chuaCoHang = !loading && products.length === 0
    && !searchTerm.trim() && selectedCategory === 'Tất cả';

  const scrollToProducts = () => {
    if (productsRef.current) {
      productsRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', backgroundColor: '#f0f7fd' }}>
      {/* Toast Notification */}
      {toast && (
        <div style={{
          position: 'fixed',
          bottom: '80px',
          right: '16px',
          zIndex: 9999,
          background: toast.type === 'error' ? '#ef4444' : '#0066cc',
          color: '#fff',
          padding: '10px 16px',
          borderRadius: '8px',
          boxShadow: '0 8px 20px rgba(0,0,0,0.2)',
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          fontSize: '0.85rem',
          fontWeight: 600,
          animation: 'slideUp 0.2s ease-out'
        }}>
          {toast.type === 'error' ? <Info size={16} /> : <Check size={16} />}
          <span>{toast.message}</span>
        </div>
      )}

      {/* Top Navbar */}
      <Navbar
        searchTerm={searchTerm}
        setSearchTerm={(term) => {
          setSearchTerm(term);
          if (viewingProduct || productsPageCat !== null) veTrangChu();
        }}
        compareList={compareList}
        setIsCompareOpen={setIsCompareOpen}
        setIsAdmin={moQuanTri}
        selectedCategory={selectedCategory}
        setSelectedCategory={(cat) => {
          setSelectedCategory(cat);
          if (viewingProduct || productsPageCat !== null) veTrangChu();
        }}
      />

      {/* Chi tiet san pham > Trang danh sach san pham > Trang chu.
          Trang danh sach van giu nguyen (chi an) khi xem chi tiet de quay lai con bo loc + vi tri cu */}
      {viewingProduct && (
        <Suspense fallback={null}>
        <ProductDetailPage
          product={viewingProduct}
          allProducts={products}
          onBack={quayLai}
          onSelectProduct={handleSelectProduct}
        />
        </Suspense>
      )}
      {productsPageCat !== null && (
        <div style={{ display: viewingProduct ? 'none' : 'block' }}>
          <Suspense fallback={null}>
            <ProductsPage
              key={productsPageCat}
              initialCategory={productsPageCat}
              onViewDetails={handleSelectProduct}
              onGoHome={veTrangChu}
              onBack={quayLai}
              compareList={compareList}
              onToggleCompare={toggleCompare}
              onOpenCompare={() => setIsCompareOpen(true)}
            />
          </Suspense>
        </div>
      )}
      {!viewingProduct && productsPageCat === null && (
        <>
          {/* Thanh chạy thông báo, nằm ngay trên banner */}
          <PromoTicker />

          {/* Hero Banner (Desktop 3-column + Mobile Slider) */}
          <HeroBanner
            onSelectCategory={(cat) => {
              setSelectedCategory(cat);
              scrollToProducts();
            }}
            onViewCatalog={scrollToProducts}
          />

          {/* Main Catalog Section */}
          <main ref={productsRef} className="container" style={{ flex: 1, paddingTop: '10px' }}>
            <h1 className="sr-only">Thiết bị Điện - Nước - Camera SmartHome T&amp;D</h1>
            {/* Dịch vụ thi công: còn là bản demo (ảnh tạm) nên chỉ hiện khi chạy trên máy (npm run dev),
                web thật chưa hiện. Xong demo thì bỏ điều kiện import.meta.env.DEV */}
            {import.meta.env.DEV && <DichVu />}

            {/* Category Section (Matching user design: DANH MỤC SẢN PHẨM + 4 cards) */}
            <CategoryFilter
              selectedCategory={selectedCategory}
              setSelectedCategory={(cat) => {
                setSelectedCategory(cat);
                scrollToProducts();
              }}
              onViewAll={openProductsPage}
              dem={demDanhMuc}
              anhTheoDanhMuc={anhTheoDanhMuc}
            />

            {/* Tiêu đề SẢN PHẨM NỔI BẬT - ẩn khi đang hiện 3 nhóm (mỗi nhóm có tiêu đề riêng) */}
            <div style={{
              display: homeGroups.length > 0 ? 'none' : 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: '14px'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <div style={{ color: '#0066cc' }}>
                  <Flame size={20} fill="#0066cc" />
                </div>
                <h2 style={{ fontSize: '1.15rem', fontWeight: 800, color: '#0066cc' }}>
                  SẢN PHẨM NỔI BẬT
                </h2>
              </div>

              <button
                onClick={() => openProductsPage('Tất cả')}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#0066cc',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  cursor: 'pointer'
                }}
              >
                <span>Xem tất cả</span>
                <ArrowRight size={13} />
              </button>
            </div>

            {/* Product Grid: Clicking card opens detailed page */}
            {loading ? (
              <div style={{ textAlign: 'center', padding: '60px 0', color: '#64748b' }}>
                <p>Đang tải dữ liệu thiết bị...</p>
              </div>
            ) : products.length === 0 ? (
              <div style={{
                textAlign: 'center',
                padding: '50px 20px',
                background: '#fff',
                borderRadius: '10px',
                border: '1px solid #e2e8f0'
              }}>
                {/* Chưa nhập hàng thì nói thẳng "chưa có", còn do lọc/tìm mới là "không tìm thấy" */}
                <p style={{ fontWeight: 600, color: '#1e293b', marginBottom: '8px' }}>
                  {chuaCoHang ? 'Chưa có sản phẩm nào' : 'Không tìm thấy sản phẩm phù hợp'}
                </p>
                {chuaCoHang ? (
                  <p style={{ color: '#64748b', fontSize: '0.88rem' }}>Cửa hàng đang cập nhật, anh/chị quay lại sau nhé</p>
                ) : (
                  <button
                    onClick={() => {
                      setSelectedCategory('Tất cả');
                      setSearchTerm('');
                    }}
                    className="btn-primary"
                    style={{ padding: '6px 16px', fontSize: '0.85rem' }}
                  >
                    Xem toàn bộ danh mục
                  </button>
                )}
              </div>
            ) : homeGroups.length > 0 ? (
              /* Mục "Tất cả": 3 nhóm, mỗi nhóm 2 sản phẩm + nút sang trang sản phẩm của nhóm đó */
              homeGroups.map((group, gi) => (
                <section key={group.name} className="home-group">
                  <div className="home-group-head">
                    <div className="home-group-title">
                      <group.icon size={18} />
                      <h2>{group.name.toUpperCase()}</h2>
                    </div>
                    <button onClick={() => openProductsPage(group.name)}>
                      <span>Xem thêm</span>
                      <ArrowRight size={13} />
                    </button>
                  </div>

                  <div className="products-grid home-group-grid">
                    {group.items.map((product, i) => (
                      <ProductCard
                        key={product.id}
                        product={product}
                        index={gi * 4 + i}
                        onViewDetails={handleSelectProduct}
                        isCompared={compareList.some((c) => c.id === product.id)}
                        onToggleCompare={toggleCompare}
                      />
                    ))}
                  </div>
                </section>
              ))
            ) : (
              <div className="products-grid">
                {products.map((product, index) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    index={index}
                    onViewDetails={handleSelectProduct}
                    isCompared={compareList.some((c) => c.id === product.id)}
                    onToggleCompare={toggleCompare}
                  />
                ))}
              </div>
            )}

            {/* Nhật ký thi công & Hậu trường thi công (tải lười dưới màn hình đầu) */}
            <Suspense fallback={null}>
              <ProjectDiary />
              <GiaiTri />
            </Suspense>

            {/* Bottom Banner on Desktop */}
            <div className="desktop-only">
              <BottomBanner />
            </div>
          </main>
        </>
      )}

      {/* Chân trang chỉ hiện trên máy tính; điện thoại dùng thanh điều hướng dưới như app */}
      <div className="desktop-only">
        <Footer />
      </div>

      {/* Dải trắng dưới chân trang cho thanh điều hướng đè lên (chỉ điện thoại) */}
      <div className="mobile-only" style={{ height: 'calc(70px + env(safe-area-inset-bottom))', backgroundColor: '#fff' }} />

      {/* Mobile Fixed Bottom Navigation Bar (Hidden on desktop) */}
      <div className="mobile-only">
        <MobileBottomNav
          activeTab={
            productsPageCat !== null ? 'products'
              : !viewingProduct && selectedCategory === 'Tất cả' ? 'home'
              : ''
          }
          onGoHome={() => {
            veTrangChu();
            setSelectedCategory('Tất cả');
            setSearchTerm('');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onOpenProducts={() => openProductsPage('Tất cả')}
          onToggleAdmin={moQuanTri}
        />
      </div>

      {/* Nút Gọi / Zalo nổi ở góc dưới phải, trang nào của khách cũng có */}
      <NutLienHe />

      {/* Thanh so sanh noi khi da chon >= 1 san pham */}
      {compareList.length > 0 && !isCompareOpen && (
        <div className="pp-compare-bar">
          <div className="container pp-compare-bar-inner">
            <div className="pp-compare-items">
              {compareList.map((p) => (
                <div key={p.id} className="pp-compare-chip">
                  <img src={p.image} alt={p.name} />
                  <span>{p.name}</span>
                  <button
                    type="button"
                    aria-label={`Bỏ ${p.name}`}
                    onClick={() => toggleCompare(p)}
                  >
                    <X size={13} />
                  </button>
                </div>
              ))}
            </div>
            <div className="pp-compare-actions">
              <button
                type="button"
                className="pp-compare-clear"
                onClick={() => setCompareList([])}
              >
                Xóa hết
              </button>
              <button
                type="button"
                className="btn-primary pp-compare-open"
                onClick={() => setIsCompareOpen(true)}
              >
                <SlidersHorizontal size={15} />
                <span>So sánh ({compareList.length}/3)</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Comparison Modal */}
      {isCompareOpen && (
        <Suspense fallback={null}>
        <ComparisonModal
          compareList={compareList}
          onClose={() => setIsCompareOpen(false)}
          onRemoveFromCompare={(id) => setCompareList((prev) => prev.filter((p) => p.id !== id))}
          onClearCompare={() => setCompareList([])}
          onViewDetails={(p) => {
            setIsCompareOpen(false);
            handleSelectProduct(p);
          }}
        />
        </Suspense>
      )}

    </div>
  );
}
