import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { BarChart, type Bar } from '../components/BarChart';
import { Icon } from '../components/Icon';
import { ProductImage } from '../components/ProductImage';
import { backend } from '../data';
import { pendingOrders } from '../data/offline';
import type { Order } from '../data/types';
import { formatDay, formatMoney, formatTime } from '../lib/format';
import { PAYMENT_LABEL } from '../lib/receipt';
import { isLowStock, useProducts } from '../state/products';
import { useSettings } from '../state/settings';
import { useSync } from '../state/sync';

type RangeKey = 'today' | 'yesterday' | '7d' | '30d' | 'month' | 'lastMonth';
const RANGES: { key: RangeKey; label: string }[] = [
  { key: 'today', label: 'Hôm nay' },
  { key: 'yesterday', label: 'Hôm qua' },
  { key: '7d', label: '7 ngày' },
  { key: '30d', label: '30 ngày' },
  { key: 'month', label: 'Tháng này' },
  { key: 'lastMonth', label: 'Tháng trước' },
];

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

function rangeOf(key: RangeKey): { from: Date; to: Date } {
  const today = startOfDay(new Date());
  switch (key) {
    case 'today':
      return { from: today, to: addDays(today, 1) };
    case 'yesterday':
      return { from: addDays(today, -1), to: today };
    case '7d':
      return { from: addDays(today, -6), to: addDays(today, 1) };
    case '30d':
      return { from: addDays(today, -29), to: addDays(today, 1) };
    case 'month':
      return { from: new Date(today.getFullYear(), today.getMonth(), 1), to: addDays(today, 1) };
    case 'lastMonth':
      return { from: new Date(today.getFullYear(), today.getMonth() - 1, 1), to: new Date(today.getFullYear(), today.getMonth(), 1) };
  }
}

