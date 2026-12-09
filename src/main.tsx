import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { applyPrefs, loadPrefs } from './lib/prefs';
import { unlockSound } from './lib/sound';
import './styles.css';

// Áp cỡ chữ / sáng-tối ngay từ đầu để không bị nháy
applyPrefs(loadPrefs());

// Trình duyệt chỉ cho phát tiếng sau khi người dùng chạm vào trang -> mở khoá tiếng bíp quét mã ngay lần chạm đầu
for (const ev of ['pointerdown', 'keydown'] as const) document.addEventListener(ev, unlockSound, { capture: true, passive: true });

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Service worker: mở app và xem ảnh sản phẩm được cả khi mất mạng
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}
