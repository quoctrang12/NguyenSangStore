import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { MoneyInput } from '../components/MoneyInput';
import { Sheet } from '../components/Sheet';
import { formatDateTime, formatMoney } from '../lib/format';
import { useDebts } from '../state/debts';
import { useToast } from '../state/toast';
import { CustomerSheet } from './DebtsPage';

export function CustomerPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { customers, entries, balances, loading, addEntry, removeEntry, updateCustomer, removeCustomer } = useDebts();
  const c = customers.find((x) => x.id === id);
  const [mode, setMode] = useState<'pay' | 'debt' | null>(null);
  const [editing, setEditing] = useState(false);

  if (!c)
    return (
      <div className="page">
        <Header title="Khách hàng" />
        <main className="content">
          <p className="muted center">{loading ? 'Đang tải…' : 'Không tìm thấy khách này.'}</p>
        </main>
      </div>
    );

  const bal = balances.get(c.id) ?? 0;
  const history = entries.filter((e) => e.customerId === c.id);

  return (
    <div className="page">
      <Header title={c.name} onEdit={() => setEditing(true)} />
      <main className="content">
        <section className="panel center-text">
          <div className="muted">{bal < 0 ? 'Khách đang trả dư' : 'Đang nợ'}</div>
          <div className={`hero-num ${bal > 0 ? 'danger-text' : 'ok'}`}>{formatMoney(Math.abs(bal))}</div>
          {c.phone && (
            <a className="btn small" href={`tel:${c.phone.replace(/\s/g, '')}`}>
              <Icon name="phone" size={16} /> {c.phone}
            </a>
          )}
          {c.note && <p className="muted small">{c.note}</p>}
          <div className="row">
            <button className="btn primary big" onClick={() => setMode('pay')}>
              Khách trả tiền
            </button>
            <button className="btn big" onClick={() => setMode('debt')}>
              Ghi thêm nợ
            </button>
          </div>
        </section>

        <h2 className="section-title">Lịch sử</h2>
        {history.length === 0 && <p className="muted">Chưa có ghi chép.</p>}
        <ul className="rows">
          {history.map((e) => (
            <li key={e.id} className="entry">
              <div className="grow">
                <div className="row-title">
                  {e.amount >= 0 ? 'Ghi nợ' : 'Khách trả'}
                  {e.note && <span className="muted"> · {e.note}</span>}
                </div>
                <div className="muted small">
                  {formatDateTime(e.createdAt)}
                  {e.orderId && (
                    <>
                      {' · '}
                      <Link to={`/don/${e.orderId}`}>Xem đơn</Link>
                    </>
                  )}
                </div>
              </div>
              <strong className={e.amount >= 0 ? 'danger-text' : 'ok'}>
                {e.amount >= 0 ? '+' : '−'}
                {formatMoney(Math.abs(e.amount))}
              </strong>
              {!e.orderId && (
                <button
                  className="icon-btn small"
                  aria-label="Xoá dòng này"
                  onClick={async () => {
                    if (!confirm('Xoá dòng ghi chép này?')) return;
                    try {
                      await removeEntry(e.id);
                    } catch (err) {
                      toast(err instanceof Error ? err.message : String(err));
                    }
                  }}
                >
                  <Icon name="trash" size={16} />
                </button>
              )}
            </li>
          ))}
        </ul>

        <button
          className="btn danger big"
          onClick={async () => {
            if (!confirm(`Xoá khách “${c.name}” và toàn bộ lịch sử nợ?`)) return;
            try {
              await removeCustomer(c.id);
              navigate('/so-no', { replace: true });
            } catch (err) {
              toast(err instanceof Error ? err.message : String(err));
            }
          }}
        >
          <Icon name="trash" /> Xoá khách
        </button>
      </main>

      {mode && (
        <EntrySheet
          mode={mode}
          balance={bal}
          onClose={() => setMode(null)}
          onSave={async (amount, note) => {
            await addEntry(c.id, mode === 'pay' ? -amount : amount, note || (mode === 'pay' ? 'Trả tiền' : null));
            toast(mode === 'pay' ? `Đã ghi nhận trả ${formatMoney(amount)}` : `Đã ghi nợ ${formatMoney(amount)}`);
          }}
        />
      )}
      {editing && (
        <CustomerSheet
          initial={c}
          onClose={() => setEditing(false)}
          onSave={(v) => updateCustomer(c.id, { name: v.name.trim(), phone: v.phone.trim() || null, note: v.note.trim() || null })}
        />
      )}
    </div>
  );
}

function EntrySheet({ mode, balance, onSave, onClose }: { mode: 'pay' | 'debt'; balance: number; onSave: (amount: number, note: string) => Promise<void>; onClose: () => void }) {
  const [amount, setAmount] = useState<number | null>(mode === 'pay' && balance > 0 ? balance : null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  return (
    <Sheet title={mode === 'pay' ? 'Khách trả tiền' : 'Ghi thêm nợ'} onClose={onClose}>
      <form
        className="form"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!amount) return;
          setBusy(true);
          try {
            await onSave(amount, note.trim());
            onClose();
          } catch (err) {
            toast(err instanceof Error ? err.message : String(err));
          } finally {
            setBusy(false);
          }
        }}
      >
        <label className="field">
          <span>Số tiền</span>
          <MoneyInput value={amount} onChange={setAmount} ariaLabel="Số tiền" big />
        </label>
        {mode === 'pay' && balance > 0 && amount !== balance && (
          <button type="button" className="chip-btn" onClick={() => setAmount(balance)}>
            Trả hết {formatMoney(balance)}
          </button>
        )}
        <label className="field">
          <span>Ghi chú</span>
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder={mode === 'pay' ? 'Trả tiền' : 'VD: mượn tiền, gạo…'} />
        </label>
        <button className="btn primary big" disabled={busy || !amount}>
          Lưu
        </button>
      </form>
    </Sheet>
  );
}

function Header({ title, onEdit }: { title: string; onEdit?: () => void }) {
  const navigate = useNavigate();
  return (
    <header className="top-bar">
      <div className="top-row">
        <button className="icon-btn" aria-label="Quay lại" onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/so-no'))}>
          <Icon name="back" />
        </button>
        <h1>{title}</h1>
        {onEdit && (
          <button className="icon-btn" aria-label="Sửa thông tin" onClick={onEdit}>
            <Icon name="edit" />
          </button>
        )}
      </div>
    </header>
  );
}
