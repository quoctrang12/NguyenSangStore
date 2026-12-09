import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useLocation } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { QrCode } from '../components/QrCode';
import { Sheet } from '../components/Sheet';
import { backend } from '../data';
import { DEFAULT_SETTINGS, type ShopSettings } from '../data/types';
import { BANKS, bankName } from '../lib/banks';
import { backupBlob, backupFileName, buildBackup, dataUrlToBlob, getLastBackup, markBackedUp, readBackupFile, type BackupFile } from '../lib/backup';
import { parseProductFile, productsCsv, templateCsv, type ImportRow } from '../lib/excel';
import { formatDateTime, normalizeText } from '../lib/format';
import type { FontScale, Theme } from '../lib/prefs';
import { shareOrDownload } from '../lib/share';
import { playSound } from '../lib/sound';
import { supabase } from '../lib/supabase';
import { vietQrPayload } from '../lib/vietqr';
import { useDebts } from '../state/debts';
import { useProducts } from '../state/products';
import { useSettings } from '../state/settings';
import { useSync } from '../state/sync';
import { useToast } from '../state/toast';

const DAY = 24 * 60 * 60 * 1000;
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));

export function SettingsPage() {
  const { hash } = useLocation();
  useEffect(() => {
    if (hash) setTimeout(() => document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: 'smooth' }), 100);
  }, [hash]);

  return (
    <div className="page">
      <header className="top-bar">
        <div className="top-row">
          <h1>Cài đặt</h1>
        </div>
      </header>
      <main className="content">
        <ShopPanel />
        <BankPanel />
        <DisplayPanel />
        <ExcelPanel />
        <DataPanel />
        {supabase && <PhonesPanel />}
        {supabase && <AccountPanel />}
      </main>
    </div>
  );
}

function ShopPanel() {
  const { shop, saveShop } = useSettings();
  const toast = useToast();
  const [form, setForm] = useState(shop);
  const [busy, setBusy] = useState(false);
  useEffect(() => setForm(shop), [shop]);
  const set = (k: keyof ShopSettings) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: k === 'lowStockDefault' ? Number(e.target.value.replace(/\D/g, '')) || 0 : e.target.value });

  return (
    <section className="panel">
      <h2>Cửa hàng</h2>
      <form
        className="form"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            await saveShop({ storeName: form.storeName.trim() || DEFAULT_SETTINGS.storeName, address: form.address.trim(), phone: form.phone.trim(), lowStockDefault: form.lowStockDefault });
            toast('Đã lưu');
          } catch (err) {
            toast(errMsg(err));
          } finally {
            setBusy(false);
          }
        }}
      >
        <label className="field">
          <span>Tên tiệm (hiện trên đầu trang & hoá đơn)</span>
          <input value={form.storeName} onChange={set('storeName')} />
        </label>
        <label className="field">
          <span>Địa chỉ (in trên hoá đơn)</span>
          <input value={form.address} onChange={set('address')} placeholder="Không bắt buộc" />
        </label>
        <label className="field">
          <span>Số điện thoại tiệm</span>
          <input value={form.phone} onChange={set('phone')} inputMode="tel" placeholder="Không bắt buộc" />
        </label>
        <label className="field">
          <span>Mặc định báo “sắp hết” khi tồn kho ≤</span>
          <input value={form.lowStockDefault} onChange={set('lowStockDefault')} inputMode="numeric" />
        </label>
        <button className="btn primary" disabled={busy}>
          Lưu
        </button>
      </form>
    </section>
  );
}

