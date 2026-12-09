import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Product } from '../data/types';
import { useProducts } from './products';

export interface CartLine {
  productId: string;
  name: string;
  price: number;
  imageUrl: string | null;
  qty: number;
}

interface CartState {
  lines: CartLine[];
  totalQty: number;
  totalAmount: number;
  qtyOf(productId: string): number;
  add(product: Product, qty?: number): void;
  setQty(productId: string, qty: number): void;
  removeLine(productId: string): void;
  clear(): void;
}

const STORAGE_KEY = 'nss-cart';
const Ctx = createContext<CartState | null>(null);

function loadCart(): CartLine[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as CartLine[]) : [];
  } catch {
    return [];
  }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const { products, loading } = useProducts();
  const [lines, setLines] = useState<CartLine[]>(loadCart);

  // Giỏ hàng vẫn còn khi tắt/mở lại app
  useEffect(() => {
    try {
      // Ảnh dạng data URL (chế độ lưu trên máy) rất nặng, không cần lưu vào giỏ
      const slim = lines.map((l) => (l.imageUrl?.startsWith('data:') ? { ...l, imageUrl: null } : l));
      localStorage.setItem(STORAGE_KEY, JSON.stringify(slim));
    } catch {
      /* bỏ qua khi bộ nhớ đầy */
    }
  }, [lines]);

  // Khi sửa giá/tên/ảnh hoặc xoá sản phẩm thì giỏ hàng cập nhật theo
  useEffect(() => {
    if (loading) return;
    const map = new Map(products.map((p) => [p.id, p]));
    setLines((prev) => {
      let changed = false;
      const next: CartLine[] = [];
      for (const l of prev) {
        const p = map.get(l.productId);
        if (!p) {
          changed = true;
          continue;
        }
        if (p.name !== l.name || p.price !== l.price || p.imageUrl !== l.imageUrl) {
          changed = true;
          next.push({ ...l, name: p.name, price: p.price, imageUrl: p.imageUrl });
        } else next.push(l);
      }
      return changed ? next : prev;
    });
  }, [products, loading]);

  const add = useCallback((product: Product, qty = 1) => {
    setLines((prev) => {
      const found = prev.find((l) => l.productId === product.id);
      if (found) return prev.map((l) => (l.productId === product.id ? { ...l, qty: l.qty + qty } : l));
      return [
        ...prev,
        { productId: product.id, name: product.name, price: product.price, imageUrl: product.imageUrl, qty },
      ];
    });
  }, []);

  const setQty = useCallback((productId: string, qty: number) => {
    setLines((prev) =>
      qty <= 0 ? prev.filter((l) => l.productId !== productId) : prev.map((l) => (l.productId === productId ? { ...l, qty } : l)),
    );
  }, []);

  const removeLine = useCallback((productId: string) => {
    setLines((prev) => prev.filter((l) => l.productId !== productId));
  }, []);

  const clear = useCallback(() => setLines([]), []);

  const value = useMemo<CartState>(() => {
    const qtyMap = new Map(lines.map((l) => [l.productId, l.qty]));
    return {
      lines,
      totalQty: lines.reduce((s, l) => s + l.qty, 0),
      totalAmount: lines.reduce((s, l) => s + l.qty * l.price, 0),
      qtyOf: (id) => qtyMap.get(id) ?? 0,
      add,
      setQty,
      removeLine,
      clear,
    };
  }, [lines, add, setQty, removeLine, clear]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useCart() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useCart phải nằm trong CartProvider');
  return ctx;
}
