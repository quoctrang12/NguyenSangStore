import type { Product } from '../data/types';
import { normalizeText, parseNumber } from './format';

/** Một dòng sản phẩm đọc từ file Excel/CSV */
export interface ImportRow {
  line: number;
  name: string;
  price?: number;
  cost?: number | null;
  category?: string | null;
  barcode?: string | null;
  stock?: number | null;
  unit?: string | null;
}

type Field = Exclude<keyof ImportRow, 'line'>;

const HEADERS: Record<string, Field> = {
  ten: 'name', 'ten san pham': 'name', 'ten hang': 'name', 'san pham': 'name', name: 'name',
  gia: 'price', 'gia ban': 'price', 'gia le': 'price', price: 'price',
  'gia nhap': 'cost', 'gia von': 'cost', cost: 'cost',
  nhom: 'category', 'nhom hang': 'category', 'danh muc': 'category', loai: 'category', category: 'category',
  'ma vach': 'barcode', barcode: 'barcode', 'ma': 'barcode',
  'ton kho': 'stock', ton: 'stock', 'so luong': 'stock', stock: 'stock',
  'don vi': 'unit', dvt: 'unit', 'don vi tinh': 'unit', unit: 'unit',
};

export const TEMPLATE_HEADERS = ['Tên sản phẩm', 'Giá bán', 'Giá nhập', 'Nhóm hàng', 'Mã vạch', 'Tồn kho', 'Đơn vị'];

/** Tách 1 dòng CSV (hỗ trợ dấu ngoặc kép, phân cách , ; hoặc tab) */
function splitCsvLine(line: string, sep: string): string[] {
  const out: string[] = [];
  let cur = '';
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) {
      if (c === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (c === '"') q = false;
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === sep) {
      out.push(cur);
      cur = '';
    } else cur += c;
  }
  out.push(cur);
  return out;
}

async function readCells(file: File): Promise<unknown[][]> {
  if (/\.(xlsx|xlsm)$/i.test(file.name)) {
    const { readSheet } = await import('read-excel-file/browser');
    return (await readSheet(file)) as unknown[][];
  }
  const text = (await file.text()).replace(/^﻿/, '');
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  const first = lines[0] ?? '';
  const sep = ['\t', ';', ','].reduce((a, b) => (first.split(b).length > first.split(a).length ? b : a), ',');
  return lines.map((l) => splitCsvLine(l, sep));
}

const str = (v: unknown) => (v === null || v === undefined ? '' : String(v).trim());
const num = (v: unknown) => (typeof v === 'number' ? Math.round(v) : parseNumber(str(v)));

export async function parseProductFile(file: File): Promise<{ rows: ImportRow[]; errors: string[] }> {
  const cells = await readCells(file);
  if (cells.length < 2) throw new Error('File không có dữ liệu (cần dòng tiêu đề + ít nhất 1 dòng sản phẩm)');
  const header = cells[0].map((h) => HEADERS[normalizeText(str(h))]);
  if (!header.includes('name')) throw new Error('Không tìm thấy cột "Tên sản phẩm" ở dòng đầu tiên');

  const rows: ImportRow[] = [];
  const errors: string[] = [];
  cells.slice(1).forEach((r, i) => {
    const line = i + 2;
    const row: ImportRow = { line, name: '' };
    header.forEach((field, c) => {
      if (!field) return;
      const v = r[c];
      if (field === 'name') row.name = str(v);
      else if (field === 'price') row.price = num(v);
      else if (field === 'cost' || field === 'stock') row[field] = str(v) === '' ? undefined : num(v);
      else row[field] = str(v) || undefined;
    });
    if (!row.name) {
      if (r.some((v) => str(v))) errors.push(`Dòng ${line}: thiếu tên sản phẩm`);
      return;
    }
    rows.push(row);
  });
  return { rows, errors };
}

const csvCell = (v: unknown) => {
  const s = v === null || v === undefined ? '' : String(v);
  return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** CSV có BOM để Excel mở đúng tiếng Việt */
export function toCsv(rows: unknown[][]): Blob {
  return new Blob(['﻿' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
}

export function templateCsv(): Blob {
  return toCsv([
    TEMPLATE_HEADERS,
    ['Mì Hảo Hảo tôm chua cay', 4000, 3200, 'Mì gói', '8934563138165', 100, 'gói'],
    ['Sữa Vinamilk 180ml', 8500, '', 'Sữa', '', '', 'hộp'],
  ]);
}

export function productsCsv(products: Product[]): Blob {
  return toCsv([
    TEMPLATE_HEADERS,
    ...products.map((p) => [p.name, p.price, p.cost ?? '', p.category ?? '', p.barcode ?? '', p.stock ?? '', p.unit ?? '']),
  ]);
}