function BankPanel() {
  const { shop, saveShop } = useSettings();
  const toast = useToast();
  const known = BANKS.some((b) => b.bin === shop.bankBin);
  const [bin, setBin] = useState(shop.bankBin);
  const [other, setOther] = useState(!known && Boolean(shop.bankBin));
  const [accountNo, setAccountNo] = useState(shop.accountNo);
  const [accountName, setAccountName] = useState(shop.accountName);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setBin(shop.bankBin);
    setAccountNo(shop.accountNo);
    setAccountName(shop.accountName);
  }, [shop.bankBin, shop.accountNo, shop.accountName]);

  return (
    <section className="panel" id="bank">
      <h2>Chuyển khoản (mã QR)</h2>
      <p className="muted small">Khi khách chọn chuyển khoản, app hiện mã QR có sẵn số tiền – khách quét bằng app ngân hàng bất kỳ.</p>
      <form
        className="form"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            await saveShop({ bankBin: bin.trim(), accountNo: accountNo.replace(/\s/g, ''), accountName: accountName.trim() });
            toast('Đã lưu tài khoản');
          } catch (err) {
            toast(errMsg(err));
          } finally {
            setBusy(false);
          }
        }}
      >
        <label className="field">
          <span>Ngân hàng</span>
          <select
            value={other ? '__other' : bin}
            onChange={(e) => {
              if (e.target.value === '__other') {
                setOther(true);
                setBin('');
              } else {
                setOther(false);
                setBin(e.target.value);
              }
            }}
          >
            <option value="">— Chọn ngân hàng —</option>
            {BANKS.map((b) => (
              <option key={b.bin} value={b.bin}>
                {b.name}
              </option>
            ))}
            <option value="__other">Ngân hàng khác (nhập mã BIN)</option>
          </select>
        </label>
        {other && (
          <label className="field">
            <span>Mã BIN ngân hàng (6 số)</span>
            <input value={bin} onChange={(e) => setBin(e.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" />
          </label>
        )}
        <label className="field">
          <span>Số tài khoản</span>
          <input value={accountNo} onChange={(e) => setAccountNo(e.target.value.replace(/[^\dA-Za-z]/g, ''))} inputMode="numeric" autoComplete="off" />
        </label>
        <label className="field">
          <span>Tên chủ tài khoản</span>
          <input value={accountName} onChange={(e) => setAccountName(e.target.value)} placeholder="NGUYEN VAN A" autoComplete="off" />
        </label>
        {bin.length === 6 && accountNo.length >= 6 && (
          <div className="qr-box">
            <QrCode value={vietQrPayload({ bin, accountNo })} size={180} />
            <span className="muted small">
              Mã thử (không có số tiền): {bankName(bin)} · {accountNo}. Hãy quét thử bằng app ngân hàng để kiểm tra đúng tên.
            </span>
          </div>
        )}
        <button className="btn primary" disabled={busy}>
          Lưu tài khoản
        </button>
      </form>
    </section>
  );
}

function DisplayPanel() {
  const { prefs, setPrefs } = useSettings();
  const fonts: { v: FontScale; l: string }[] = [
    { v: 'normal', l: 'Vừa' },
    { v: 'large', l: 'Lớn' },
    { v: 'xlarge', l: 'Rất lớn' },
  ];
  const themes: { v: Theme; l: string }[] = [
    { v: 'auto', l: 'Theo máy' },
    { v: 'light', l: 'Sáng' },
    { v: 'dark', l: 'Tối' },
  ];
  return (
    <section className="panel">
      <h2>Hiển thị</h2>
      <div className="field">
        <span>Cỡ chữ</span>
        <div className="segmented">
          {fonts.map((f) => (
            <button key={f.v} className={prefs.fontScale === f.v ? 'active' : ''} onClick={() => setPrefs({ fontScale: f.v })}>
              {f.l}
            </button>
          ))}
        </div>
      </div>
      <div className="field">
        <span>Giao diện</span>
        <div className="segmented">
          {themes.map((t) => (
            <button key={t.v} className={prefs.theme === t.v ? 'active' : ''} onClick={() => setPrefs({ theme: t.v })}>
              {t.l}
            </button>
          ))}
        </div>
      </div>
      <div className="field">
        <span>Tiếng bíp khi quét mã vạch</span>
        <div className="segmented">
          <button
            className={prefs.sound ? 'active' : ''}
            onClick={() => {
              setPrefs({ sound: true });
              playSound('ok');
            }}
          >
            Bật
          </button>
          <button className={!prefs.sound ? 'active' : ''} onClick={() => setPrefs({ sound: false })}>
            Tắt
          </button>
        </div>
      </div>
    </section>
  );
}

