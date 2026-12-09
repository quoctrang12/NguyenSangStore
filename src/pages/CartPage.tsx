import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { ProductImage } from '../components/ProductImage';
import { formatMoney, formatNumber, parseNumber } from '../lib/format';
import { useCart } from '../state/cart';
import { useToast } from '../state/toast';

const NOTES = [1000, 2000, 5000, 10000, 20000, 50000, 100000, 200000, 500000];

/** Gợi ý số tiền khách hay đưa: làm tròn lên theo các mệnh giá */
function suggestPaid(total: number): number[] {
  if (total <= 0) return [];
  const set = new Set<number>([total]);
  for (const n of NOTES) {
    if (n < 5000) continue;
    set.add(Math.ceil(total / n) * n);
  }
  return [...set].filter((v) => v >= total).sort((a, b) => a - b).slice(0, 5);
}

export function CartPage() {
  const { lines, totalQty, totalAmount, setQty, removeLine, clear } = useCart();
  const toast = useToast();
  const [paidText, setPaidText] = useState('');
  const paid = parseNumber(paidText);
  const change = paid - totalAmount;
  const suggestions = useMemo(() => suggestPaid(totalAmount), [totalAmount]);

  function finish() {
    clear();
    setPaidText('');
    toast('Đã xong đơn, giỏ hàng trống');
  }

  return (
    <div className="page">
      <header className="top-bar">
        <div className="top-row">
          <h1>Giỏ hàng</h1>
          {lines.length > 0 && (
            <button className="link-btn" onClick={() => confirm('Xoá hết giỏ hàng?') && finish()}>
              Xoá hết
            </button>
          )}
        </div>
      </header>

      <main className="content cart-content">
        {lines.length === 0 ? (
          <div className="empty">
            <p>Giỏ hàng đang trống.</p>
            <Link className="btn primary" to="/">
              <Icon name="box" /> Chọn sản phẩm
            </Link>
          </div>
        ) : (
          <>
            <ul className="cart-list">
              {lines.map((l) => (
                <li key={l.productId} className="cart-line">
                  <ProductImage src={l.imageUrl} alt={l.name} className="thumb" />
                  <div className="cart-info">
                    <div className="cart-name">{l.name}</div>
                    <div className="muted small">{formatMoney(l.price)}</div>
                    <div className="cart-line-total">{formatMoney(l.price * l.qty)}</div>
                  </div>
                  <div className="cart-controls">
                    <div className="stepper">
                      <button aria-label="Bớt" onClick={() => setQty(l.productId, l.qty - 1)}>
                        <Icon name="minus" size={18} />
                      </button>
                      <input
                        aria-label="Số lượng"
                        inputMode="numeric"
                        value={l.qty}
                        onFocus={(e) => e.target.select()}
                        onChange={(e) => {
                          const n = parseNumber(e.target.value);
                          if (n > 0) setQty(l.productId, n);
                        }}
                      />
                      <button aria-label="Thêm" onClick={() => setQty(l.productId, l.qty + 1)}>
                        <Icon name="plus" size={18} />
                      </button>
                    </div>
                    <button className="link-btn danger-text small" onClick={() => removeLine(l.productId)}>
                      Bỏ
                    </button>
                  </div>
                </li>
              ))}
            </ul>

            <section className="checkout">
              <div className="total-row">
                <span>Tổng ({totalQty} món)</span>
                <strong className="total">{formatMoney(totalAmount)}</strong>
              </div>

              <label className="field">
                <span>Khách đưa</span>
                <input
                  value={paidText}
                  onChange={(e) => setPaidText(formatNumber(parseNumber(e.target.value)))}
                  inputMode="numeric"
                  placeholder="Nhập số tiền khách đưa"
                  autoComplete="off"
                />
              </label>
              <div className="chips">
                {suggestions.map((v) => (
                  <button key={v} className={`chip-btn${paid === v ? ' active' : ''}`} onClick={() => setPaidText(formatNumber(v))}>
                    {formatNumber(v)}
                  </button>
                ))}
              </div>

              {paid > 0 && (
                <div className={`total-row change ${change < 0 ? 'neg' : ''}`}>
                  <span>{change < 0 ? 'Còn thiếu' : 'Tiền thối'}</span>
                  <strong>{formatMoney(Math.abs(change))}</strong>
                </div>
              )}

              <button className="btn primary big" onClick={finish}>
                Xong – Đơn mới
              </button>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
