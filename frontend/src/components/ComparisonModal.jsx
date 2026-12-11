import React, { useState } from 'react';
import { X, Trash2, SlidersHorizontal, ExternalLink } from 'lucide-react';
import { doiNhan, GiaDuTinh } from '../utils/sanPham';

export default function ComparisonModal({
  compareList = [],
  onClose,
  onRemoveFromCompare,
  onClearCompare,
  onViewDetails
}) {
  const [chiKhacBiet, setChiKhacBiet] = useState(false);

  if (compareList.length === 0) {
    return (
      <div className="modal-overlay" onClick={onClose}>
        <div
          className="modal-content cmp-empty-modal"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="cmp-empty-icon">
            <SlidersHorizontal size={28} />
          </div>
          <h3>Chưa chọn sản phẩm so sánh</h3>
          <p>
            Nhấp vào biểu tượng so sánh trên từng thẻ sản phẩm để đặt tối đa 3 sản phẩm cạnh nhau và đối chiếu thông số kỹ thuật.
          </p>
          <button type="button" onClick={onClose} className="btn-primary" style={{ width: '100%' }}>
            Quay lại chọn sản phẩm
          </button>
        </div>
      </div>
    );
  }

  // Gom tat ca khoa thong so dong tu cac san pham dang so sanh
  const specKeys = [...new Set(
    compareList.flatMap((p) => Object.keys(p.specs || {}).filter((k) => p.specs[k]))
  )];

  const dinhDangBaoHanh = (p) => {
    const parts = [p.baoHanh?.thoiGian, p.baoHanh?.doiTra].filter(Boolean);
    return parts.length ? parts.join(' · ') : '—';
  };

  const baseRows = [
    { key: '__category', label: 'Danh mục', val: (p) => p.category || '—' },
    { key: '__brand', label: 'Thương hiệu', val: (p) => p.brand || '—' },
    { key: '__loai', label: 'Loại thiết bị', val: (p) => p.loai || '—' },
    { key: '__unit', label: 'Đơn vị tính', val: (p) => p.unit || '—' },
    { key: '__baoHanh', label: 'Bảo hành', val: dinhDangBaoHanh }
  ];

  const specRows = specKeys.map((k) => ({
    key: `spec_${k}`,
    label: doiNhan(k),
    val: (p) => p.specs?.[k] || '—'
  }));

  let allRows = [...baseRows, ...specRows];
  if (chiKhacBiet && compareList.length > 1) {
    allRows = allRows.filter((row) => new Set(compareList.map((p) => row.val(p))).size > 1);
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal-content cmp-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="cmp-head">
          <div className="cmp-title">
            <SlidersHorizontal size={20} color="#0066cc" />
            <h2>So sánh sản phẩm ({compareList.length}/3)</h2>
          </div>

          <div className="cmp-head-actions">
            {compareList.length > 1 && (
              <label className="cmp-diff-toggle">
                <input
                  type="checkbox"
                  checked={chiKhacBiet}
                  onChange={(e) => setChiKhacBiet(e.target.checked)}
                />
                <span>Chỉ xem điểm khác biệt</span>
              </label>
            )}
            <button type="button" className="cmp-clear-btn" onClick={onClearCompare}>
              <Trash2 size={15} />
              <span>Xóa tất cả</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="cmp-close-btn"
              aria-label="Đóng cửa sổ so sánh"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="cmp-table-wrap">
          <table className="cmp-table">
            <thead>
              <tr>
                <th className="cmp-col-label">Thông tin / Thông số</th>
                {compareList.map((product) => (
                  <th
                    key={product.id}
                    style={{ width: `${Math.floor(78 / compareList.length)}%` }}
                  >
                    <div className="cmp-prod-head">
                      <button
                        type="button"
                        className="cmp-remove-btn"
                        onClick={() => onRemoveFromCompare(product.id)}
                        title="Bỏ sản phẩm này"
                        aria-label={`Bỏ ${product.name}`}
                      >
                        <X size={14} />
                      </button>
                      <div className="cmp-prod-img">
                        <img src={product.image} alt={product.name} />
                      </div>
                      <div className="cmp-prod-brand">{product.brand || product.category}</div>
                      <div className="cmp-prod-name">{product.name}</div>
                      <GiaDuTinh g={product.giaDuTinh} gon />
                      {onViewDetails && (
                        <button
                          type="button"
                          className="cmp-detail-link"
                          onClick={() => onViewDetails(product)}
                        >
                          <span>Xem chi tiết</span>
                          <ExternalLink size={12} />
                        </button>
                      )}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {allRows.length === 0 ? (
                <tr>
                  <td colSpan={compareList.length + 1} className="cmp-no-diff">
                    Các sản phẩm đang chọn có thông số giống nhau ở tất cả các mục.
                  </td>
                </tr>
              ) : (
                allRows.map((row) => (
                  <tr key={row.key}>
                    <td className="cmp-row-label">{row.label}</td>
                    {compareList.map((product) => (
                      <td key={product.id}>{row.val(product)}</td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