function ExcelPanel() {
  const { products, importRows } = useProducts();
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<{ rows: ImportRow[]; errors: string[]; fresh: number; existing: number } | null>(null);
  const [progress, setProgress] = useState<string | null>(null);

  async function onFile(file: File | undefined) {
    if (!file) return;
    try {
      const { rows, errors } = await parseProductFile(file);
      const names = new Set(products.map((p) => normalizeText(p.name)));
      const codes = new Set(products.map((p) => p.barcode).filter(Boolean));
      const existing = rows.filter((r) => (r.barcode && codes.has(r.barcode)) || names.has(normalizeText(r.name))).length;
      setPreview({ rows, errors, existing, fresh: rows.length - existing });
    } catch (e) {
      toast(errMsg(e));
    } finally {
      if (input.current) input.current.value = '';
    }
  }

  return (
    <section className="panel" id="excel">
      <h2>Nhập / xuất Excel</h2>
      <p className="muted small">
        File Excel (.xlsx) hoặc CSV, dòng đầu là tiêu đề: <b>Tên sản phẩm, Giá bán</b>, và tuỳ chọn Giá nhập, Nhóm hàng, Mã vạch, Tồn kho, Đơn vị. Sản phẩm đã có (trùng tên hoặc mã vạch) sẽ
        được cập nhật.
      </p>
      <div className="stack">
        <button className="btn primary" onClick={() => input.current?.click()}>
          Nhập từ file Excel / CSV
        </button>
        <div className="row">
          <button className="btn" onClick={() => void shareOrDownload(templateCsv(), 'mau-nhap-san-pham.csv', 'File mẫu').catch(() => {})}>
            Tải file mẫu
          </button>
          <button className="btn" disabled={!products.length} onClick={() => void shareOrDownload(productsCsv(products), 'danh-sach-san-pham.csv', 'Danh sách sản phẩm').catch(() => {})}>
            Xuất danh sách
          </button>
        </div>
      </div>
      <input ref={input} type="file" accept=".xlsx,.csv,.tsv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden onChange={(e) => void onFile(e.target.files?.[0])} />

      {preview && (
        <Sheet title="Nhập sản phẩm" onClose={() => !progress && setPreview(null)}>
          <div className="form">
            <p>
              Đọc được <b>{preview.rows.length}</b> sản phẩm: <b>{preview.fresh}</b> mới, <b>{preview.existing}</b> cập nhật.
            </p>
            {preview.errors.length > 0 && (
              <div className="alert">
                {preview.errors.slice(0, 5).map((e) => (
                  <div key={e}>{e}</div>
                ))}
                {preview.errors.length > 5 && <div>… và {preview.errors.length - 5} lỗi khác</div>}
              </div>
            )}
            <ul className="rows compact">
              {preview.rows.slice(0, 8).map((r) => (
                <li key={r.line}>
                  {r.name} {r.price !== undefined && <span className="muted">· {r.price.toLocaleString('vi-VN')}đ</span>}
                </li>
              ))}
              {preview.rows.length > 8 && <li className="muted">… và {preview.rows.length - 8} sản phẩm khác</li>}
            </ul>
            {progress && <p className="ok">{progress}</p>}
            <button
              className="btn primary big"
              disabled={Boolean(progress) || preview.rows.length === 0}
              onClick={async () => {
                try {
                  const r = await importRows(preview.rows, (d) => setProgress(`Đang nhập ${d}/${preview.rows.length}…`));
                  toast(`Đã thêm ${r.created}, cập nhật ${r.updated} sản phẩm`);
                  setPreview(null);
                } catch (e) {
                  toast(errMsg(e));
                } finally {
                  setProgress(null);
                }
              }}
            >
              Nhập {preview.rows.length} sản phẩm
            </button>
          </div>
        </Sheet>
      )}
    </section>
  );
}