export function ReportPage() {
  const [range, setRange] = useState<RangeKey>('today');
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showTable, setShowTable] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const { products } = useProducts();
  const { shop } = useSettings();
  const { pending } = useSync();

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const { from, to } = rangeOf(range);
    try {
      const [rows, pend] = await Promise.all([backend.list('orders', { from: from.toISOString(), to: to.toISOString() }), backend.mode === 'cloud' ? pendingOrders() : []]);
      const ids = new Set(rows.map((o) => o.id));
      const extra = pend.filter((o) => !ids.has(o.id) && new Date(o.createdAt) >= from && new Date(o.createdAt) < to);
      setOrders([...rows, ...extra].sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [range]);

  useEffect(() => {
    void load();
  }, [load, pending]);

  const stats = useMemo(() => {
    let revenue = 0;
    let profit = 0;
    let missingCost = 0;
    const byPay = { cash: 0, transfer: 0, debt: 0 };
    const top = new Map<string, { name: string; qty: number; revenue: number; productId: string }>();
    for (const o of orders) {
      revenue += o.total;
      byPay[o.payment] += o.total;
      profit -= o.discount;
      for (const it of o.items) {
        if (it.cost === null) missingCost++;
        else profit += (it.price - it.cost) * it.qty;
        const t = top.get(it.productId) ?? { name: it.name.replace(/ \(.+\)$/, ''), qty: 0, revenue: 0, productId: it.productId };
        t.qty += it.qty * (it.unitQty || 1);
        t.revenue += it.price * it.qty;
        top.set(it.productId, t);
      }
    }
    return {
      revenue,
      profit,
      missingCost,
      count: orders.length,
      avg: orders.length ? Math.round(revenue / orders.length) : 0,
      byPay,
      top: [...top.values()].sort((a, b) => b.revenue - a.revenue).slice(0, 10),
    };
  }, [orders]);

  const bars: Bar[] = useMemo(() => {
    const { from, to } = rangeOf(range);
    const oneDay = to.getTime() - from.getTime() <= 86_400_000;
    if (oneDay) {
      const hours = Array.from({ length: 24 }, (_, h) => ({ label: `${h}h`, title: `${h}:00–${h + 1}:00`, value: 0, n: 0 }));
      for (const o of orders) {
        const h = new Date(o.createdAt).getHours();
        hours[h].value += o.total;
        hours[h].n++;
      }
      // Chỉ hiện từ giờ có đơn sớm nhất đến muộn nhất (tối thiểu 6h–22h)
      const used = hours.map((h, i) => (h.n ? i : -1)).filter((i) => i >= 0);
      const lo = Math.min(6, ...used);
      const hi = Math.max(21, ...used);
      return hours.slice(lo, hi + 1).map((h) => ({ label: h.label, title: h.title, value: h.value, sub: `${h.n} đơn` }));
    }
    const days: (Bar & { n: number })[] = [];
    for (let d = new Date(from); d < to; d = addDays(d, 1)) days.push({ label: formatDay(d), title: `Ngày ${formatDay(d)}`, value: 0, n: 0 });
    for (const o of orders) {
      const idx = Math.floor((startOfDay(new Date(o.createdAt)).getTime() - from.getTime()) / 86_400_000);
      if (days[idx]) {
        days[idx].value += o.total;
        days[idx].n++;
      }
    }
    return days.map((d) => ({ ...d, label: d.label.slice(0, 5), sub: `${d.n} đơn` }));
  }, [orders, range]);

  const low = useMemo(
    () => products.filter((p) => isLowStock(p, shop.lowStockDefault)).sort((a, b) => (a.stock ?? 0) - (b.stock ?? 0)),
    [products, shop.lowStockDefault],
  );

  const shown = showAll ? orders : orders.slice(0, 30);

  return (
    <div className="page">
      <header className="top-bar">
        <div className="top-row">
          <h1>Báo cáo</h1>
          <button className="icon-btn" aria-label="Tải lại" onClick={() => void load()}>
            <Icon name="refresh" />
          </button>
        </div>
        <div className="chip-row">
          {RANGES.map((r) => (
            <button key={r.key} className={`chip-btn${range === r.key ? ' active' : ''}`} onClick={() => setRange(r.key)}>
              {r.label}
            </button>
          ))}
        </div>
      </header>

      <main className="content">
        {error && <div className="alert">{error}</div>}

        <section className="kpi-grid">
          <div className="kpi">
            <span className="kpi-label">Doanh thu</span>
            <strong className="kpi-value">{formatMoney(stats.revenue)}</strong>
          </div>
          <div className="kpi">
            <span className="kpi-label">Tiền lãi</span>
            <strong className="kpi-value ok">{formatMoney(stats.profit)}</strong>
            {stats.missingCost > 0 && <span className="kpi-note">Chưa tính {stats.missingCost} món thiếu giá nhập</span>}
          </div>
          <div className="kpi">
            <span className="kpi-label">Số đơn</span>
            <strong className="kpi-value">{stats.count}</strong>
          </div>
          <div className="kpi">
            <span className="kpi-label">Trung bình / đơn</span>
            <strong className="kpi-value">{formatMoney(stats.avg)}</strong>
          </div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <h2>Doanh thu theo {bars.length && bars[0].label.endsWith('h') ? 'giờ' : 'ngày'}</h2>
            <button className="link-btn small" onClick={() => setShowTable(!showTable)}>
              {showTable ? 'Xem biểu đồ' : 'Xem bảng'}
            </button>
          </div>
          {loading ? (
            <p className="muted center">Đang tải…</p>
          ) : showTable ? (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Thời gian</th>
                  <th>Số đơn</th>
                  <th>Doanh thu</th>
                </tr>
              </thead>
              <tbody>
                {bars
                  .filter((b) => b.value > 0)
                  .map((b) => (
                    <tr key={b.title}>
                      <td>{b.title}</td>
                      <td>{b.sub?.replace(' đơn', '')}</td>
                      <td>{formatMoney(b.value)}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          ) : (
            <BarChart bars={bars} ariaLabel={`Biểu đồ doanh thu, tổng ${formatMoney(stats.revenue)}`} />
          )}
          <div className="pay-split">
            {(['cash', 'debt', 'transfer'] as const).filter((k) => k !== 'transfer' || stats.byPay.transfer > 0).map((k) => (
              <div key={k}>
                <span className="muted small">{PAYMENT_LABEL[k]}</span>
                <strong>{formatMoney(stats.byPay[k])}</strong>
              </div>
            ))}
          </div>
        </section>

        {stats.top.length > 0 && (
          <section className="panel">
            <h2>Bán chạy</h2>
            <ol className="top-list">
              {stats.top.map((t, i) => (
                <li key={t.productId}>
                  <span className="rank">{i + 1}</span>
                  <span className="grow">{t.name}</span>
                  <span className="muted small">{t.qty} đv</span>
                  <strong>{formatMoney(t.revenue)}</strong>
                </li>
              ))}
            </ol>
          </section>
        )}

        {low.length > 0 && (
          <section className="panel">
            <h2>
              <Icon name="alert" size={18} /> Cần nhập hàng ({low.length})
            </h2>
            <ul className="rows">
              {low.map((p) => (
                <li key={p.id}>
                  <Link to={`/sua/${p.id}`} className="row-link">
                    <ProductImage src={p.imageUrl} alt={p.name} className="thumb small-thumb" />
                    <span className="grow">{p.name}</span>
                    <span className={`stock-tag ${(p.stock ?? 0) <= 0 ? 'out' : 'low'}`}>{(p.stock ?? 0) <= 0 ? 'Hết hàng' : `Còn ${p.stock}`}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="panel">
          <h2>Đơn hàng ({orders.length})</h2>
          {!loading && orders.length === 0 && <p className="muted">Chưa có đơn nào trong khoảng thời gian này.</p>}
          <ul className="rows">
            {shown.map((o) => (
              <li key={o.id}>
                <Link to={`/don/${o.id}`} className="row-link">
                  <div className="grow">
                    <div className="row-title">
                      {formatTime(o.createdAt)}
                      {range !== 'today' && range !== 'yesterday' && <span className="muted"> · {formatDay(new Date(o.createdAt))}</span>}
                      {' · '}
                      {o.items.reduce((s, i) => s + i.qty, 0)} món
                    </div>
                    <div className="muted small">
                      {PAYMENT_LABEL[o.payment]}
                      {o.customerName && ` · ${o.customerName}`}
                    </div>
                  </div>
                  <strong>{formatMoney(o.total)}</strong>
                  <Icon name="next" size={18} />
                </Link>
              </li>
            ))}
          </ul>
          {orders.length > shown.length && (
            <button className="btn" onClick={() => setShowAll(true)}>
              Xem thêm {orders.length - shown.length} đơn
            </button>
          )}
        </section>
      </main>
    </div>
  );
}
