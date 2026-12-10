import React, { useState, useRef, useEffect } from 'react';
import {
  ShieldCheck,
  Headphones,
  User,
  Search,
  Home,
  Zap,
  Droplet,
  Menu,
  X,
  ChevronDown
} from 'lucide-react';
import { useDanhMuc, mucMenu } from '../utils/danhMuc';

export default function Navbar({
  searchTerm,
  setSearchTerm,
  isAdmin,
  setIsAdmin,
  selectedCategory = 'Tất cả',
  setSelectedCategory
}) {
  const [categoryDropdownOpen, setCategoryDropdownOpen] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  // Dien thoai: o tim kiem an di, bam kinh lup moi truot ra
  const [searchOpen, setSearchOpen] = useState(false);
  const searchInputRef = useRef(null);
  const dropdownRef = useRef(null);

  // Bấm ra ngoài thì đóng menu danh mục thả xuống
  useEffect(() => {
    if (!categoryDropdownOpen) return;
    const dongKhiBamNgoai = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setCategoryDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', dongKhiBamNgoai);
    return () => document.removeEventListener('mousedown', dongKhiBamNgoai);
  }, [categoryDropdownOpen]);

  const toggleSearch = () => {
    const mo = !searchOpen;
    setSearchOpen(mo);
    if (mo) {
      setTimeout(() => searchInputRef.current?.focus(), 260);
    } else {
      setSearchTerm('');
    }
  };

  // Lay tu danh sach dung chung (utils/danhMuc.jsx) de menu khong lech voi trang chu
  const danhMuc = useDanhMuc();
  const navCategories = mucMenu(danhMuc);
  const allCategories = danhMuc.map((d) => d.ten);

  return (
    <header className="navbar-header">
      {/* 1. Thanh chính màu xanh */}
      <div className="navbar-top">
        <div className={`container navbar-main-row ${searchOpen ? 'searching' : ''}`}>
          {/* Logo & Tên thương hiệu */}
          <div
            onClick={() => {
              setSelectedCategory('Tất cả');
              setSearchTerm('');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="navbar-brand"
          >
            {/* Logo: thay file o frontend/public/images/logoTD.png.
                Chua co file thi tu quay ve bieu tuong cu, trang khong bi vo. */}
            <img
              src="/images/logoTD.png"
              alt="Thiết bị điện SmartHome TĐ"
              className="navbar-logo"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
                e.currentTarget.nextElementSibling.style.display = 'flex';
              }}
            />
            <div className="navbar-logo-fallback" style={{
              width: '40px',
              height: '40px',
              borderRadius: '10px',
              border: '2px solid #fff',
              display: 'none',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#fff',
              position: 'relative',
              flexShrink: 0
            }}>
              <Home size={20} />
              <div style={{ position: 'absolute', bottom: '3px', display: 'flex', gap: '1px' }}>
                <Zap size={9} fill="#fff" />
                <Droplet size={9} fill="#fff" />
              </div>
            </div>

            <div className="navbar-name">
              <div className="navbar-name-main">Thiết bị_ Điện - Nước - Camera</div>
            </div>
          </div>

          {/* Ô tìm kiếm */}
          <div className="navbar-search">
            <div className="navbar-search-box">
              <input
                ref={searchInputRef}
                type="text"
                placeholder="Tìm kiếm sản phẩm, thương hiệu..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
              {searchTerm && (
                <button
                  type="button"
                  className="navbar-search-clear"
                  onClick={() => {
                    setSearchTerm('');
                    searchInputRef.current?.focus();
                  }}
                  aria-label="Xóa từ khóa"
                >
                  <X size={15} />
                </button>
              )}
              <button
                type="button"
                className="navbar-search-submit"
                aria-label="Tìm kiếm"
                onClick={() => searchInputRef.current?.focus()}
              >
                <Search size={18} strokeWidth={2.4} />
              </button>
            </div>
          </div>

          {/* Cụm tiện ích & Tài khoản bên phải (Desktop) */}
          <div className="desktop-only navbar-actions">
            <div className="navbar-info-item navbar-info-tuvan">
              <div className="navbar-info-icon">
                <Headphones size={16} />
              </div>
              <div className="navbar-info-text">
                <span>Tư vấn miễn phí</span>
                <strong>24/7</strong>
              </div>
            </div>

            <div className="navbar-info-item navbar-info-camket">
              <div className="navbar-info-icon">
                <ShieldCheck size={16} />
              </div>
              <div className="navbar-info-text">
                <span>Cam kết</span>
                <strong>Chính hãng</strong>
              </div>
            </div>

            <span className="navbar-divider" aria-hidden="true" />

            <button
              type="button"
              onClick={() => setIsAdmin()}
              className={`navbar-account-btn ${isAdmin ? 'active' : ''}`}
            >
              <User size={16} />
              <span>{isAdmin ? 'Quản trị (Bật)' : 'Tài khoản'}</span>
            </button>
          </div>

          {/* Cụm nút trên điện thoại */}
          <div className="mobile-flex" style={{ alignItems: 'center', gap: '14px' }}>
            <button
              type="button"
              onClick={toggleSearch}
              aria-label={searchOpen ? 'Đóng tìm kiếm' : 'Mở tìm kiếm'}
              aria-expanded={searchOpen}
              className="navbar-search-toggle"
              style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer', display: 'flex', padding: 0 }}
            >
              {searchOpen ? <X size={24} /> : <Search size={23} strokeWidth={2.4} />}
            </button>
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              aria-label="Mở menu"
              style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer', display: 'flex', padding: 0 }}
            >
              <Menu size={24} />
            </button>
          </div>
        </div>
      </div>

      {/* 2. Thanh điều hướng danh mục màu xanh đậm (Desktop) */}
      <nav className="desktop-only navbar-nav-bar" aria-label="Danh mục sản phẩm">
        <div className="container navbar-nav-row">
          {/* Nút Danh mục sản phẩm + Dropdown */}
          <div className="navbar-cat-wrap" ref={dropdownRef}>
            <button
              type="button"
              className={`navbar-cat-btn ${categoryDropdownOpen ? 'open' : ''}`}
              aria-expanded={categoryDropdownOpen}
              onClick={() => setCategoryDropdownOpen(!categoryDropdownOpen)}
            >
              <span className="navbar-cat-btn-left">
                <Menu size={16} />
                <span>Danh mục sản phẩm</span>
              </span>
              <ChevronDown size={15} className="navbar-cat-chevron" />
            </button>

            {categoryDropdownOpen && (
              <div className="navbar-cat-dropdown" role="menu">
                {allCategories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    role="menuitem"
                    className={`navbar-cat-item ${selectedCategory === cat ? 'active' : ''}`}
                    onClick={() => {
                      setSelectedCategory(cat);
                      setCategoryDropdownOpen(false);
                    }}
                  >
                    <span>{cat}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Các danh mục truy cập nhanh */}
          <div className="navbar-links">
            {navCategories.map((item) => {
              const Icon = item.icon;
              const muc = item.name === 'Camera' ? 'Camera an ninh' : item.name;
              const dangChon = selectedCategory === muc;
              return (
                <button
                  key={item.name}
                  type="button"
                  onClick={() => setSelectedCategory(muc)}
                  className={`navbar-link ${dangChon ? 'active' : ''}`}
                  aria-current={dangChon ? 'page' : undefined}
                >
                  <Icon size={15} />
                  <span>{item.name}</span>
                </button>
              );
            })}
          </div>
        </div>
      </nav>

      {/* Ngăn kéo menu trên điện thoại */}
      {mobileDrawerOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0,0,0,0.5)',
            zIndex: 1100,
            display: 'flex'
          }}
          onClick={() => setMobileDrawerOpen(false)}
        >
          <div
            style={{
              width: 'min(280px, 86vw)',
              backgroundColor: '#fff',
              height: '100%',
              display: 'flex',
              flexDirection: 'column',
              boxShadow: '4px 0 20px rgba(0,0,0,0.15)'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ padding: '16px', backgroundColor: '#0066cc', color: '#fff', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ fontWeight: 800 }}>Thiết bị_ Điện - Nước - Camera</div>
              <button
                type="button"
                aria-label="Đóng menu"
                onClick={() => setMobileDrawerOpen(false)}
                style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer', display: 'flex' }}
              >
                <X size={20} />
              </button>
            </div>
            <div style={{ flex: 1, overflowY: 'auto', padding: '10px 0' }}>
              {allCategories.map((cat) => (
                <div
                  key={cat}
                  onClick={() => {
                    setSelectedCategory(cat);
                    setMobileDrawerOpen(false);
                  }}
                  style={{
                    padding: '12px 16px',
                    borderBottom: '1px solid #f1f5f9',
                    fontSize: '0.9rem',
                    fontWeight: selectedCategory === cat ? 700 : 500,
                    color: selectedCategory === cat ? '#0066cc' : '#1e293b',
                    backgroundColor: selectedCategory === cat ? '#eff6ff' : 'transparent',
                    cursor: 'pointer'
                  }}
                >
                  {cat}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
