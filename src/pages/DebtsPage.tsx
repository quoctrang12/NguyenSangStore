import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { Sheet } from '../components/Sheet';
import { formatMoney, normalizeText } from '../lib/format';
import { useDebts } from '../state/debts';
import { useToast } from '../state/toast';

export function DebtsPage() {
  const { customers, balances, totalDebt, loading, error, reload, addCustomer } = useDebts();
  const [q, setQ] = useState('');
  const [onlyOwing, setOnlyOwing] = useState(true);
  const [adding, setAdding] = useState(false);

  const list = useMemo(() => {
    const n = normalizeText(q);
    return customers
      .filter((c) => (!n || normalizeText(c.name).includes(n) || (c.phone ?? '').includes(q.trim())) && (!onlyOwing || (balances.get(c.id) ?? 0) !== 0))
      .sort((a, b) => (balances.get(b.id) ?? 0) - (balances.get(a.id) ?? 0));
  }, [customers, balances, q, onlyOwing]);

  const owingCount = customers.filter((c) => (balances.get(c.id) ?? 0) > 0).length;

  return (
    <div className="page">
      <header className="top-bar">
        <div className="top-row">
          <h1>Sổ nợ</h1>
          <button className="icon-btn" aria-label="Thêm khách" onClick={() => setAdding(true)}>
            <Icon name="plus" />
          </button>
        </div>
        <label className="search">
          <Icon name="search" size={20} />
          <input type="search" placeholder="Tìm tên hoặc số điện thoại…" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" />
        </label>
      </header>
      <main className="content">
        <section className="kpi-row">
          <div className="kpi">
            <span className="kpi-label">Tổng tiền khách nợ</span>
            <strong className="kpi-value danger-text">{formatMoney(totalDebt)}</strong>
          </div>
          <div className="kpi">
            <span className="kpi-label">Số khách đang nợ</span>
            <strong className="kpi-value">{owingCount}</strong>
          </div>
        </section>

        {error && (
          <div className="alert">
            {error}{' '}
            <button className="link-btn" onClick={() => void reload()}>
              Thử lại
            </button>
          </div>
        )}

        <div className="toolbar">
          <label className="check">
            <input type="checkbox" checked={onlyOwing} onChange={(e) => setOnlyOwing(e.target.checked)} />
            <span>Chỉ khách còn nợ</span>
          </label>
        </div>

        {loading && customers.length === 0 && <p className="muted center">Đang tải…</p>}
        {!loading && list.length === 0 && (
          <div className="empty">
            <p>{customers.length === 0 ? 'Chưa có khách nào trong sổ nợ.' : onlyOwing ? 'Không có khách nào đang nợ.' : 'Không tìm thấy khách.'}</p>
            <button className="btn primary" onClick={() => setAdding(true)}>
              <Icon name="plus" /> Thêm khách
            </button>
          </div>
        )}

        <ul className="rows">
          {list.map((c) => {
            const bal = balances.get(c.id) ?? 0;
            return (
              <li key={c.id}>
                <Link to={`/so-no/${c.id}`} className="row-link">
                  <div className="avatar">{c.name.trim().charAt(0).toUpperCase()}</div>
                  <div className="grow">
                    <div className="row-title">{c.name}</div>
                    {c.phone && <div className="muted small">{c.phone}</div>}
                  </div>
                  <strong className={bal > 0 ? 'danger-text' : bal < 0 ? 'ok' : 'muted'}>{bal < 0 ? `Dư ${formatMoney(-bal)}` : formatMoney(bal)}</strong>
                  <Icon name="next" size={18} />
                </Link>
              </li>
            );
          })}
        </ul>
      </main>

      {adding && <CustomerSheet onClose={() => setAdding(false)} onSave={async (v) => void (await addCustomer(v))} />}
    </div>
  );
}

export function CustomerSheet({
  initial,
  onSave,
  onClose,
}: {
  initial?: { name: string; phone: string | null; note: string | null };
  onSave: (v: { name: string; phone: string; note: string }) => Promise<void>;
  onClose: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? '');
  const [phone, setPhone] = useState(initial?.phone ?? '');
  const [note, setNote] = useState(initial?.note ?? '');
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  return (
    <Sheet title={initial ? 'Sửa thông tin khách' : 'Thêm khách'} onClose={onClose}>
      <form
        className="form"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!name.trim()) return;
          setBusy(true);
          try {
            await onSave({ name, phone, note });
            onClose();
          } catch (err) {
            toast(err instanceof Error ? err.message : String(err));
          } finally {
            setBusy(false);
          }
        }}
      >
        <label className="field">
          <span>Tên khách</span>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="VD: Cô Ba đầu hẻm" required autoFocus />
        </label>
        <label className="field">
          <span>Số điện thoại</span>
          <input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" placeholder="Không bắt buộc" />
        </label>
        <label className="field">
          <span>Ghi chú</span>
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Không bắt buộc" />
        </label>
        <button className="btn primary big" disabled={busy}>
          Lưu
        </button>
      </form>
    </Sheet>
  );
}
