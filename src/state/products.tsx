import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { repo } from '../data/repo';
import type { Product, ProductInput } from '../data/types';

interface ProductsState {
  products: Product[];
  loading: boolean;
  error: string | null;
  reload(): Promise<void>;
  create(input: ProductInput): Promise<Product>;
  update(prev: Product, input: ProductInput): Promise<Product>;
  remove(product: Product): Promise<void>;
}

const Ctx = createContext<ProductsState | null>(null);

const byName = (a: Product, b: Product) => a.name.localeCompare(b.name, 'vi', { sensitivity: 'base' });

export function ProductsProvider({ children }: { children: ReactNode }) {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setProducts((await repo.list()).sort(byName));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const create = useCallback(async (input: ProductInput) => {
    const p = await repo.create(input);
    setProducts((list) => [...list, p].sort(byName));
    return p;
  }, []);

  const update = useCallback(async (prev: Product, input: ProductInput) => {
    const p = await repo.update(prev, input);
    setProducts((list) => list.map((x) => (x.id === p.id ? p : x)).sort(byName));
    return p;
  }, []);

  const remove = useCallback(async (product: Product) => {
    await repo.remove(product);
    setProducts((list) => list.filter((x) => x.id !== product.id));
  }, []);

  const value = useMemo(
    () => ({ products, loading, error, reload, create, update, remove }),
    [products, loading, error, reload, create, update, remove],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useProducts() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useProducts phải nằm trong ProductsProvider');
  return ctx;
}
