import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { backend } from '../data';
import { cacheRows } from '../data/offline';
import type { Order, Product, ProductInput } from '../data/types';
import type { ImportRow } from '../lib/excel';
import { newId, normalizeText } from '../lib/format';

interface ProductsState {
  products: Product[];
  loading: boolean;
  error: string | null;
  categories: string[];
  /** productId -> số đơn vị cơ bản đã bán trong 30 ngày */
  sales: Record<string, number>;
  reload(quiet?: boolean): Promise<void>;
  create(input: ProductInput, id?: string): Promise<Product>;
  update(prev: Product, input: ProductInput): Promise<Product>;
  remove(product: Product): Promise<void>;
  addStock(product: Product, delta: number): Promise<Product>;
  /** Cập nhật tồn kho + số bán trên máy sau khi ghi đơn (sign = -1 bán, +1 xoá đơn) */
  applyOrder(order: Order, sign: 1 | -1): void;
  importRows(rows: ImportRow[], onProgress?: (done: number) => void): Promise<{ created: number; updated: number }>;
  findByBarcode(code: string): Product | undefined;
}

const Ctx = createContext<ProductsState | null>(null);
const byName = (a: Product, b: Product) => a.name.localeCompare(b.name, 'vi', { sensitivity: 'base' });
const DAY = 86_400_000;

function fields(input: ProductInput) {
  return {
    name: input.name.trim(),
    price: input.price,
    barcode: input.barcode?.trim() || null,
    category: input.category?.trim() || null,
    cost: input.cost ?? null,
    stock: input.stock ?? null,
    lowStock: input.lowStock ?? null,
    unit: input.unit?.trim() || null,
    units: (input.units ?? []).filter((u) => u.name.trim() && u.qty > 0).map((u) => ({ ...u, name: u.name.trim() })),
  };
}

