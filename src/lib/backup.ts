import type { Product, ProductInput } from '../data/types';
import { blobToDataUrl } from './image';
import { normalizeText } from './format';

export interface BackupItem {
  name: string;
  price: number;
  /** Ảnh nhúng thẳng trong file (data URL) để file tự đủ, không phụ thuộc Supabase */
  image: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BackupFile {
  app: 'nguyen-sang-store';
  version: 1;
  exportedAt: string;
  products: BackupItem[];
}

const LAST_BACKUP_KEY = 'nss-last-backup';

export const BACKUP_EVENT = 'nss-backup';

export const getLastBackup = () => localStorage.getItem(LAST_BACKUP_KEY);

async function imageToDataUrl(src: string | null): Promise<string | null> {
  if (!src) return null;
  if (src.startsWith('data:')) return src;
  try {
    const res = await fetch(src);
    if (!res.ok) return null;
    return await blobToDataUrl(await res.blob());
  } catch {
    return null;
  }
}

export async function buildBackup(products: Product[], onProgress?: (done: number) => void): Promise<BackupFile> {
  const items: BackupItem[] = [];
  for (const p of products) {
    items.push({
      name: p.name,
      price: p.price,
      image: await imageToDataUrl(p.imageUrl),
      createdAt: p.createdAt,
      updatedAt: p.updatedAt,
    });
    onProgress?.(items.length);
  }
  return { app: 'nguyen-sang-store', version: 1, exportedAt: new Date().toISOString(), products: items };
}

/** Lưu file về máy: ưu tiên bảng "Chia sẻ" của điện thoại (lưu vào Tệp, Zalo, Drive…), không được thì tải xuống. */
export async function saveBackupFile(backup: BackupFile) {
  const stamp = backup.exportedAt.slice(0, 16).replace(/[:T]/g, '-');
  const fileName = `nguyensang-saoluu-${stamp}.json`;
  const blob = new Blob([JSON.stringify(backup)], { type: 'application/json' });
  const file = new File([blob], fileName, { type: 'application/json' });

  let shared = false;
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'Sao lưu Tạp hoá Nguyên Sang' });
      shared = true;
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') throw new Error('Đã huỷ');
    }
  }
  if (!shared) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }
  localStorage.setItem(LAST_BACKUP_KEY, new Date().toISOString());
  window.dispatchEvent(new Event(BACKUP_EVENT));
}

export async function readBackupFile(file: File): Promise<BackupFile> {
  let data: unknown;
  try {
    data = JSON.parse(await file.text());
  } catch {
    throw new Error('File không đúng định dạng sao lưu');
  }
  const b = data as BackupFile;
  if (b?.app !== 'nguyen-sang-store' || !Array.isArray(b.products)) {
    throw new Error('Đây không phải file sao lưu của app này');
  }
  return b;
}

async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  return (await fetch(dataUrl)).blob();
}

/**
 * Nhập lại từ file sao lưu. Sản phẩm trùng tên với sản phẩm đang có sẽ được bỏ qua
 * (không ghi đè), nên nhập nhiều lần cũng không bị nhân đôi.
 */
export async function restoreBackup(
  backup: BackupFile,
  existing: Product[],
  create: (input: ProductInput) => Promise<Product>,
  onProgress?: (done: number, total: number) => void,
) {
  const names = new Set(existing.map((p) => normalizeText(p.name)));
  let added = 0;
  let skipped = 0;
  const total = backup.products.length;
  for (const [i, item] of backup.products.entries()) {
    const key = normalizeText(item.name ?? '');
    if (!key || names.has(key)) {
      skipped++;
    } else {
      await create({
        name: item.name,
        price: Number(item.price) || 0,
        image: item.image ? await dataUrlToBlob(item.image) : undefined,
      });
      names.add(key);
      added++;
    }
    onProgress?.(i + 1, total);
  }
  return { added, skipped };
}
