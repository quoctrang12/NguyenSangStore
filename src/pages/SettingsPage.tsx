import { useRef, useState } from 'react';
import { Icon } from '../components/Icon';
import { repo } from '../data/repo';
import { buildBackup, getLastBackup, readBackupFile, restoreBackup, saveBackupFile } from '../lib/backup';
import { supabase } from '../lib/supabase';
import { useProducts } from '../state/products';

const DAY = 24 * 60 * 60 * 1000;

export function SettingsPage() {
  const { products, create } = useProducts();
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
      const backup = await buildBackup(products, (n) => setStatus(`Đang gom ảnh ${n}/${products.length}…`));
      setStatus('Đang lưu file…');
      await saveBackupFile(backup);
      setLastBackup(getLastBackup());
      setStatus(`Đã sao lưu ${backup.products.length} sản phẩm.`);
    } catch (e) {
      setStatus(null);
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function onImport(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const backup = await readBackupFile(file);
      const date = new Date(backup.exportedAt).toLocaleString('vi-VN');
      if (!confirm(`Nhập ${backup.products.length} sản phẩm từ bản sao lưu ngày ${date}?\nSản phẩm trùng tên sẽ được bỏ qua.`)) {
        setStatus(null);
        return;
      }
      const { added, skipped } = await restoreBackup(backup, products, create, (d, t) => setStatus(`Đang nhập ${d}/${t}…`));
      setStatus(`Đã thêm ${added} sản phẩm${skipped ? `, bỏ qua ${skipped} sản phẩm trùng tên` : ''}.`);
    } catch (e) {
      setStatus(null);
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
      if (fileInput.current) fileInput.current.value = '';
    }
  }

  return (
    <div className="page">
      <header className="top-bar">
        <div className="top-row">
          <h1>Cài đặt</h1>
        </div>
      </header>
      <main className="content">
        <section className="panel">
          <h2>Nơi lưu dữ liệu</h2>
          {repo.mode === 'cloud' ? (
            <p>
              <strong>Supabase (đám mây)</strong> – dùng chung trên mọi thiết bị đã đăng nhập. Mỗi ngày hệ thống tự “đánh
              thức” Supabase để dự án không bị tạm dừng.
            </p>
          ) : (
            <p>
              <strong>Trên máy này</strong> – dữ liệu nằm trong trình duyệt của điện thoại. Xoá dữ liệu trình duyệt hoặc
              đổi máy sẽ mất, hãy sao lưu thường xuyên.
            </p>
          )}
          <p className="muted small">{products.length} sản phẩm</p>
        </section>

        <section className="panel">
          <h2>Sao lưu</h2>
          <p className="muted small">
            Xuất toàn bộ sản phẩm (kèm ảnh) ra 1 file. Lưu file vào Google Drive / Zalo / Tệp để phòng khi mất dữ liệu.
          </p>
          <p className={needBackup ? 'warn' : 'muted small'}>
            {lastBackup
              ? `Lần sao lưu gần nhất: ${new Date(lastBackup).toLocaleString('vi-VN')}${daysSince ? ` (${daysSince} ngày trước)` : ''}`
              : 'Chưa sao lưu lần nào.'}
          </p>
          <div className="stack">
            <button className="btn primary big" disabled={busy || products.length === 0} onClick={() => void onExport()}>
              Sao lưu ngay
            </button>
            <button className="btn big" disabled={busy} onClick={() => fileInput.current?.click()}>
              Khôi phục từ file sao lưu
            </button>
            <input
              ref={fileInput}
              type="file"
              accept="application/json,.json"
              hidden
              onChange={(e) => void onImport(e.target.files?.[0])}
            />
          </div>
          {status && <p className="ok">{status}</p>}
          {error && <div className="alert">{error}</div>}
        </section>

        {supabase && (
          <section className="panel">
            <button className="btn big" onClick={() => confirm('Đăng xuất?') && void supabase?.auth.signOut()}>
              <Icon name="logout" /> Đăng xuất
            </button>
          </section>
        )}
      </main>
    </div>
  );
}
