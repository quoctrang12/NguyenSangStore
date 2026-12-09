import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { BarcodeScanner } from '../components/BarcodeScanner';
import { Icon } from '../components/Icon';
import { MoneyInput } from '../components/MoneyInput';
import { Sheet } from '../components/Sheet';
import type { ProductUnit } from '../data/types';
import { formatMoney, normalizeText, parseNumber } from '../lib/format';
import { resizeImage } from '../lib/image';
import { lineKey, useCart } from '../state/cart';
import { useProducts } from '../state/products';
import { useSettings } from '../state/settings';
import { useToast } from '../state/toast';

interface UnitDraft {
  name: string;
  qty: string;
  price: number | null;
}

export function ProductFormPage() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const location = useLocation();
  const { products, loading, categories, create, update, remove, addStock } = useProducts();
  const { shop } = useSettings();
  const cart = useCart();
  const toast = useToast();
  const product = isEdit ? products.find((p) => p.id === id) : undefined;

  const [name, setName] = useState('');
  const [price, setPrice] = useState<number | null>(null);
  const [unit, setUnit] = useState('');
  const [barcode, setBarcode] = useState('');
  const [category, setCategory] = useState('');
  const [cost, setCost] = useState<number | null>(null);
  const [trackStock, setTrackStock] = useState(false);
  const [stock, setStock] = useState('');
  const [stockDirty, setStockDirty] = useState(false);
  const [lowStock, setLowStock] = useState('');
  const [units, setUnits] = useState<UnitDraft[]>([]);
  const [image, setImage] = useState<Blob | undefined>();
  const [preview, setPreview] = useState<string | null>(null);
  const [removeImage, setRemoveImage] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [restock, setRestock] = useState<number | null>(null);
  const [showRestock, setShowRestock] = useState(false);
  const cameraInput = useRef<HTMLInputElement>(null);
  const galleryInput = useRef<HTMLInputElement>(null);
  const nameInput = useRef<HTMLInputElement>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  // Điền sẵn dữ liệu khi sửa / khi đến từ trang tìm kiếm hoặc quét mã
  useEffect(() => {
    if (product) {
      setName(product.name);
      setPrice(product.price);
      setUnit(product.unit ?? '');
      setBarcode(product.barcode ?? '');
      setCategory(product.category ?? '');
      setCost(product.cost);
      setTrackStock(product.stock !== null);
      setStock(product.stock === null ? '' : String(product.stock));
      setLowStock(product.lowStock === null ? '' : String(product.lowStock));
      setUnits(product.units.map((u) => ({ name: u.name, qty: String(u.qty), price: u.price })));
      setPreview(product.imageUrl);
    } else if (!isEdit) {
      const st = (location.state ?? {}) as { name?: string; barcode?: string };
      setName(st.name ?? '');
      setBarcode(st.barcode ?? '');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product?.id, isEdit]);

  // Tồn kho thay đổi do bán hàng trong lúc đang mở form → cập nhật nếu chưa sửa tay
  useEffect(() => {
    if (product && !stockDirty) setStock(product.stock === null ? '' : String(product.stock));
  }, [product?.stock, stockDirty, product]);

  useEffect(() => {
    return () => {
      if (preview?.startsWith('blob:')) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  if (isEdit && !product) {
    return (
      <div className="page">
        <FormHeader title="Sửa sản phẩm" />
        <main className="content">
          <p className="muted center">{loading ? 'Đang tải…' : 'Không tìm thấy sản phẩm này.'}</p>
        </main>
      </div>
    );
  }

  const trimmed = name.trim();
  const duplicate = trimmed ? products.find((p) => p.id !== id && normalizeText(p.name) === normalizeText(trimmed)) : undefined;
  const dupBarcode = barcode.trim() ? products.find((p) => p.id !== id && p.barcode === barcode.trim()) : undefined;
  const margin = price && cost !== null ? price - cost : null;

  async function onPickImage(file: File | undefined) {
    if (!file) return;
    setError(null);
    try {
      const blob = await resizeImage(file);
      setImage(blob);
      setRemoveImage(false);
      setPreview(URL.createObjectURL(blob));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  function clearImage() {
    setImage(undefined);
    setPreview(null);
    setRemoveImage(true);
    if (cameraInput.current) cameraInput.current.value = '';
    if (galleryInput.current) galleryInput.current.value = '';
  }

  function resetForNext() {
    setName('');
    setPrice(null);
    setBarcode('');
    setCost(null);
    setStock('');
    setStockDirty(false);
    setUnits([]);
    setImage(undefined);
    setPreview(null);
    setRemoveImage(false);
    nameInput.current?.focus();
    window.scrollTo({ top: 0 });
  }

  function buildUnits(): ProductUnit[] {
    return units
      .map((u) => ({ name: u.name.trim(), qty: parseNumber(u.qty), price: u.price ?? 0 }))
      .filter((u) => u.name && u.qty > 0);
  }

  async function save(addAnother: boolean) {
    if (!trimmed) return setError('Vui lòng nhập tên sản phẩm');
    setBusy(true);
    setError(null);
    const stockValue = !trackStock ? null : product && !stockDirty ? product.stock ?? 0 : parseNumber(stock);
    const input = {
      name: trimmed,
      price: price ?? 0,
      unit,
      barcode,
      category,
      cost,
      stock: stockValue,
      lowStock: trackStock && lowStock.trim() !== '' ? parseNumber(lowStock) : null,
      units: buildUnits(),
      image,
      removeImage,
    };
    try {
      if (product) {
        await update(product, input);
        toast('Đã cập nhật');
        if (alive.current) navigate(-1);
      } else {
        await create(input);
        toast(`Đã thêm “${trimmed}”`);
        if (!alive.current) return;
        if (addAnother) resetForNext();
        else navigate('/');
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function onDelete() {
    if (!product || !confirm(`Xoá sản phẩm “${product.name}”?`)) return;
    setBusy(true);
    try {
      await remove(product);
      for (const l of cart.active.lines.filter((x) => x.productId === product.id)) cart.removeLine(l.key);
      toast('Đã xoá');
      if (alive.current) navigate('/', { replace: true });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  }

  async function onRestock() {
    if (!product || !restock) return;
    setBusy(true);
    try {
      const p = await addStock(product, restock);
      setStock(String(p.stock ?? 0));
      setStockDirty(false);
      setShowRestock(false);
      setRestock(null);
      toast(`Đã nhập thêm ${restock} – tồn kho: ${p.stock}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void save(false);
  };

  const unitLabel = unit.trim() || 'cái';

  return (
    <div className="page">
      <FormHeader title={isEdit ? 'Sửa sản phẩm' : 'Thêm sản phẩm'} />
      <main className="content">
        <form className="form" onSubmit={onSubmit}>
          <div className="image-picker">
            {preview ? (
              <div className="image-preview">
                <img src={preview} alt="Ảnh sản phẩm" />
                <button type="button" className="icon-btn remove-img" aria-label="Bỏ ảnh" onClick={clearImage}>
                  <Icon name="x" size={18} />
                </button>
              </div>
            ) : (
              <div className="image-empty">
                <Icon name="image" size={40} />
                <span>Chưa có ảnh</span>
              </div>
            )}
            <div className="row">
              <button type="button" className="btn" onClick={() => cameraInput.current?.click()}>
                <Icon name="camera" size={20} /> Chụp ảnh
              </button>
              <button type="button" className="btn" onClick={() => galleryInput.current?.click()}>
                <Icon name="image" size={20} /> Chọn ảnh
              </button>
            </div>
            <input ref={cameraInput} type="file" accept="image/*" capture="environment" hidden onChange={(e) => void onPickImage(e.target.files?.[0])} />
            <input ref={galleryInput} type="file" accept="image/*" hidden onChange={(e) => void onPickImage(e.target.files?.[0])} />
          </div>

          <label className="field">
            <span>Tên sản phẩm</span>
            <input ref={nameInput} value={name} onChange={(e) => setName(e.target.value)} placeholder="VD: Mì Hảo Hảo tôm chua cay" autoComplete="off" enterKeyHint="next" required />
            {duplicate && <small className="warn">Đã có sản phẩm cùng tên: {duplicate.name}</small>}
          </label>

          <div className="field-row">
            <label className="field grow">
              <span>Giá bán (đồng)</span>
              <MoneyInput value={price} onChange={setPrice} ariaLabel="Giá bán" big />
            </label>
            <label className="field unit-field">
              <span>Đơn vị</span>
              <input value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="gói" list="unit-suggest" autoComplete="off" />
            </label>
          </div>
          <datalist id="unit-suggest">
            {['gói', 'chai', 'lon', 'hộp', 'cái', 'kg', 'bịch', 'thùng', 'lốc', 'chục', 'cây'].map((u) => (
              <option key={u} value={u} />
            ))}
          </datalist>

          <label className="field">
            <span>Mã vạch</span>
            <div className="price-input">
              <input value={barcode} onChange={(e) => setBarcode(e.target.value.trim())} placeholder="Quét hoặc gõ mã" inputMode="numeric" autoComplete="off" />
              <button type="button" className="btn small" onClick={() => setScanning(true)}>
                <Icon name="scan" size={18} /> Quét
              </button>
            </div>
            {dupBarcode && <small className="warn">Mã này đang dùng cho: {dupBarcode.name}</small>}
          </label>

          <label className="field">
            <span>Nhóm hàng</span>
            <input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="VD: Mì gói, Nước ngọt…" list="cat-suggest" autoComplete="off" />
            <datalist id="cat-suggest">
              {categories.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </label>

          <label className="field">
            <span>Giá nhập / {unitLabel} (không bắt buộc)</span>
            <MoneyInput value={cost} onChange={setCost} ariaLabel="Giá nhập" />
            {margin !== null && (
              <small className={margin < 0 ? 'warn' : 'ok'}>
                Lãi {formatMoney(margin)} / {unitLabel}
                {price ? ` (${Math.round((margin / price) * 100)}%)` : ''}
              </small>
            )}
          </label>

          <fieldset className="panel-lite">
            <label className="check">
              <input type="checkbox" checked={trackStock} onChange={(e) => setTrackStock(e.target.checked)} />
              <span>Theo dõi tồn kho</span>
            </label>
            {trackStock && (
              <>
                <div className="field-row">
                  <label className="field grow">
                    <span>Tồn kho ({unitLabel})</span>
                    <input
                      value={stock}
                      onChange={(e) => {
                        setStock(e.target.value.replace(/[^\d-]/g, ''));
                        setStockDirty(true);
                      }}
                      inputMode="numeric"
                      placeholder="0"
                    />
                  </label>
                  <label className="field grow">
                    <span>Báo sắp hết khi ≤</span>
                    <input value={lowStock} onChange={(e) => setLowStock(e.target.value.replace(/\D/g, ''))} inputMode="numeric" placeholder={String(shop.lowStockDefault)} />
                  </label>
                </div>
                {isEdit && (
                  <button type="button" className="btn" onClick={() => setShowRestock(true)}>
                    <Icon name="plus" size={18} /> Nhập thêm hàng
                  </button>
                )}
              </>
            )}
          </fieldset>

          <fieldset className="panel-lite">
            <legend>Bán theo lốc / thùng (không bắt buộc)</legend>
            {units.map((u, i) => (
              <div key={i} className="unit-row">
                <input aria-label="Tên đơn vị" placeholder="Lốc" value={u.name} onChange={(e) => setUnits(units.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
                <input
                  aria-label={`Số ${unitLabel} trong 1 đơn vị`}
                  placeholder={`số ${unitLabel}`}
                  inputMode="numeric"
                  value={u.qty}
                  onChange={(e) => setUnits(units.map((x, j) => (j === i ? { ...x, qty: e.target.value.replace(/\D/g, '') } : x)))}
                />
                <MoneyInput value={u.price} thousands={false} placeholder="Giá" ariaLabel="Giá đơn vị" onChange={(v) => setUnits(units.map((x, j) => (j === i ? { ...x, price: v } : x)))} />
                <button type="button" className="icon-btn small" aria-label="Bỏ đơn vị" onClick={() => setUnits(units.filter((_, j) => j !== i))}>
                  <Icon name="x" size={18} />
                </button>
              </div>
            ))}
            {units.length > 0 && <small className="muted">VD: Lốc = 5 {unitLabel}, giá 19.000</small>}
            <button type="button" className="btn small" onClick={() => setUnits([...units, { name: units.length ? 'Thùng' : 'Lốc', qty: '', price: null }])}>
              <Icon name="plus" size={18} /> Thêm đơn vị
            </button>
          </fieldset>

          {error && <div className="alert">{error}</div>}

          <div className="form-actions">
            <button type="submit" className="btn primary big" disabled={busy}>
              {busy ? 'Đang lưu…' : isEdit ? 'Lưu thay đổi' : 'Lưu'}
            </button>
            {!isEdit && (
              <button type="button" className="btn big" disabled={busy} onClick={() => void save(true)}>
                Lưu & thêm tiếp
              </button>
            )}
            {isEdit && product && (
              <button
                type="button"
                className="btn big"
                onClick={() => {
                  if (product.units.length === 0) cart.add(product);
                  navigate(product.units.length ? '/' : '/gio-hang');
                }}
                hidden={cart.active.lines.some((l) => l.key === lineKey(product.id, null))}
              >
                <Icon name="cart" size={20} /> Thêm vào giỏ
              </button>
            )}
            {isEdit && (
              <button type="button" className="btn danger big" disabled={busy} onClick={() => void onDelete()}>
                <Icon name="trash" size={20} /> Xoá sản phẩm
              </button>
            )}
          </div>
        </form>
      </main>

      {scanning && (
        <BarcodeScanner
          onDetected={(code) => {
            setBarcode(code);
            setScanning(false);
          }}
          onClose={() => setScanning(false)}
        />
      )}

      {showRestock && product && (
        <Sheet title={`Nhập thêm: ${product.name}`} onClose={() => setShowRestock(false)}>
          <div className="form">
            <p className="muted">Tồn hiện tại: {product.stock ?? 0} {unitLabel}</p>
            <label className="field">
              <span>Số lượng nhập thêm ({unitLabel})</span>
              <MoneyInput value={restock} onChange={setRestock} thousands={false} ariaLabel="Số lượng nhập" big />
            </label>
            {product.units.length > 0 && (
              <div className="chips">
                {product.units.map((u) => (
                  <button key={u.name} type="button" className="chip-btn" onClick={() => setRestock((restock ?? 0) + u.qty)}>
                    +1 {u.name} ({u.qty})
                  </button>
                ))}
              </div>
            )}
            <button className="btn primary big" disabled={busy || !restock} onClick={() => void onRestock()}>
              Nhập kho
            </button>
          </div>
        </Sheet>
      )}
    </div>
  );
}

function FormHeader({ title }: { title: string }) {
  const navigate = useNavigate();
  return (
    <header className="top-bar">
      <div className="top-row">
        {window.history.length > 1 ? (
          <button className="icon-btn" aria-label="Quay lại" onClick={() => navigate(-1)}>
            <Icon name="back" />
          </button>
        ) : (
          <Link className="icon-btn" to="/" aria-label="Về danh sách">
            <Icon name="back" />
          </Link>
        )}
        <h1>{title}</h1>
      </div>
    </header>
  );
}
