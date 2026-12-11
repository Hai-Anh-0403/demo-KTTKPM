import React from 'react';
import { SlidersHorizontal, Check } from 'lucide-react';
import { GiaDuTinh } from '../utils/sanPham';

export default function ProductCard({
  product,
  index = 0,
  onViewDetails,
  isCompared = false,
  onToggleCompare
}) {
  // 4 anh dau nam ngay trong man hinh dau tien -> tai ngay, dung lazy.
  // loading="lazy" tren anh trong viewport lam trinh duyet hoan tai => LCP cham.
  const isAboveFold = index < 4;

  return (
    <div
      className="store-product-card"
      role="link"
      tabIndex={0}
      onClick={() => onViewDetails(product)}
      onKeyDown={(e) => { if (e.key === 'Enter') onViewDetails(product); }}
      style={{ cursor: 'pointer' }}
    >
      {/* Product Image */}
      <div
        style={{
          width: '100%',
          height: '140px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '6px',
          overflow: 'hidden',
          marginBottom: '8px'
        }}
      >
        <img
          src={product.image}
          alt={product.name}
          loading={isAboveFold ? 'eager' : 'lazy'}
          fetchPriority={isAboveFold ? 'high' : 'auto'}
          decoding="async"
          style={{
            maxHeight: '100%',
            maxWidth: '100%',
            objectFit: 'contain',
            transition: 'transform 0.25s ease'
          }}
          onMouseEnter={(e) => e.currentTarget.style.transform = 'scale(1.06)'}
          onMouseLeave={(e) => e.currentTarget.style.transform = 'scale(1.0)'}
        />
      </div>

      {/* Product Title */}
      <h3
        style={{
          fontSize: '0.88rem',
          fontWeight: 600,
          color: '#1e293b',
          lineHeight: 1.35,
          marginBottom: '4px',
          display: '-webkit-box',
          WebkitLineClamp: 2,
          WebkitBoxOrient: 'vertical',
          overflow: 'hidden',
          minHeight: '38px',
          transition: 'color 0.15s'
        }}
        onMouseEnter={(e) => e.currentTarget.style.color = '#0066cc'}
        onMouseLeave={(e) => e.currentTarget.style.color = '#1e293b'}
      >
        {product.name}
      </h3>

      {/* Subtitle / Spec snippet */}
      <p style={{
        fontSize: '0.76rem',
        color: '#94a3b8',
        marginBottom: '6px',
        display: '-webkit-box',
        WebkitLineClamp: 2,
        WebkitBoxOrient: 'vertical',
        overflow: 'hidden'
      }}>
        {product.subTitle || product.description || 'Chính hãng 100%'}
      </p>

      <GiaDuTinh g={product.giaDuTinh} gon />

      {/* Xem chi tiet & So sanh */}
      <div className="card-actions" style={{ marginTop: 'auto', display: 'flex', gap: '6px', paddingTop: '6px' }}>
        <button
          type="button"
          className="btn-primary"
          style={{
            flex: 1,
            padding: '7px 8px',
            fontSize: '0.8rem',
            backgroundColor: '#0066cc',
            borderRadius: '6px'
          }}
        >
          <span>Xem chi tiết</span>
        </button>
        {onToggleCompare && (
          <button
            type="button"
            className={`btn-compare ${isCompared ? 'active' : ''}`}
            title={isCompared ? 'Bỏ khỏi danh sách so sánh' : 'Thêm vào so sánh'}
            aria-label={isCompared ? 'Bỏ so sánh' : 'So sánh sản phẩm'}
            onClick={(e) => {
              e.stopPropagation();
              onToggleCompare(product);
            }}
          >
            {isCompared ? <Check size={14} /> : <SlidersHorizontal size={14} />}
          </button>
        )}
      </div>
    </div>
  );
}