export function ProductsProvider({ children }: { children: ReactNode }) {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sales, setSales] = useState<Record<string, number>>({});
  const loaded = useRef(false);

  const reload = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    setError(null);
    try {
      setProducts((await backend.list('products')).sort(byName));
      loaded.current = true;
      void backend.productSales(new Date(Date.now() - 30 * DAY).toISOString()).then(setSales).catch(() => {});
    } catch (e) {
      if (!quiet) setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
    // Quay lại app (từ máy khác có thể đã sửa) thì tải lại nhẹ nhàng
    let last = Date.now();
    const onVisible = () => {
      if (document.visibilityState === 'visible' && Date.now() - last > 30_000) {
        last = Date.now();
        void reload(true);
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [reload]);

  // Giữ bản sao trên máy luôn mới nhất để dùng khi mất mạng
  useEffect(() => {
    if (backend.mode === 'cloud' && loaded.current) void cacheRows('products', products);
  }, [products]);

  const create = useCallback(async (input: ProductInput, id = newId()) => {
    const img = input.image ? await backend.uploadImage(input.image) : null;
    const now = new Date().toISOString();
    try {
      const p = await backend.insert('products', {
        id,
        ...fields(input),
        imageUrl: img?.url ?? null,
        imagePath: img?.path ?? null,
        createdAt: now,
        updatedAt: now,
      });
      setProducts((list) => [...list, p].sort(byName));
      return p;
    } catch (e) {
      await backend.deleteImage(img?.path).catch(() => {});
      throw e;
    }
  }, []);

  const update = useCallback(async (prev: Product, input: ProductInput) => {
    const changeImage = Boolean(input.image || input.removeImage);
    // Lấy đường dẫn ảnh hiện tại từ CSDL (dữ liệu trên máy có thể đã cũ)
    let oldPath = prev.imagePath;
    if (changeImage && backend.mode === 'cloud') oldPath = (await backend.get('products', prev.id))?.imagePath ?? oldPath;
    const img = input.image ? await backend.uploadImage(input.image) : null;
    const patch: Partial<Product> = { ...fields(input), updatedAt: new Date().toISOString() };
    if (img) Object.assign(patch, { imageUrl: img.url, imagePath: img.path });
    else if (input.removeImage) Object.assign(patch, { imageUrl: null, imagePath: null });
    let p: Product;
    try {
      p = await backend.update('products', prev.id, patch);
    } catch (e) {
      await backend.deleteImage(img?.path).catch(() => {});
      throw e;
    }
    if (changeImage && oldPath && oldPath !== img?.path) await backend.deleteImage(oldPath).catch(() => {});
    setProducts((list) => list.map((x) => (x.id === p.id ? p : x)).sort(byName));
    return p;
  }, []);

  const remove = useCallback(async (product: Product) => {
    const removed = await backend.remove('products', product.id);
    for (const path of new Set([removed?.imagePath, product.imagePath])) await backend.deleteImage(path).catch(() => {});
    setProducts((list) => list.filter((x) => x.id !== product.id));
  }, []);

  const addStock = useCallback(async (product: Product, delta: number) => {
    const cur = (await backend.get('products', product.id)) ?? product;
    const p = await backend.update('products', product.id, { stock: (cur.stock ?? 0) + delta, updatedAt: new Date().toISOString() });
    setProducts((list) => list.map((x) => (x.id === p.id ? p : x)));
    return p;
  }, []);

  const applyOrder = useCallback((order: Order, sign: 1 | -1) => {
    const delta = new Map<string, number>();
    for (const it of order.items) delta.set(it.productId, (delta.get(it.productId) ?? 0) + it.qty * (it.unitQty || 1));
    setProducts((list) =>
      list.map((p) => (p.stock !== null && delta.has(p.id) ? { ...p, stock: p.stock + sign * Math.round(delta.get(p.id)!) } : p)),
    );
    setSales((s) => {
      const next = { ...s };
      for (const [id, q] of delta) next[id] = Math.max(0, (next[id] ?? 0) - sign * q);
      return next;
    });
  }, []);

  const importRows = useCallback(
    async (rows: ImportRow[], onProgress?: (done: number) => void) => {
      let created = 0;
      let updated = 0;
      const current = [...products];
      for (const [i, r] of rows.entries()) {
        const match =
          (r.barcode && current.find((p) => p.barcode === r.barcode)) ||
          current.find((p) => normalizeText(p.name) === normalizeText(r.name));
        if (match) {
          const p = await update(match, {
            ...match,
            name: r.name,
            price: r.price ?? match.price,
            cost: r.cost === undefined ? match.cost : r.cost,
            category: r.category ?? match.category,
            barcode: r.barcode ?? match.barcode,
            stock: r.stock === undefined ? match.stock : r.stock,
            unit: r.unit ?? match.unit,
          });
          current.splice(current.indexOf(match), 1, p);
          updated++;
        } else {
          const p = await create({
            name: r.name,
            price: r.price ?? 0,
            cost: r.cost ?? null,
            category: r.category ?? null,
            barcode: r.barcode ?? null,
            stock: r.stock ?? null,
            lowStock: null,
            unit: r.unit ?? null,
            units: [],
          });
          current.push(p);
          created++;
        }
        onProgress?.(i + 1);
      }
      return { created, updated };
    },
    [products, create, update],
  );

  const value = useMemo<ProductsState>(() => {
    const categories = [...new Set(products.map((p) => p.category).filter((c): c is string => Boolean(c)))].sort((a, b) =>
      a.localeCompare(b, 'vi'),
    );
    const byBarcode = new Map(products.filter((p) => p.barcode).map((p) => [p.barcode!, p]));
    return {
      products,
      loading,
      error,
      categories,
      sales,
      reload,
      create,
      update,
      remove,
      addStock,
      applyOrder,
      importRows,
      findByBarcode: (code) => byBarcode.get(code.trim()),
    };
  }, [products, loading, error, sales, reload, create, update, remove, addStock, applyOrder, importRows]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useProducts() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useProducts phải nằm trong ProductsProvider');
  return ctx;
}

/** Ngưỡng báo sắp hết của sản phẩm */
export const lowStockOf = (p: Product, fallback: number) => p.lowStock ?? fallback;
export const isLowStock = (p: Product, fallback: number) => p.stock !== null && p.stock <= lowStockOf(p, fallback);
