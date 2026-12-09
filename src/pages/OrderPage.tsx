import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { backend } from '../data';
import { pendingOrders } from '../data/offline';
import type { Order } from '../data/types';
import { formatDateTime, formatMoney, shortId } from '../lib/format';
import { PAYMENT_LABEL, renderReceipt } from '../lib/receipt';
import { shareOrDownload } from '../lib/share';
import { useSettings } from '../state/settings';
import { useSync } from '../state/sync';
import { useToast } from '../state/toast';

export function OrderPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { shop } = useSettings();
  const sync = useSync();
  const toast = useToast();
  const [order, setOrder] = useState<Order | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!id) return;
    (async () => {
      try {
        const o = await backend.get('orders', id);
        setOrder(o ?? (await pendingOrders()).find((x) => x.id === id) ?? null);
      } catch {
        setOrder((await pendingOrders()).find((x) => x.id === id) ?? null);
      }
    })();
  }, [id]);

  return (
    <div className="page">
      <header className="top-bar">
        <div className="top-row">
          <button className="icon-btn" aria-label="Quay lại" onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/bao-cao'))}>
            <Icon name="back" />
          </button>
          <h1>Đơn {id ? shortId(id) : ''}</h1>
        </div>
      </header>
      <main className="content">
        {order === undefined && <p className="muted center">Đang tải…</p>}
        {order === null && <p className="muted center">Không tìm thấy đơn này.</p>}
        {order && (
          <>
            <section className="panel">
              <div className="muted">{formatDateTime(order.createdAt)}</div>
              <div className="muted">
                {PAYMENT_LABEL[order.payment]}
                {order.customerName && ` · ${order.customerName}`}
              </div>
              <ul className="order-items">
                {order.items.map((it, i) => (
                  <li key={i}>
                    <div className="grow">
                      <div>{it.name}</div>
                      <div className="muted small">
                        {it.qty} × {formatMoney(it.price)}
                      </div>
                    </div>
                    <strong>{formatMoney(it.qty * it.price)}</strong>
                  </li>
                ))}
              </ul>
              {order.discount > 0 && (
                <>
                  <div className="total-row">
                    <span>Tạm tính</span>
                    <span>{formatMoney(order.subtotal)}</span>
                  </div>
                  <div className="total-row">
                    <span>Giảm giá</span>
                    <span>−{formatMoney(order.discount)}</span>
                  </div>
                </>
              )}
              <div className="total-row">
                <span>Tổng cộng</span>
                <strong className="total">{formatMoney(order.total)}</strong>
              </div>
              {order.payment === 'cash' && order.paid ? (
                <div className="muted small">
                  Khách đưa {formatMoney(order.paid)} · thối {formatMoney(Math.max(0, order.paid - order.total))}
                </div>
              ) : null}
            </section>
            <div className="stack">
              <button
                className="btn big"
                onClick={async () => {
                  try {
                    await shareOrDownload(await renderReceipt(order, shop), `hoadon-${shortId(order.id)}.png`, 'Hoá đơn');
                  } catch (e) {
                    if (!(e instanceof Error && e.message === 'Đã huỷ')) toast(e instanceof Error ? e.message : String(e));
                  }
                }}
              >
                <Icon name="share" /> Gửi hoá đơn (ảnh)
              </button>
              <button
                className="btn danger big"
                disabled={busy}
                onClick={async () => {
                  if (!confirm('Xoá đơn này? Hàng trong đơn được cộng lại vào kho, khoản nợ của đơn (nếu có) cũng bị xoá.')) return;
                  setBusy(true);
                  try {
                    await sync.deleteOrder(order);
                    toast('Đã xoá đơn');
                    navigate(-1);
                  } catch (e) {
                    toast(e instanceof Error ? e.message : String(e));
                    setBusy(false);
                  }
                }}
              >
                <Icon name="trash" /> Xoá đơn
              </button>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
