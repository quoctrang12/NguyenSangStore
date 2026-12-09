import { useState, type FormEvent } from 'react';
import { supabase } from '../lib/supabase';

const LAST_PHONE = 'nss-last-phone';

export function LoginPage() {
  const [mode, setMode] = useState<'phone' | 'email'>('phone');
  const [phone, setPhone] = useState(() => localStorage.getItem(LAST_PHONE) ?? '');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onPhone(e: FormEvent) {
    e.preventDefault();
    if (!supabase) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/phone-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        token_hash?: string;
        error?: string;
      };
      if (!res.ok || !data.token_hash) throw new Error(data.error ?? `Lỗi máy chủ (${res.status})`);
      const { error } = await supabase.auth.verifyOtp({
        token_hash: data.token_hash,
        type: 'magiclink',
      });
      if (error) throw error;
      localStorage.setItem(LAST_PHONE, phone);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(/fetch|network/i.test(msg) ? 'Không có mạng, thử lại sau' : msg);
      setBusy(false);
    }
  }

  async function onEmail(e: FormEvent) {
    e.preventDefault();
    if (!supabase) return;
    setBusy(true);
    setError(null);
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) setError(error.message === 'Invalid login credentials' ? 'Sai email hoặc mật khẩu' : error.message);
    setBusy(false);
  }

  function switchMode(m: 'phone' | 'email') {
    setMode(m);
    setError(null);
  }

  return (
    <div className="login">
      <img src="/icon.svg" alt="" width={88} height={88} />
      <h1>Tạp hoá Nguyên Sang</h1>
      {mode === 'phone' ? (
        <form className="form" onSubmit={onPhone}>
          <label className="field">
            <span>Số điện thoại</span>
            <input
              className="big-input"
              type="tel"
              inputMode="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="VD: 0912345678"
              autoComplete="tel"
              autoFocus
              required
            />
          </label>
          {error && <div className="alert">{error}</div>}
          <button className="btn primary big" disabled={busy}>
            {busy ? 'Đang vào…' : 'Vào'}
          </button>
          <button type="button" className="link-btn" onClick={() => switchMode('email')}>
            Đăng nhập bằng email & mật khẩu
          </button>
        </form>
      ) : (
        <form className="form" onSubmit={onEmail}>
          <label className="field">
            <span>Email</span>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" required />
          </label>
          <label className="field">
            <span>Mật khẩu</span>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
            />
          </label>
          {error && <div className="alert">{error}</div>}
          <button className="btn primary big" disabled={busy}>
            {busy ? 'Đang đăng nhập…' : 'Đăng nhập'}
          </button>
          <button type="button" className="link-btn" onClick={() => switchMode('phone')}>
            Đăng nhập bằng số điện thoại
          </button>
        </form>
      )}
    </div>
  );
}