function DataPanel() {
  const { products, create, reload } = useProducts();
  const debts = useDebts();
  const { shop, saveShop } = useSettings();
  const { pending, syncing, syncNow, online } = useSync();
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [lastBackup, setLastBackup] = useState(getLastBackup);
  const fileInput = useRef<HTMLInputElement>(null);

  const daysSince = lastBackup ? Math.floor((Date.now() - new Date(lastBackup).getTime()) / DAY) : null;
  const needBackup = products.length > 0 && (daysSince === null || daysSince >= 7);

  async function onExport() {
    setBusy(true);
    setError(null);
    try {
      setStatus('Đang tải đơn hàng…');
      const orders = await backend.list('orders');
      const backup = await buildBackup({ products, orders, customers: debts.customers, debts: debts.entries, settings: shop }, (n) => setStatus(`Đang gom ảnh ${n}/${products.length}…`));
      setStatus('Đang lưu file…');
      await shareOrDownload(backupBlob(backup), backupFileName(backup), 'Sao lưu Tạp hoá');
      markBackedUp();
      setLastBackup(getLastBackup());
      setStatus(`Đã sao lưu ${backup.products.length} sản phẩm, ${orders.length} đơn, ${debts.customers.length} khách.`);
    } catch (e) {
      setStatus(null);
      if (errMsg(e) !== 'Đã huỷ') setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  async function restore(b: BackupFile) {
    const names = new Set(products.map((p) => normalizeText(p.name)));
    const ids = new Set(products.map((p) => p.id));
    let added = 0;
    let skipped = 0;
    for (const [i, item] of b.products.entries()) {
      setStatus(`Đang nhập sản phẩm ${i + 1}/${b.products.length}…`);
      const key = normalizeText(item.name ?? '');
      if (!key || names.has(key) || (item.id && ids.has(item.id))) {
        skipped++;
        continue;
      }
      await create(
        {
          name: item.name,
          price: Number(item.price) || 0,
          barcode: item.barcode ?? null,
          category: item.category ?? null,
          cost: item.cost ?? null,
          stock: item.stock ?? null,
          lowStock: item.lowStock ?? null,
          unit: item.unit ?? null,
          units: item.units ?? [],
          image: item.image ? await dataUrlToBlob(item.image) : undefined,
        },
        item.id,
      );
      names.add(key);
      added++;
    }
    let extra = 0;
    const customerIds = new Set(debts.customers.map((c) => c.id));
    for (const c of b.customers ?? []) if (!customerIds.has(c.id)) (await backend.insert('customers', c), extra++);
    const entryIds = new Set(debts.entries.map((e) => e.id));
    for (const d of b.debts ?? []) if (!entryIds.has(d.id)) (await backend.insert('debts', d), extra++);
    if (b.orders?.length) {
      setStatus('Đang nhập đơn hàng…');
      const orderIds = new Set((await backend.list('orders')).map((o) => o.id));
      for (const o of b.orders) if (!orderIds.has(o.id)) (await backend.insert('orders', o), extra++);
    }
    if (b.settings && !shop.accountNo) await saveShop({ ...b.settings });
    await Promise.all([reload(true), debts.reload()]);
    return { added, skipped, extra };
  }

  async function onImport(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const b = await readBackupFile(file);
      const date = new Date(b.exportedAt).toLocaleString('vi-VN');
      const more = b.version === 2 ? `, ${b.orders?.length ?? 0} đơn, ${b.customers?.length ?? 0} khách` : '';
      if (!confirm(`Khôi phục bản sao lưu ngày ${date} (${b.products.length} sản phẩm${more})?\nDữ liệu đã có sẽ được giữ nguyên, chỉ thêm phần còn thiếu.`)) {
        setStatus(null);
        return;
      }
      const r = await restore(b);
      setStatus(`Đã thêm ${r.added} sản phẩm${r.skipped ? ` (bỏ qua ${r.skipped} đã có)` : ''}${r.extra ? `, ${r.extra} dòng đơn hàng/sổ nợ` : ''}.`);
    } catch (e) {
      setStatus(null);
      setError(errMsg(e));
    } finally {
      setBusy(false);
      if (fileInput.current) fileInput.current.value = '';
    }
  }

  return (
    <section className="panel">
      <h2>Dữ liệu & sao lưu</h2>
      {backend.mode === 'cloud' ? (
        <p className="small">
          <strong>Lưu trên Supabase</strong> – dùng chung mọi thiết bị đã đăng nhập; mỗi ngày tự “đánh thức” để không bị tạm dừng. Mất mạng vẫn bán được, đơn tự đồng bộ sau.
        </p>
      ) : (
        <p className="small">
          <strong>Lưu trên máy này</strong> – xoá dữ liệu trình duyệt hoặc đổi máy sẽ mất, hãy sao lưu thường xuyên.
        </p>
      )}
      {backend.mode === 'cloud' && (
        <div className="sync-row">
          <span className={online ? 'ok' : 'warn'}>{online ? 'Đang có mạng' : 'Đang mất mạng'}</span>
          <span className="muted small">{pending ? `${pending} đơn chờ gửi` : 'Đã đồng bộ hết'}</span>
          <button className="btn small" disabled={syncing || !online} onClick={() => void syncNow()}>
            <Icon name="refresh" size={16} /> Đồng bộ
          </button>
        </div>
      )}
      <p className={needBackup ? 'warn' : 'muted small'}>
        {lastBackup ? `Sao lưu gần nhất: ${new Date(lastBackup).toLocaleString('vi-VN')}${daysSince ? ` (${daysSince} ngày trước)` : ''}` : 'Chưa sao lưu lần nào.'}
      </p>
      <div className="stack">
        <button className="btn primary big" disabled={busy || products.length === 0} onClick={() => void onExport()}>
          Sao lưu ngay
        </button>
        <button className="btn big" disabled={busy} onClick={() => fileInput.current?.click()}>
          Khôi phục từ file sao lưu
        </button>
        <input ref={fileInput} type="file" accept="application/json,.json" hidden onChange={(e) => void onImport(e.target.files?.[0])} />
      </div>
      {status && <p className="ok">{status}</p>}
      {error && <div className="alert">{error}</div>}
    </section>
  );
}

interface LoginPhone {
  id: string;
  phone: string;
  name: string | null;
}
interface LoginAttempt {
  id: number;
  phone: string | null;
  name: string | null;
  ok: boolean;
  created_at: string;
}

/** "+84 912 345 678" -> "0912345678" (giống api/phone-login.ts) */
function normalizePhone(input: string) {
  let d = input.replace(/\D/g, '');
  if (d.startsWith('84') && d.length === 11) d = '0' + d.slice(2);
  return d;
}
const prettyPhone = (p: string) => p.replace(/^(\d{4})(\d{3})(\d{3})$/, '$1 $2 $3');

function PhonesPanel() {
  const toast = useToast();
  const [phones, setPhones] = useState<LoginPhone[] | null>(null);
  const [recent, setRecent] = useState<LoginAttempt[]>([]);
  const [phone, setPhone] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    const [p, r] = await Promise.all([
      supabase!.from('login_phones').select('id, phone, name').order('created_at'),
      supabase!.from('login_attempts').select('id, phone, name, ok, created_at').order('created_at', { ascending: false }).limit(8),
    ]);
    if (p.error)
      setError(p.error.message.includes('login_phones') ? 'Cần chạy lại supabase/schema.sql để bật tính năng này' : p.error.message);
    else setPhones(p.data as LoginPhone[]);
    if (!r.error) setRecent(r.data as LoginAttempt[]);
  }
  useEffect(() => {
    void load();
  }, []);

  async function add(e: FormEvent) {
    e.preventDefault();
    const p = normalizePhone(phone);
    if (!/^0\d{9}$/.test(p)) return setError('Số điện thoại cần đủ 10 số, VD: 0912345678');
    if (phones?.some((x) => x.phone === p)) return setError('Số này đã có trong danh sách');
    setBusy(true);
    setError(null);
    const { error } = await supabase!.from('login_phones').insert({ phone: p, name: name.trim() || null });
    setBusy(false);
    if (error) return setError(error.message);
    setPhone('');
    setName('');
    toast(`Đã thêm ${prettyPhone(p)}`);
    void load();
  }

  async function remove(p: LoginPhone) {
    if (!confirm(`Xoá số ${prettyPhone(p.phone)}${p.name ? ` (${p.name})` : ''}? Số này sẽ không vào được nữa.`)) return;
    const { error } = await supabase!.from('login_phones').delete().eq('id', p.id);
    if (error) return toast(error.message);
    void load();
  }

  return (
    <section className="panel" id="sdt">
      <h2>Số điện thoại được vào</h2>
      <p className="muted small">
        Ở màn hình đăng nhập chỉ cần nhập một số trong danh sách này là vào được, không cần mật khẩu. Ai biết số cũng vào được, nên chỉ thêm
        số của người trong nhà.
      </p>
      {phones && phones.length === 0 && <p className="muted">Chưa có số nào.</p>}
      {phones && phones.length > 0 && (
        <ul className="rows">
          {phones.map((p) => (
            <li key={p.id} className="phone-row">
              <Icon name="phone" size={20} />
              <div>
                <strong>{prettyPhone(p.phone)}</strong>
                {p.name && <span className="muted small">{p.name}</span>}
              </div>
              <button className="icon-btn small" aria-label={`Xoá số ${p.phone}`} onClick={() => void remove(p)}>
                <Icon name="trash" size={18} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <form className="form" onSubmit={add}>
        <div className="field-row">
          <label className="field grow">
            <span>Số điện thoại</span>
            <input type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="0912345678" />
          </label>
          <label className="field grow">
            <span>Tên (không bắt buộc)</span>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="VD: Mẹ" />
          </label>
        </div>
        {error && <div className="alert">{error}</div>}
        <button className="btn big" disabled={busy || !phone.trim()}>
          <Icon name="plus" size={18} /> Thêm số
        </button>
      </form>
      {recent.length > 0 && (
        <>
          <h3 className="small">Lần vào gần đây</h3>
          <ul className="rows compact">
            {recent.map((r) => (
              <li key={r.id} className={r.ok ? '' : 'warn'}>
                {formatDateTime(r.created_at)} · {r.phone ? prettyPhone(r.phone) : '?'}
                {r.name ? ` (${r.name})` : ''} · {r.ok ? 'vào được' : 'bị từ chối'}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

function AccountPanel() {
  const [email, setEmail] = useState<string | null>(null);
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    void supabase?.auth.getUser().then(({ data }) => setEmail(data.user?.email ?? null));
  }, []);

  async function changePassword(e: FormEvent) {
    e.preventDefault();
    if (pw.length < 8) return setMsg({ ok: false, text: 'Mật khẩu cần ít nhất 8 ký tự' });
    if (pw !== pw2) return setMsg({ ok: false, text: 'Hai lần nhập mật khẩu không khớp' });
    setBusy(true);
    setMsg(null);
    const { error } = await supabase!.auth.updateUser({ password: pw });
    setBusy(false);
    if (error) setMsg({ ok: false, text: error.message });
    else {
      setPw('');
      setPw2('');
      setMsg({ ok: true, text: 'Đã đổi mật khẩu' });
    }
  }

  return (
    <section className="panel">
      <h2>Tài khoản email</h2>
      <p className="muted small">Dùng khi đăng nhập bằng email & mật khẩu (dự phòng khi chưa có số điện thoại).</p>
      {email && <p className="muted small">Đang đăng nhập: {email}</p>}
      <form className="form" onSubmit={changePassword}>
        <label className="field">
          <span>Mật khẩu mới</span>
          <input type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" />
        </label>
        <label className="field">
          <span>Nhập lại mật khẩu mới</span>
          <input type="password" value={pw2} onChange={(e) => setPw2(e.target.value)} autoComplete="new-password" />
        </label>
        {msg && (msg.ok ? <p className="ok">{msg.text}</p> : <div className="alert">{msg.text}</div>)}
        <button className="btn big" disabled={busy || !pw}>
          {busy ? 'Đang đổi…' : 'Đổi mật khẩu'}
        </button>
      </form>
      <div className="stack">
        <button className="btn big" onClick={() => confirm('Đăng xuất?') && void supabase?.auth.signOut()}>
          <Icon name="logout" /> Đăng xuất
        </button>
      </div>
    </section>
  );
}
