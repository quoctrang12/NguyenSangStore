import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { BarcodeScanner } from '../components/BarcodeScanner';
import { CartBar } from '../components/CartBar';
import { Icon } from '../components/Icon';
import { ProductImage } from '../components/ProductImage';
import { UnitPicker } from '../components/UnitPicker';
import { VoiceButton } from '../components/VoiceButton';
import { backend } from '../data';
import type { Product, ProductUnit } from '../data/types';
import { formatMoney, normalizeText } from '../lib/format';
import type { SortMode } from '../lib/prefs';
import { lineKey, useCart } from '../state/cart';
import { isLowStock, useProducts } from '../state/products';
import { useSettings } from '../state/settings';
import { useToast } from '../state/toast';

const SORTS: { value: SortMode; label: string }[] = [
  { value: 'name', label: 'Tên A→Z' },
  { value: 'best', label: 'Bán chạy' },
  { value: 'price-asc', label: 'Giá thấp→cao' },
  { value: 'price-desc', label: 'Giá cao→thấp' },
  { value: 'newest', label: 'Mới thêm' },
];

export function ProductsPage() {
  const { products, loading, error, reload, categories, sales, findByBarcode } = useProducts();
  const cart = useCart();
  const toast = useToast();
  const navigate = useNavigate();
  const { shop, prefs, setPrefs } = useSettings();
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const group = params.get('nhom') ?? '';
  const [unitFor, setUnitFor] = useState<Product | null>(null);
  const [scanning, setScanning] = useState(false);
  const [scanStatus, setScanStatus] = useState<string | null>(null);
  const [unknownCode, setUnknownCode] = useState<string | null>(null);

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };

  const lowCount = useMemo(() => products.filter((p) => isLowStock(p, shop.lowStockDefault)).length, [products, shop.lowStockDefault]);

  const shown = useMemo(() => {
    const needle = normalizeText(q);
    const digits = q.replace(/\s/g, '');
    let list = products.filter(
      (p) => !needle || normalizeText(p.name).includes(needle) || (digits.length >= 3 && p.barcode?.includes(digits)),
    );
    if (group === '__low') list = list.filter((p) => isLowStock(p, shop.lowStockDefault));
    else if (group) list = list.filter((p) => p.category === group);
    const sorted = [...list];
    if (prefs.sort === 'best') sorted.sort((a, b) => (sales[b.id] ?? 0) - (sales[a.id] ?? 0));
    else if (prefs.sort === 'price-asc') sorted.sort((a, b) => a.price - b.price);
    else if (prefs.sort === 'price-desc') sorted.sort((a, b) => b.price - a.price);
    else if (prefs.sort === 'newest') sorted.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return sorted;
  }, [products, q, group, prefs.sort, sales, shop.lowStockDefault]);

  function addToCart(p: Product, unit: ProductUnit | null = null) {
    cart.add(p, unit);
    toast(`+1 ${unit ? unit.name + ' ' : ''}${p.name}`);
  }

  function onAddClick(p: Product) {
    if (p.units.length) setUnitFor(p);
    else addToCart(p);
  }

  function onScan(code: string) {
    const p = findByBarcode(code);
    if (p) {
      cart.add(p);
      setUnknownCode(null);
      setScanStatus(`✓ ${p.name} – ${formatMoney(p.price)} (trong giỏ: ${cart.baseQtyOf(p.id) + 1})`);
    } else {
      setUnknownCode(code);
      setScanStatus(`Mã ${code} chưa có trong danh sách`);
      return false;
    }
    return true;
  }

  return (
    <div className="page with-cart-bar">
      <header className="top-bar">
        <div className="top-row">
          <h1>{shop.storeName}</h1>
          {backend.mode === 'local' && <span className="chip">Trên máy</span>}
          <button className="icon-btn" aria-label="Quét mã vạch để bán" onClick={() => { setScanStatus(null); setUnknownCode(null); setScanning(true); }}>
            <Icon name="scan" />
          </button>
          <Link className="icon-btn" to="/them" aria-label="Thêm sản phẩm">
            <Icon name="plus" />
          </Link>
        </div>
        <label className="search">
          <Icon name="search" size={20} />
          <input
            type="search"
            placeholder="Tìm tên hoặc mã vạch…"
            value={q}
            onChange={(e) => setParam('q', e.target.value)}
            enterKeyHint="search"
            autoComplete="off"
          />
          {q ? (
            <button className="icon-btn small" aria-label="Xoá tìm kiếm" onClick={() => setParam('q', '')}>
              <Icon name="x" size={18} />
            </button>
          ) : (
            <VoiceButton onText={(t) => setParam('q', t)} />
          )}
        </label>
        {(categories.length > 0 || lowCount > 0) && (
          <div className="chip-row" role="tablist">
            <button className={`chip-btn${!group ? ' active' : ''}`} onClick={() => setParam('nhom', '')}>
              Tất cả
            </button>
            {lowCount > 0 && (
              <button className={`chip-btn warn-chip${group === '__low' ? ' active' : ''}`} onClick={() => setParam('nhom', group === '__low' ? '' : '__low')}>
                Sắp hết ({lowCount})
              </button>
            )}
            {categories.map((c) => (
              <button key={c} className={`chip-btn${group === c ? ' active' : ''}`} onClick={() => setParam('nhom', group === c ? '' : c)}>
                {c}
              </button>
            ))}
          </div>
        )}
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
            <Link className="btn" to="/cai-dat#excel">
              Nhập nhiều sản phẩm từ Excel
            </Link>
          </div>
        )}

        {products.length > 0 && (
          <div className="toolbar">
            <span className="muted small">{q || group ? `${shown.length} / ${products.length} sản phẩm` : `${products.length} sản phẩm`}</span>
            <select aria-label="Sắp xếp" value={prefs.sort} onChange={(e) => setPrefs({ sort: e.target.value as SortMode })}>
              {SORTS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
            <button
              className="icon-btn"
              aria-label={prefs.view === 'grid' ? 'Xem dạng danh sách' : 'Xem dạng lưới'}
              onClick={() => setPrefs({ view: prefs.view === 'grid' ? 'list' : 'grid' })}
            >
              <Icon name={prefs.view === 'grid' ? 'list' : 'grid'} />
            </button>
          </div>
        )}

        {q && shown.length === 0 && products.length > 0 && (
          <div className="empty">
            <p>Không có sản phẩm nào chứa “{q}”.</p>
            <Link className="btn" to="/them" state={/^\d{6,}$/.test(q.trim()) ? { barcode: q.trim() } : { name: q }}>
              <Icon name="plus" /> Thêm “{q}”
            </Link>
          </div>
        )}

        <ul className={prefs.view === 'grid' ? 'grid' : 'plist'}>
          {shown.map((p) => (
            <ProductItem
              key={p.id}
              p={p}
              view={prefs.view}
              count={cart.countOf(p.id)}
              baseQty={cart.baseQtyOf(p.id)}
              lowDefault={shop.lowStockDefault}
              onAdd={() => onAddClick(p)}
              onPlus={() => cart.add(p)}
              onMinus={() => cart.setQty(lineKey(p.id, null), cart.baseQtyOf(p.id) - 1)}
            />
          ))}
        </ul>
      </main>

      <CartBar />

      {unitFor && (
        <UnitPicker
          product={unitFor}
          onClose={() => setUnitFor(null)}
          onPick={(u) => {
            addToCart(unitFor, u);
            setUnitFor(null);
          }}
        />
      )}

      {scanning && (
        <BarcodeScanner title="Quét để bán" continuous status={scanStatus} onDetected={onScan} onClose={() => setScanning(false)}>
          <div className="row">
            {unknownCode ? (
              <button className="btn primary" onClick={() => navigate('/them', { state: { barcode: unknownCode } })}>
                <Icon name="plus" size={18} /> Thêm SP mã này
              </button>
            ) : (
              <span />
            )}
            <button className="btn" onClick={() => navigate('/gio-hang')}>
              <Icon name="cart" size={18} /> Giỏ ({cart.totalQty})
            </button>
          </div>
        </BarcodeScanner>
      )}
    </div>
  );
}

