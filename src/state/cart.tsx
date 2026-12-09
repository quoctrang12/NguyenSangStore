import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Product, ProductUnit } from '../data/types';
import { newId } from '../lib/format';
import { useProducts } from './products';

export interface CartLine {
  /** productId|tên đơn vị */
  key: string;
  productId: string;
  name: string;
  /** null = đơn vị cơ bản */
  unitName: string | null;
  unitQty: number;
  price: number;
  /** Giá vốn 1 đơn vị bán */
  cost: number | null;
  imageUrl: string | null;
  qty: number;
  /** true = đã sửa giá tay, không tự cập nhật theo giá sản phẩm */
  customPrice?: boolean;
}

export interface Cart {
  /** Cũng là mã đơn khi thanh toán (gửi lại không bị trùng) */
  id: string;
  name: string;
  lines: CartLine[];
  discount: number;
  createdAt: string;
}

interface Stored {
  carts: Cart[];
  activeId: string;
}

interface CartState {
  carts: Cart[];
  active: Cart;
  subtotal: number;
  total: number;
  totalQty: number;
  /** Số lượng ở đơn vị cơ bản của sản phẩm trong giỏ đang mở (dùng cho nút −/+) */
  baseQtyOf(productId: string): number;
  /** Tổng số món của sản phẩm (mọi đơn vị) trong giỏ đang mở */
  countOf(productId: string): number;
  add(product: Product, unit?: ProductUnit | null, qty?: number): void;
  setQty(key: string, qty: number): void;
  setPrice(key: string, price: number): void;
  removeLine(key: string): void;
  setDiscount(amount: number): void;
  newCart(): void;
  switchCart(id: string): void;
  closeCart(id: string): void;
  /** Sau khi thanh toán: thay giỏ đang mở bằng giỏ trống (mã đơn mới) */
  resetActive(): void;
}

const STORAGE_KEY = 'nss-carts';
const OLD_KEY = 'nss-cart';
const Ctx = createContext<CartState | null>(null);

export const lineKey = (productId: string, unitName: string | null) => `${productId}|${unitName ?? ''}`;

function emptyCart(name: string): Cart {
  return { id: newId(), name, lines: [], discount: 0, createdAt: new Date().toISOString() };
}

function nextName(carts: Cart[]) {
  for (let i = 1; ; i++) if (!carts.some((c) => c.name === `Khách ${i}`)) return `Khách ${i}`;
}

function load(): Stored {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const s = JSON.parse(raw) as Stored;
      if (s.carts?.length) return s;
    }
    // Chuyển giỏ hàng từ phiên bản cũ (1 giỏ)
    const old = JSON.parse(localStorage.getItem(OLD_KEY) ?? '[]') as { productId: string; name: string; price: number; imageUrl: string | null; qty: number }[];
    const cart = emptyCart('Khách 1');
    cart.lines = old.map((l) => ({ ...l, key: lineKey(l.productId, null), unitName: null, unitQty: 1, cost: null }));
    localStorage.removeItem(OLD_KEY);
    return { carts: [cart], activeId: cart.id };
  } catch {
    const cart = emptyCart('Khách 1');
    return { carts: [cart], activeId: cart.id };
  }
}

function unitPrice(p: Product, unitName: string | null): number | undefined {
  if (!unitName) return p.price;
  return p.units.find((u) => u.name === unitName)?.price;
}

