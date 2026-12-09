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
