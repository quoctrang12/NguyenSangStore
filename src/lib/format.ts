const vnd = new Intl.NumberFormat('vi-VN');

/** 12000 -> "12.000 ₫" */
export function formatMoney(value: number): string {
  return `${vnd.format(Math.round(value || 0))} ₫`;
}

/** 12000 -> "12.000" (dùng trong ô nhập giá) */
export function formatNumber(value: number): string {
  return value ? vnd.format(value) : '';
}

/** "12.000đ" -> 12000 */
export function parseNumber(text: string): number {
  const digits = text.replace(/\D/g, '');
  return digits ? Number(digits) : 0;
}

/** Bỏ dấu tiếng Việt + viết thường, để tìm "sua" ra "Sữa" */
export function normalizeText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

export function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** 8 ký tự đầu của mã đơn, viết hoa: dùng làm mã hiển thị */
export const shortId = (id: string) => id.replace(/-/g, '').slice(0, 6).toUpperCase();

const dtFmt = new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' });
const tFmt = new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit' });
const dFmt = new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit' });

/** "14:05 09/12/2026" */
export const formatDateTime = (iso: string) => dtFmt.format(new Date(iso));
export const formatTime = (iso: string) => tFmt.format(new Date(iso));
export const formatDay = (d: Date) => dFmt.format(d);

/** 1250000 -> "1,25tr"; 48000 -> "48k" (cho trục biểu đồ) */
export function formatShort(v: number): string {
  if (v >= 1_000_000) return `${(v / 1_000_000).toLocaleString('vi-VN', { maximumFractionDigits: 2 })}tr`;
  if (v >= 1000) return `${Math.round(v / 1000)}k`;
  return String(v);
}
