import type { Customer, DebtEntry, Order, Product, ShopSettings } from '../data/types';
import { blobToDataUrl } from './image';

export interface BackupProduct extends Omit<Product, 'imageUrl' | 'imagePath'> {
  /** Ảnh nhúng thẳng trong file (data URL) để file tự đủ */
  image: string | null;
}

export interface BackupFile {
  app: 'nguyen-sang-store';
  version: 1 | 2;
  exportedAt: string;
  products: BackupProduct[];
  orders?: Order[];
  customers?: Customer[];
  debts?: DebtEntry[];
  settings?: Partial<ShopSettings>;
}

const LAST_BACKUP_KEY = 'nss-last-backup';
export const BACKUP_EVENT = 'nss-backup';

export const getLastBackup = () => localStorage.getItem(LAST_BACKUP_KEY);

export function markBackedUp() {
  localStorage.setItem(LAST_BACKUP_KEY, new Date().toISOString());
  window.dispatchEvent(new Event(BACKUP_EVENT));
}

async function imageToDataUrl(src: string | null): Promise<string | null> {
  if (!src) return null;
  if (src.startsWith('data:')) return src;
  try {
    const res = await fetch(src);
    return res.ok ? await blobToDataUrl(await res.blob()) : null;
  } catch {
    return null;
  }
}

export async function buildBackup(
  data: { products: Product[]; orders: Order[]; customers: Customer[]; debts: DebtEntry[]; settings: ShopSettings },
  onProgress?: (done: number) => void,
): Promise<BackupFile> {
  const products: BackupProduct[] = [];
  for (const p of data.products) {
    const { imageUrl, imagePath: _ignored, ...rest } = p;
    products.push({ ...rest, image: await imageToDataUrl(imageUrl) });
    onProgress?.(products.length);
  }
  return {
    app: 'nguyen-sang-store',
    version: 2,
    exportedAt: new Date().toISOString(),
    products,
    orders: data.orders,
    customers: data.customers,
    debts: data.debts,
    settings: data.settings,
  };
}

export function backupBlob(b: BackupFile) {
  return new Blob([JSON.stringify(b)], { type: 'application/json' });
}

export function backupFileName(b: BackupFile) {
  return `nguyensang-saoluu-${b.exportedAt.slice(0, 16).replace(/[:T]/g, '-')}.json`;
}

export async function readBackupFile(file: File): Promise<BackupFile> {
  let data: unknown;
  try {
    data = JSON.parse(await file.text());
  } catch {
    throw new Error('File không đúng định dạng sao lưu');
  }
  const b = data as BackupFile;
  if (b?.app !== 'nguyen-sang-store' || !Array.isArray(b.products)) throw new Error('Đây không phải file sao lưu của app này');
  return b;
}

export async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  return (await fetch(dataUrl)).blob();
}
