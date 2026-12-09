import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CustomerPicker } from '../components/CustomerPicker';
import { Icon } from '../components/Icon';
import { MoneyInput } from '../components/MoneyInput';
import { ProductImage } from '../components/ProductImage';
import { QrCode } from '../components/QrCode';
import { Sheet } from '../components/Sheet';
import type { Order, Payment } from '../data/types';
import { bankName } from '../lib/banks';
import { formatMoney, formatNumber, parseNumber, shortId } from '../lib/format';
import { PAYMENT_LABEL, renderReceipt } from '../lib/receipt';
import { shareOrDownload } from '../lib/share';
import { vietQrPayload } from '../lib/vietqr';
import { useCart, type CartLine } from '../state/cart';
import { useDebts } from '../state/debts';
import { useProducts } from '../state/products';
import { useSettings } from '../state/settings';
import { useSync } from '../state/sync';
import { useToast } from '../state/toast';

/** Gợi ý số tiền khách hay đưa: làm tròn lên theo các mệnh giá */
function suggestPaid(total: number): number[] {
  if (total <= 0) return [];
  const set = new Set<number>([total]);
  for (const n of [5000, 10000, 20000, 50000, 100000, 200000, 500000]) set.add(Math.ceil(total / n) * n);
  return [...set].filter((v) => v >= total).sort((a, b) => a - b).slice(0, 5);
}

