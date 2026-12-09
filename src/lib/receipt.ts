import QRCode from 'qrcode';
import type { Order, ShopSettings } from '../data/types';
import { bankName } from './banks';
import { formatDateTime, formatMoney, shortId } from './format';
import { vietQrPayload } from './vietqr';

const W = 600;
const PAD = 28;
const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';

export const PAYMENT_LABEL = { cash: 'Tiền mặt', transfer: 'Chuyển khoản', debt: 'Ghi nợ' } as const;

type Op =
  | { t: 'text'; text: string; size: number; bold?: boolean; align?: 'left' | 'center' }
  | { t: 'row'; left: string; right: string; size: number; bold?: boolean }
  | { t: 'line' }
  | { t: 'gap'; h: number }
  | { t: 'qr'; canvas: HTMLCanvasElement };

function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const test = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(test).width > maxW && cur) {
      lines.push(cur);
      cur = w;
    } else cur = test;
  }
  if (cur) lines.push(cur);
  return lines;
}

/** Vẽ hoá đơn thành ảnh PNG để gửi cho khách qua Zalo/Messenger */
export async function renderReceipt(order: Order, shop: ShopSettings): Promise<Blob> {
  const ops: Op[] = [];
  ops.push({ t: 'text', text: shop.storeName || 'Tạp hoá', size: 30, bold: true, align: 'center' });
  if (shop.address) ops.push({ t: 'text', text: shop.address, size: 18, align: 'center' });
  if (shop.phone) ops.push({ t: 'text', text: `ĐT: ${shop.phone}`, size: 18, align: 'center' });
  ops.push({ t: 'gap', h: 8 });
  ops.push({ t: 'text', text: 'HOÁ ĐƠN BÁN HÀNG', size: 22, bold: true, align: 'center' });
  ops.push({ t: 'text', text: `${formatDateTime(order.createdAt)}  ·  Mã ${shortId(order.id)}`, size: 18, align: 'center' });
  if (order.customerName) ops.push({ t: 'text', text: `Khách: ${order.customerName}`, size: 18, align: 'center' });
  ops.push({ t: 'line' });
  for (const it of order.items) {
    ops.push({ t: 'text', text: it.name, size: 21, bold: true });
    ops.push({
      t: 'row',
      left: `   ${it.qty} ${it.unitName ?? ''} × ${formatMoney(it.price)}`.replace(/\s+×/, ' ×'),
      right: formatMoney(it.price * it.qty),
      size: 20,
    });
  }
  ops.push({ t: 'line' });
  if (order.discount) {
    ops.push({ t: 'row', left: 'Tạm tính', right: formatMoney(order.subtotal), size: 20 });
    ops.push({ t: 'row', left: 'Giảm giá', right: `-${formatMoney(order.discount)}`, size: 20 });
  }
  ops.push({ t: 'row', left: 'TỔNG CỘNG', right: formatMoney(order.total), size: 28, bold: true });
  ops.push({ t: 'row', left: 'Thanh toán', right: PAYMENT_LABEL[order.payment], size: 20 });
  if (order.payment === 'cash' && order.paid) {
    ops.push({ t: 'row', left: 'Khách đưa', right: formatMoney(order.paid), size: 20 });
    ops.push({ t: 'row', left: 'Tiền thối', right: formatMoney(Math.max(0, order.paid - order.total)), size: 20 });
  }
  if (order.payment === 'transfer' && shop.bankBin && shop.accountNo) {
    const qr = document.createElement('canvas');
    await QRCode.toCanvas(qr, vietQrPayload({ bin: shop.bankBin, accountNo: shop.accountNo, amount: order.total, info: `NS ${shortId(order.id)}` }), {
      width: 260,
      margin: 1,
    });
    ops.push({ t: 'gap', h: 10 });
    ops.push({ t: 'qr', canvas: qr });
    ops.push({ t: 'text', text: `${bankName(shop.bankBin)} · ${shop.accountNo}`, size: 18, align: 'center' });
    if (shop.accountName) ops.push({ t: 'text', text: shop.accountName.toUpperCase(), size: 18, align: 'center' });
  }
  ops.push({ t: 'gap', h: 12 });
  ops.push({ t: 'text', text: 'Cảm ơn quý khách!', size: 20, bold: true, align: 'center' });

  // Lượt 1: đo chiều cao; lượt 2: vẽ
  const measure = document.createElement('canvas').getContext('2d')!;
  const layout: { op: Op; lines?: string[]; h: number }[] = ops.map((op) => {
    if (op.t === 'text') {
      measure.font = `${op.bold ? 'bold ' : ''}${op.size}px ${FONT}`;
      const lines = wrap(measure, op.text, W - PAD * 2);
      return { op, lines, h: lines.length * op.size * 1.35 };
    }
    if (op.t === 'row') return { op, h: op.size * 1.45 };
    if (op.t === 'line') return { op, h: 24 };
    if (op.t === 'gap') return { op, h: op.h };
    return { op, h: op.canvas.height + 8 };
  });
  const H = Math.ceil(layout.reduce((s, l) => s + l.h, 0) + PAD * 2);

  const scale = 2;
  const canvas = document.createElement('canvas');
  canvas.width = W * scale;
  canvas.height = H * scale;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(scale, scale);
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#111';
  ctx.textBaseline = 'top';

  let y = PAD;
  for (const { op, lines, h } of layout) {
    if (op.t === 'text') {
      ctx.font = `${op.bold ? 'bold ' : ''}${op.size}px ${FONT}`;
      ctx.textAlign = op.align === 'center' ? 'center' : 'left';
      lines!.forEach((ln, i) => ctx.fillText(ln, op.align === 'center' ? W / 2 : PAD, y + i * op.size * 1.35));
    } else if (op.t === 'row') {
      ctx.font = `${op.bold ? 'bold ' : ''}${op.size}px ${FONT}`;
      ctx.textAlign = 'left';
      ctx.fillText(op.left, PAD, y);
      ctx.textAlign = 'right';
      ctx.fillText(op.right, W - PAD, y);
    } else if (op.t === 'line') {
      ctx.strokeStyle = '#999';
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.moveTo(PAD, y + 11);
      ctx.lineTo(W - PAD, y + 11);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (op.t === 'qr') {
      ctx.drawImage(op.canvas, (W - op.canvas.width) / 2, y);
    }
    y += h;
  }

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Không tạo được ảnh'))), 'image/png'));
}
