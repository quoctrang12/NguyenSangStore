import type { Product } from './types';

/** Bổ sung giá trị mặc định cho sản phẩm tạo từ phiên bản cũ */
export function normalizeProduct(p: Partial<Product> & { id: string; name: string }): Product {
  return {
    id: p.id,
    name: p.name,
    price: Number(p.price) || 0,
    imageUrl: p.imageUrl ?? null,
    imagePath: p.imagePath ?? null,
    barcode: p.barcode || null,
    category: p.category || null,
    cost: p.cost === null || p.cost === undefined ? null : Number(p.cost),
    stock: p.stock === null || p.stock === undefined ? null : Number(p.stock),
    lowStock: p.lowStock === null || p.lowStock === undefined ? null : Number(p.lowStock),
    unit: p.unit || null,
    units: Array.isArray(p.units) ? p.units : [],
    createdAt: p.createdAt ?? new Date().toISOString(),
    updatedAt: p.updatedAt ?? p.createdAt ?? new Date().toISOString(),
  };
}
