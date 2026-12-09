import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { formatMoney, formatNumber, normalizeText, parseNumber } from '../lib/format';
import { resizeImage } from '../lib/image';
import { useCart } from '../state/cart';
import { useProducts } from '../state/products';
import { useToast } from '../state/toast';

export function ProductFormPage() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const location = useLocation();
  const { products, loading, create, update, remove } = useProducts();
  const cart = useCart();
  const toast = useToast();
  const product = isEdit ? products.find((p) => p.id === id) : undefined;

  const [name, setName] = useState('');
  const [priceText, setPriceText] = useState('');
  const [image, setImage] = useState<Blob | undefined>();
  const [preview, setPreview] = useState<string | null>(null);
  const [removeImage, setRemoveImage] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cameraInput = useRef<HTMLInputElement>(null);
  const galleryInput = useRef<HTMLInputElement>(null);
  const nameInput = useRef<HTMLInputElement>(null);
  // Nếu người dùng đã rời trang trong lúc đang lưu thì không tự chuyển trang nữa
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  // Điền sẵn dữ liệu khi sửa (hoặc tên đang tìm khi bấm "Thêm …" từ trang tìm kiếm)
  useEffect(() => {
    if (product) {
      setName(product.name);
      setPriceText(formatNumber(product.price));
      setPreview(product.imageUrl);
    } else if (!isEdit) {
      setName((location.state as { name?: string } | null)?.name ?? '');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product?.id, isEdit]);

  // Giải phóng bộ nhớ của ảnh xem trước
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

  const price = parseNumber(priceText);
  const trimmed = name.trim();
  const duplicate = trimmed
    ? products.find((p) => p.id !== id && normalizeText(p.name) === normalizeText(trimmed))
    : undefined;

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
    setPriceText('');
    setImage(undefined);
    setPreview(null);
    setRemoveImage(false);
    nameInput.current?.focus();
    window.scrollTo({ top: 0 });
  }

  async function save(addAnother: boolean) {
    if (!trimmed) {
      setError('Vui lòng nhập tên sản phẩm');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (product) {
        await update(product, { name: trimmed, price, image, removeImage });
        toast('Đã cập nhật');
        if (alive.current) navigate(-1);
      } else {
        await create({ name: trimmed, price, image });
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
      cart.removeLine(product.id);
      toast('Đã xoá');
      if (alive.current) navigate('/', { replace: true });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  }

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void save(false);
  };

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
            <input
              ref={cameraInput}
              type="file"
              accept="image/*"
              capture="environment"
              hidden
              onChange={(e) => void onPickImage(e.target.files?.[0])}
            />
            <input
              ref={galleryInput}
              type="file"
              accept="image/*"
              hidden
              onChange={(e) => void onPickImage(e.target.files?.[0])}
            />
          </div>

          <label className="field">
            <span>Tên sản phẩm</span>
            <input
              ref={nameInput}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="VD: Mì Hảo Hảo tôm chua cay"
              autoComplete="off"
              enterKeyHint="next"
              required
            />
            {duplicate && <small className="warn">Đã có sản phẩm cùng tên: {duplicate.name}</small>}
          </label>

          <label className="field">
            <span>Giá bán (đồng)</span>
            <div className="price-input">
              <input
                value={priceText}
                onChange={(e) => setPriceText(formatNumber(parseNumber(e.target.value)))}
                inputMode="numeric"
                placeholder="0"
                autoComplete="off"
                enterKeyHint="done"
              />
              <button
                type="button"
                className="btn small"
                onClick={() => setPriceText(formatNumber(price * 1000))}
                disabled={!price}
              >
                .000
              </button>
            </div>
            {price > 0 && <small className="muted">{formatMoney(price)}</small>}
          </label>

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
            {isEdit && (
              <button type="button" className="btn danger big" disabled={busy} onClick={() => void onDelete()}>
                <Icon name="trash" size={20} /> Xoá sản phẩm
              </button>
            )}
          </div>
        </form>
      </main>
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