function StockTag({ p, lowDefault }: { p: Product; lowDefault: number }) {
  if (p.stock === null) return null;
  if (p.stock <= 0) return <span className="stock-tag out">Hết hàng</span>;
  if (isLowStock(p, lowDefault)) return <span className="stock-tag low">Còn {p.stock}</span>;
  return null;
}

interface ItemProps {
  p: Product;
  view: 'grid' | 'list';
  count: number;
  baseQty: number;
  lowDefault: number;
  onAdd(): void;
  onPlus(): void;
  onMinus(): void;
}

function ProductItem({ p, view, count, baseQty, lowDefault, onAdd, onPlus, onMinus }: ItemProps) {
  const price = (
    <>
      {formatMoney(p.price)}
      {p.unit && <span className="unit-suffix">/{p.unit}</span>}
    </>
  );
  // Đã có trong giỏ (đơn vị lẻ) và không có đơn vị khác → hiện nút −/+
  const action =
    baseQty > 0 && p.units.length === 0 ? (
      <div className="mini-stepper">
        <button aria-label={`Bớt ${p.name}`} onClick={onMinus}>
          <Icon name="minus" size={18} />
        </button>
        <span>{baseQty}</span>
        <button aria-label={`Thêm ${p.name}`} onClick={onPlus}>
          <Icon name="plus" size={18} />
        </button>
      </div>
    ) : (
      <button className="btn primary add-btn" onClick={onAdd} aria-label={`Thêm ${p.name} vào giỏ`}>
        <Icon name="cart" size={18} /> {view === 'grid' ? (p.units.length ? 'Chọn' : 'Thêm') : ''}
      </button>
    );

  if (view === 'list')
    return (
      <li className="prow">
        <Link to={`/sua/${p.id}`} className="prow-link" aria-label={`Sửa ${p.name}`}>
          <div className="prow-img">
            <ProductImage src={p.imageUrl} alt={p.name} className="thumb" />
            {count > 0 && <span className="badge qty-badge">{count}</span>}
          </div>
          <div className="prow-info">
            <div className="prow-name">{p.name}</div>
            <div className="card-price">
              {price} <StockTag p={p} lowDefault={lowDefault} />
            </div>
          </div>
        </Link>
        {action}
      </li>
    );

  return (
    <li className="card">
      <Link to={`/sua/${p.id}`} className="card-link" aria-label={`Sửa ${p.name}`}>
        <div className="card-img">
          <ProductImage src={p.imageUrl} alt={p.name} />
          {count > 0 && <span className="badge qty-badge">{count}</span>}
          <span className="edit-hint">
            <Icon name="edit" size={16} />
          </span>
          <StockTag p={p} lowDefault={lowDefault} />
        </div>
        <div className="card-body">
          <div className="card-name">{p.name}</div>
          <div className="card-price">{price}</div>
        </div>
      </Link>
      <div className="card-action">{action}</div>
    </li>
  );
}
