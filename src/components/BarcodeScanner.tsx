import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Sheet } from './Sheet';

interface Props {
  title?: string;
  /** true = quét liên tục (bán hàng); false = đóng sau mã đầu tiên */
  continuous?: boolean;
  onDetected(code: string): void;
  onClose(): void;
  /** Dòng thông báo dưới khung hình (VD: tên sản phẩm vừa quét) */
  status?: string | null;
  children?: ReactNode;
}

function beep() {
  try {
    const ctx = new AudioContext();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.value = 1500;
    g.gain.value = 0.08;
    o.connect(g).connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + 0.09);
    o.onended = () => void ctx.close();
  } catch {
    /* không có âm thanh cũng được */
  }
  navigator.vibrate?.(40);
}

/** Quét mã vạch bằng camera sau (dùng thư viện ZXing, chạy được cả iPhone lẫn Android) */
export function BarcodeScanner({ title = 'Quét mã vạch', continuous = false, onDetected, onClose, status, children }: Props) {
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);
  const last = useRef<{ code: string; at: number }>({ code: '', at: 0 });
  const cb = useRef(onDetected);
  cb.current = onDetected;

  useEffect(() => {
    let stop: (() => void) | undefined;
    let cancelled = false;
    (async () => {
      try {
        const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] = await Promise.all([
          import('@zxing/browser'),
          import('@zxing/library'),
        ]);
        const hints = new Map();
        hints.set(DecodeHintType.POSSIBLE_FORMATS, [
          BarcodeFormat.EAN_13,
          BarcodeFormat.EAN_8,
          BarcodeFormat.UPC_A,
          BarcodeFormat.UPC_E,
          BarcodeFormat.CODE_128,
          BarcodeFormat.CODE_39,
          BarcodeFormat.ITF,
        ]);
        hints.set(DecodeHintType.TRY_HARDER, true);
        const reader = new BrowserMultiFormatReader(hints, { delayBetweenScanAttempts: 120 });
        if (cancelled || !video.current) return;
        const controls = await reader.decodeFromConstraints(
          { video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } } },
          video.current,
          (result) => {
            if (!result) return;
            const code = result.getText();
            const now = Date.now();
            // Bỏ qua cùng một mã quét lặp lại trong 1,5 giây
            if (code === last.current.code && now - last.current.at < 1500) return;
            last.current = { code, at: now };
            beep();
            cb.current(code);
            if (!continuous) controls.stop();
          },
        );
        stop = () => controls.stop();
        if (cancelled) stop();
      } catch (e) {
        const name = e instanceof Error ? e.name : '';
        setError(
          name === 'NotAllowedError'
            ? 'Chưa cho phép dùng camera. Vào cài đặt trình duyệt để cho phép camera cho trang này.'
            : name === 'NotFoundError'
              ? 'Không tìm thấy camera'
              : `Không mở được camera: ${e instanceof Error ? e.message : String(e)}`,
        );
      }
    })();
    return () => {
      cancelled = true;
      stop?.();
    };
  }, [continuous]);

  return (
    <Sheet title={title} onClose={onClose}>
      {error ? (
        <div className="alert">{error}</div>
      ) : (
        <div className="scanner">
          <video ref={video} playsInline muted />
          <div className="scanner-frame" />
        </div>
      )}
      <p className="scan-status">{status ?? 'Đưa mã vạch vào giữa khung hình'}</p>
      {children}
    </Sheet>
  );
}
