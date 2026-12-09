import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { ProductImage } from '../components/ProductImage';
import { repo } from '../data/repo';
import { formatMoney, normalizeText } from '../lib/format';
import { useCart } from '../state/cart';
import { useProducts } from '../state/products';
import { useToast } from '../state/toast';

export function ProductsPage() {
  const { products, loading, error, reload } = useProducts();
  const cart = useCart();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';

  const filtered = useMemo(() => {
    const needle = normalizeText(q);
    if (!needle) return products;
    return products.filter((p) => normalizeText(p.name).includes(needle));
  }, [products, q]);

  const setQuery = (value: string) => setParams(value ? { q: value } : {}, { replace: true });

  return (
    <div className="page">
      <header className="top-bar">
        <div className="top-row">
          <h1>Tạp hoá Nguyên Sang</h1>
          {repo.mode === 'local' && <span className="chip" title="Dữ liệu chỉ lưu trên máy này">Trên máy</span>}
        </div>
        <label className="search">
          <Icon name="search" size={20} />
          <input
            type="search"
            placeholder="Tìm sản phẩm…"
            value={q}
            onChange={(e) => setQuery(e.target.value)}
            enterKeyHint="search"
            autoComplete="off"
          />
          {q && (
            <button className="icon-btn small" aria-label="Xoá tìm kiếm" onClick={() => setQuery('')}>
              <Icon name="x" size={18} />
            </button>
          )}
        </label>
      </header>

      <main className="content">
        {loading && products.length === 0 && <p className="muted center">Đang tải…</p>}
        {error && (
          <div className="alert">
            Lỗi tải dữ liệu: {error}{' '}
            <button className="link-btn" onClick={() => void reload()}>
              Thử lại
            </button>
          </div>
        )}

        {!loading && products.length === 0 && !error && (
          <div className="empty">
            <p>Chưa có sản phẩm nào.</p>
            <Link className="btn primary" to="/them">
              <Icon name="plus" /> Thêm sản phẩm đầu tiên
            </Link>
          </div>
        )}

        {products.length > 0 && (
          <p className="muted small">
            {q ? `Tìm thấy ${filtered.length} / ${products.length} sản phẩm` : `${products.length} sản phẩm`}
          </p>
        )}

        {q && filtered.length === 0 && products.length > 0 && (
          <div className="empty">
            <p>Không có sản phẩm nào chứa “{q}”.</p>
            <Link className="btn" to="/them" state={{ name: q }}>
              <Icon name="plus" /> Thêm “{q}”
            </Link>
          </div>
        )}

        <ul className="grid">
          {filtered.map((p) => {
            const qty = cart.qtyOf(p.id);
            return (
              <li key={p.id} className="card">
                <Link to={`/sua/${p.id}`} className="card-link" aria-label={`Sửa ${p.name}`}>
                  <div className="card-img">
                    <ProductImage src={p.imageUrl} alt={p.name} />
                    {qty > 0 && <span className="badge qty-badge">{qty}</span>}
                    <span className="edit-hint">
                      <Icon name="edit" size={16} />
                    </span>
                  </div>
                  <div className="card-body">
                    <div className="card-name">{p.name}</div>
                    <div className="card-price">{formatMoney(p.price)}</div>
                  </div>
                </Link>
                <button
                  className="btn primary add-btn"
                  onClick={() => {
                    cart.add(p);
                    toast(`+1 ${p.name}`);
                  }}
                >
                  <Icon name="cart" size={18} /> Thêm
                </button>
              </li>
            );
          })}
        </ul>
      </main>
    </div>
  );
}