export function CartPage() {
  const cart = useCart();
  const { active, carts, subtotal, total, totalQty } = cart;
  const { products } = useProducts();
  const { customers } = useDebts();
  const { shop } = useSettings();
  const sync = useSync();
  const toast = useToast();
  const [payment, setPayment] = useState<Payment>('cash');
  const [paid, setPaid] = useState<number | null>(null);
  const [customerId, setCustomerId] = useState<string | null>(null);
  const [editing, setEditing] = useState<CartLine | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<Order | null>(null);
  const discount = Math.min(active.discount, subtotal);
  const change = (paid ?? 0) - total;
  const suggestions = useMemo(() => suggestPaid(total), [total]);
  const stockOf = useMemo(() => new Map(products.map((p) => [p.id, p.stock])), [products]);
  const hasBank = Boolean(shop.bankBin && shop.accountNo);
  const remainder = subtotal % 1000;

  async function finish() {
    if (payment === 'debt' && !customerId) return toast('Chọn khách ghi nợ');
    const items = active.lines.map((l) => ({
      productId: l.productId,
      name: l.unitName ? `${l.name} (${l.unitName})` : l.name,
      unitName: l.unitName,
      unitQty: l.unitQty,
      price: l.price,
      cost: l.cost,
      qty: l.qty,
    }));
    const order: Order = {
      id: active.id,
      createdAt: new Date().toISOString(),
      items,
      subtotal,
      discount,
      total,
      costTotal: items.every((i) => i.cost !== null) ? items.reduce((s, i) => s + (i.cost ?? 0) * i.qty, 0) : null,
      payment,
      customerId: payment === 'debt' ? customerId : null,
      customerName: payment === 'debt' ? (customers.find((c) => c.id === customerId)?.name ?? null) : null,
      paid: payment === 'cash' ? paid : null,
      note: null,
    };
    setBusy(true);
    try {
      await sync.recordOrder(order);
      cart.resetActive();
      setDone(order);
      setPaid(null);
      setCustomerId(null);
      setPayment('cash');
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page">
      <header className="top-bar">
        <div className="top-row">
          <h1>Giỏ hàng</h1>
          {active.lines.length > 0 && (
            <button className="link-btn" onClick={() => confirm(`Xoá hết giỏ “${active.name}”?`) && cart.closeCart(active.id)}>
              Xoá giỏ
            </button>
          )}
        </div>
        <div className="chip-row">
          {carts.map((c) => {
            const n = c.lines.reduce((s, l) => s + l.qty, 0);
            return (
              <button key={c.id} className={`chip-btn${c.id === active.id ? ' active' : ''}`} onClick={() => cart.switchCart(c.id)}>
                {c.name}
                {n > 0 && ` (${n})`}
              </button>
            );
          })}
          <button className="chip-btn ghost" onClick={cart.newCart}>
            <Icon name="plus" size={16} /> Khách mới
          </button>
        </div>
      </header>

      <main className="content cart-content">
        {active.lines.length === 0 ? (
          <div className="empty">
            <p>{carts.length > 1 ? `Giỏ “${active.name}” đang trống.` : 'Giỏ hàng đang trống.'}</p>
            <Link className="btn primary" to="/">
              <Icon name="box" /> Chọn sản phẩm
            </Link>
            {carts.length > 1 && (
              <button className="btn" onClick={() => cart.closeCart(active.id)}>
                Đóng giỏ này
              </button>
            )}
          </div>
        ) : (
          <>
            <ul className="cart-list">
              {active.lines.map((l) => {
                const stock = stockOf.get(l.productId);
                const over = stock !== null && stock !== undefined && l.qty * l.unitQty > stock;
                return (
                  <li key={l.key} className="cart-line">
                    <ProductImage src={l.imageUrl} alt={l.name} className="thumb" />
                    <div className="cart-info">
                      <div className="cart-name">
                        {l.name}
                        {l.unitName && <span className="unit-chip">{l.unitName}</span>}
                      </div>
                      <button className="price-edit" onClick={() => setEditing(l)}>
                        {formatMoney(l.price)}
                        {l.customPrice && <span className="muted"> (đã sửa)</span>} <Icon name="edit" size={14} />
                      </button>
                      <div className="cart-line-total">{formatMoney(l.price * l.qty)}</div>
                      {over && <div className="warn small">Kho chỉ còn {stock}</div>}
                    </div>
                    <div className="cart-controls">
                      <div className="stepper">
                        <button aria-label="Bớt" onClick={() => cart.setQty(l.key, l.qty - 1)}>
                          <Icon name="minus" size={18} />
                        </button>
                        <input
                          aria-label="Số lượng"
                          inputMode="numeric"
                          value={l.qty}
                          onFocus={(e) => e.target.select()}
                          onChange={(e) => {
                            const n = parseNumber(e.target.value);
                            if (n > 0) cart.setQty(l.key, n);
                          }}
                        />
                        <button aria-label="Thêm" onClick={() => cart.setQty(l.key, l.qty + 1)}>
                          <Icon name="plus" size={18} />
                        </button>
                      </div>
                      <button className="link-btn danger-text small" onClick={() => cart.removeLine(l.key)}>
                        Bỏ
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
            <Link to="/" className="btn add-more">
              <Icon name="plus" size={18} /> Thêm món
            </Link>

            <section className="checkout">
              <div className="total-row">
                <span>Tạm tính ({totalQty} món)</span>
                <span>{formatMoney(subtotal)}</span>
              </div>
              <div className="discount-row">
                <span>Giảm giá</span>
                <MoneyInput value={active.discount || null} onChange={(v) => cart.setDiscount(v ?? 0)} thousands={false} ariaLabel="Giảm giá" />
              </div>
              <div className="chips">
                {remainder > 0 && (
                  <button className="chip-btn" onClick={() => cart.setDiscount(remainder)}>
                    Bớt lẻ {formatNumber(remainder)}
                  </button>
                )}
                {[5, 10].map((pct) => (
                  <button key={pct} className="chip-btn" onClick={() => cart.setDiscount(Math.round((subtotal * pct) / 100 / 1000) * 1000)}>
                    −{pct}%
                  </button>
                ))}
                {active.discount > 0 && (
                  <button className="chip-btn" onClick={() => cart.setDiscount(0)}>
                    Bỏ giảm
                  </button>
                )}
              </div>
              <div className="total-row">
                <span>Tổng cộng</span>
                <strong className="total">{formatMoney(total)}</strong>
              </div>

              <div className="segmented" role="radiogroup" aria-label="Hình thức thanh toán">
                {(['cash', 'transfer', 'debt'] as Payment[]).map((p) => (
                  <button key={p} role="radio" aria-checked={payment === p} className={payment === p ? 'active' : ''} onClick={() => setPayment(p)}>
                    {PAYMENT_LABEL[p]}
                  </button>
                ))}
              </div>

              {payment === 'cash' && (
                <>
                  <label className="field">
                    <span>Khách đưa</span>
                    <MoneyInput value={paid} onChange={setPaid} thousands={false} placeholder="Nhập số tiền khách đưa" ariaLabel="Khách đưa" />
                  </label>
                  <div className="chips">
                    {suggestions.map((v) => (
                      <button key={v} className={`chip-btn${paid === v ? ' active' : ''}`} onClick={() => setPaid(v)}>
                        {formatNumber(v)}
                      </button>
                    ))}
                  </div>
                  {paid !== null && paid > 0 && (
                    <div className={`total-row change ${change < 0 ? 'neg' : ''}`}>
                      <span>{change < 0 ? 'Còn thiếu' : 'Tiền thối'}</span>
                      <strong>{formatMoney(Math.abs(change))}</strong>
                    </div>
                  )}
                </>
              )}

              {payment === 'transfer' &&
                (hasBank ? (
                  <div className="qr-box">
                    <QrCode value={vietQrPayload({ bin: shop.bankBin, accountNo: shop.accountNo, amount: total, info: `NS ${shortId(active.id)}` })} />
                    <div className="qr-amount">{formatMoney(total)}</div>
                    <div className="muted small">
                      {bankName(shop.bankBin)} · {shop.accountNo}
                      {shop.accountName && ` · ${shop.accountName.toUpperCase()}`}
                    </div>
                    <div className="muted small">Nội dung: NS {shortId(active.id)}</div>
                  </div>
                ) : (
                  <div className="alert info">
                    Chưa có tài khoản ngân hàng để tạo QR. <Link to="/cai-dat#bank">Vào Cài đặt để thêm</Link>
                  </div>
                ))}

              {payment === 'debt' && (
                <div className="field">
                  <span>Khách ghi nợ</span>
                  <CustomerPicker value={customerId} onChange={setCustomerId} />
                </div>
              )}

              <button className="btn primary big" disabled={busy || (payment === 'debt' && !customerId)} onClick={() => void finish()}>
                {busy ? 'Đang lưu…' : payment === 'debt' ? 'Ghi nợ & hoàn tất' : payment === 'transfer' ? 'Đã nhận chuyển khoản' : 'Hoàn tất đơn'}
              </button>
            </section>
          </>
        )}
      </main>

      {editing && (
        <PriceSheet
          line={editing}
          original={(() => {
            const p = products.find((x) => x.id === editing.productId);
            if (!p) return null;
            return editing.unitName ? (p.units.find((u) => u.name === editing.unitName)?.price ?? null) : p.price;
          })()}
          onClose={() => setEditing(null)}
          onSave={(price) => {
            cart.setPrice(editing.key, price);
            setEditing(null);
          }}
        />
      )}

      {done && <DoneSheet order={done} onClose={() => setDone(null)} />}
    </div>
  );
}

function PriceSheet({ line, original, onSave, onClose }: { line: CartLine; original: number | null; onSave: (p: number) => void; onClose: () => void }) {
  const [price, setPrice] = useState<number | null>(line.price);
  return (
    <Sheet title={`Sửa giá: ${line.name}`} onClose={onClose}>
      <div className="form">
        <p className="muted small">Chỉ áp dụng cho giỏ này, không đổi giá sản phẩm.</p>
        <MoneyInput value={price} onChange={setPrice} ariaLabel="Giá mới" big />
        <div className="row">
          {original !== null && original !== line.price ? (
            <button className="btn" onClick={() => onSave(original)}>
              Về giá gốc {formatNumber(original)}
            </button>
          ) : (
            <span />
          )}
          <button className="btn primary" onClick={() => onSave(price ?? 0)}>
            Áp dụng
          </button>
        </div>
      </div>
    </Sheet>
  );
}

function DoneSheet({ order, onClose }: { order: Order; onClose: () => void }) {
  const { shop } = useSettings();
  const toast = useToast();
  const [sharing, setSharing] = useState(false);
  const { online } = useSync();
  return (
    <Sheet title="Đã xong đơn" onClose={onClose}>
      <div className="done">
        <div className="done-total">{formatMoney(order.total)}</div>
        <div className="muted">
          {PAYMENT_LABEL[order.payment]}
          {order.customerName && ` · ${order.customerName}`}
        </div>
        {order.payment === 'cash' && order.paid ? <div className="done-change">Tiền thối: {formatMoney(Math.max(0, order.paid - order.total))}</div> : null}
        {!online && <div className="warn small">Đang mất mạng – đơn sẽ tự đồng bộ khi có mạng.</div>}
        <div className="stack">
          <button
            className="btn big"
            disabled={sharing}
            onClick={async () => {
              setSharing(true);
              try {
                const blob = await renderReceipt(order, shop);
                await shareOrDownload(blob, `hoadon-${shortId(order.id)}.png`, 'Hoá đơn');
              } catch (e) {
                if (!(e instanceof Error && e.message === 'Đã huỷ')) toast(e instanceof Error ? e.message : String(e));
              } finally {
                setSharing(false);
              }
            }}
          >
            <Icon name="share" /> Gửi hoá đơn (ảnh)
          </button>
          <button className="btn primary big" onClick={onClose}>
            Đơn mới
          </button>
        </div>
      </div>
    </Sheet>
  );
}
