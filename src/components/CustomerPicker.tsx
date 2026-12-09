import { useMemo, useState } from 'react';
import { formatMoney, normalizeText } from '../lib/format';
import { useDebts } from '../state/debts';
import { Icon } from './Icon';

/** Chọn khách để ghi nợ, hoặc tạo khách mới ngay tại chỗ */
export function CustomerPicker({ value, onChange }: { value: string | null; onChange: (id: string | null) => void }) {
  const { customers, balances, addCustomer } = useDebts();
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [phone, setPhone] = useState('');
  const selected = customers.find((c) => c.id === value);

  const filtered = useMemo(() => {
    const n = normalizeText(q);
    return customers.filter((c) => !n || normalizeText(c.name).includes(n) || (c.phone ?? '').includes(q.trim())).slice(0, 8);
  }, [customers, q]);

  if (selected)
    return (
      <div className="picked">
        <div>
          <strong>{selected.name}</strong>
          <div className="muted small">Đang nợ: {formatMoney(balances.get(selected.id) ?? 0)}</div>
        </div>
        <button className="btn small" onClick={() => onChange(null)}>
          Đổi
        </button>
      </div>
    );

  const exact = customers.some((c) => normalizeText(c.name) === normalizeText(q));

  return (
    <div className="picker">
      <input placeholder="Tìm hoặc nhập tên khách…" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" />
      <ul className="picker-list">
        {filtered.map((c) => (
          <li key={c.id}>
            <button onClick={() => onChange(c.id)}>
              <span>{c.name}</span>
              <span className="muted small">{formatMoney(balances.get(c.id) ?? 0)}</span>
            </button>
          </li>
        ))}
      </ul>
      {q.trim() && !exact && (
        <div className="new-customer">
          <input placeholder="Số điện thoại (không bắt buộc)" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
          <button
            className="btn"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                const c = await addCustomer({ name: q, phone });
                onChange(c.id);
              } catch (e) {
                alert(e instanceof Error ? e.message : String(e));
              } finally {
                setBusy(false);
              }
            }}
          >
            <Icon name="plus" size={18} /> Thêm khách “{q.trim()}”
          </button>
        </div>
      )}
    </div>
  );
}
