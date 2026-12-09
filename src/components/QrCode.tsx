import QRCode from 'qrcode';
import { useEffect, useState } from 'react';

export function QrCode({ value, size = 240 }: { value: string; size?: number }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    void QRCode.toDataURL(value, { width: size * 2, margin: 1, errorCorrectionLevel: 'M' }).then((url) => alive && setSrc(url));
    return () => {
      alive = false;
    };
  }, [value, size]);
  return src ? <img className="qr" src={src} width={size} height={size} alt="Mã QR chuyển khoản" /> : <div className="qr" style={{ width: size, height: size }} />;
}