export function CartProvider({ children }: { children: ReactNode }) {
  const { products, loading } = useProducts();
  const [state, setState] = useState<Stored>(load);

  useEffect(() => {
    try {
      // Ảnh dạng data URL (chế độ lưu trên máy) rất nặng, không lưu vào giỏ
      const slim: Stored = {
        ...state,
        carts: state.carts.map((c) => ({
          ...c,
          lines: c.lines.map((l) => (l.imageUrl?.startsWith('data:') ? { ...l, imageUrl: null } : l)),
        })),
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(slim));
    } catch {
      /* bộ nhớ đầy */
    }
  }, [state]);

  // Sửa giá/tên/ảnh hoặc xoá sản phẩm thì giỏ cập nhật theo
  useEffect(() => {
    if (loading || products.length === 0) return;
    const map = new Map(products.map((p) => [p.id, p]));
    setState((s) => {
      let changed = false;
      const carts = s.carts.map((c) => {
        const lines: CartLine[] = [];
        for (const l of c.lines) {
          const p = map.get(l.productId);
          if (!p) {
            changed = true;
            continue;
          }
          const price = l.customPrice ? l.price : (unitPrice(p, l.unitName) ?? l.price);
          const cost = p.cost === null ? null : p.cost * l.unitQty;
          if (p.name !== l.name || price !== l.price || cost !== l.cost || (p.imageUrl !== l.imageUrl && !p.imageUrl?.startsWith('data:'))) {
            changed = true;
            lines.push({ ...l, name: p.name, price, cost, imageUrl: p.imageUrl?.startsWith('data:') ? l.imageUrl : p.imageUrl });
          } else lines.push(l);
        }
        return lines.length === c.lines.length && !changed ? c : { ...c, lines };
      });
      return changed ? { ...s, carts } : s;
    });
  }, [products, loading]);

  const mutateActive = useCallback((fn: (c: Cart) => Cart) => {
    setState((s) => ({ ...s, carts: s.carts.map((c) => (c.id === s.activeId ? fn(c) : c)) }));
  }, []);

  const add = useCallback(
    (product: Product, unit: ProductUnit | null = null, qty = 1) => {
      const key = lineKey(product.id, unit?.name ?? null);
      mutateActive((c) => {
        const found = c.lines.find((l) => l.key === key);
        if (found) return { ...c, lines: c.lines.map((l) => (l.key === key ? { ...l, qty: l.qty + qty } : l)) };
        const unitQty = unit?.qty ?? 1;
        const line: CartLine = {
          key,
          productId: product.id,
          name: product.name,
          unitName: unit?.name ?? null,
          unitQty,
          price: unit?.price ?? product.price,
          cost: product.cost === null ? null : product.cost * unitQty,
          imageUrl: product.imageUrl,
          qty,
        };
        return { ...c, lines: [...c.lines, line] };
      });
    },
    [mutateActive],
  );

  const setQty = useCallback(
    (key: string, qty: number) =>
      mutateActive((c) => ({
        ...c,
        lines: qty <= 0 ? c.lines.filter((l) => l.key !== key) : c.lines.map((l) => (l.key === key ? { ...l, qty } : l)),
      })),
    [mutateActive],
  );

  const setPrice = useCallback(
    (key: string, price: number) =>
      mutateActive((c) => ({ ...c, lines: c.lines.map((l) => (l.key === key ? { ...l, price, customPrice: true } : l)) })),
    [mutateActive],
  );

  const removeLine = useCallback((key: string) => mutateActive((c) => ({ ...c, lines: c.lines.filter((l) => l.key !== key) })), [mutateActive]);
  const setDiscount = useCallback((amount: number) => mutateActive((c) => ({ ...c, discount: Math.max(0, amount) })), [mutateActive]);

  const newCart = useCallback(
    () =>
      setState((s) => {
        const c = emptyCart(nextName(s.carts));
        return { carts: [...s.carts, c], activeId: c.id };
      }),
    [],
  );

  const switchCart = useCallback((id: string) => setState((s) => ({ ...s, activeId: id })), []);

  const closeCart = useCallback(
    (id: string) =>
      setState((s) => {
        const rest = s.carts.filter((c) => c.id !== id);
        if (rest.length === 0) {
          const c = emptyCart('Khách 1');
          return { carts: [c], activeId: c.id };
        }
        return { carts: rest, activeId: s.activeId === id ? rest[rest.length - 1].id : s.activeId };
      }),
    [],
  );

  const resetActive = useCallback(
    () =>
      setState((s) => {
        // Còn giỏ khác đang chờ thì đóng giỏ này; không thì làm trống
        if (s.carts.length > 1) {
          const rest = s.carts.filter((c) => c.id !== s.activeId);
          return { carts: rest, activeId: rest[0].id };
        }
        const c = emptyCart('Khách 1');
        return { carts: [c], activeId: c.id };
      }),
    [],
  );

  const value = useMemo<CartState>(() => {
    const active = state.carts.find((c) => c.id === state.activeId) ?? state.carts[0];
    const subtotal = active.lines.reduce((s, l) => s + l.qty * l.price, 0);
    const discount = Math.min(active.discount, subtotal);
    const baseMap = new Map<string, number>();
    const countMap = new Map<string, number>();
    for (const l of active.lines) {
      if (!l.unitName) baseMap.set(l.productId, l.qty);
      countMap.set(l.productId, (countMap.get(l.productId) ?? 0) + l.qty);
    }
    return {
      carts: state.carts,
      active,
      subtotal,
      total: subtotal - discount,
      totalQty: active.lines.reduce((s, l) => s + l.qty, 0),
      baseQtyOf: (id) => baseMap.get(id) ?? 0,
      countOf: (id) => countMap.get(id) ?? 0,
      add,
      setQty,
      setPrice,
      removeLine,
      setDiscount,
      newCart,
      switchCart,
      closeCart,
      resetActive,
    };
  }, [state, add, setQty, setPrice, removeLine, setDiscount, newCart, switchCart, closeCart, resetActive]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useCart() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useCart phải nằm trong CartProvider');
  return ctx;
}
