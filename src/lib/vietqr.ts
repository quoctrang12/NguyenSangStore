/**
 * Tạo nội dung mã QR chuyển khoản theo chuẩn VietQR (EMVCo – Napas 247).
 * Mọi app ngân hàng ở Việt Nam đều quét được, tự điền số tiền và nội dung.
 */
function tlv(id: string, value: string) {
  return `${id}${value.length.toString().padStart(2, '0')}${value}`;
}

/** CRC16-CCITT (FALSE): poly 0x1021, init 0xFFFF */
export function crc16(text: string): string {
  let crc = 0xffff;
  for (let i = 0; i < text.length; i++) {
    crc ^= text.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

/** Nội dung chuyển khoản chỉ nên dùng chữ không dấu, số và khoảng trắng */
export function asciiInfo(text: string, max = 25): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^A-Za-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

export function vietQrPayload(opts: { bin: string; accountNo: string; amount?: number; info?: string }): string {
  const account = tlv('00', opts.bin) + tlv('01', opts.accountNo.replace(/\s/g, ''));
  const merchant = tlv('00', 'A000000727') + tlv('01', account) + tlv('02', 'QRIBFTTA');
  const amount = opts.amount && opts.amount > 0 ? Math.round(opts.amount) : 0;
  const info = opts.info ? asciiInfo(opts.info) : '';
  let s =
    tlv('00', '01') +
    tlv('01', amount ? '12' : '11') +
    tlv('38', merchant) +
    tlv('53', '704') +
    (amount ? tlv('54', String(amount)) : '') +
    tlv('58', 'VN') +
    (info ? tlv('62', tlv('08', info)) : '');
  s += '6304';
  return s + crc16(s);
}
