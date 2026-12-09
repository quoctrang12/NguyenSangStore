import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { backend } from '../data';
import type { Customer, DebtEntry, Order } from '../data/types';
import { newId } from '../lib/format';

interface DebtsState {
  customers: Customer[];
  entries: DebtEntry[];
  /** customerId -> số tiền đang nợ */
  balances: Map<string, number>;
  totalDebt: number;
  loading: boolean;
  error: string | null;
  reload(): Promise<void>;
  addCustomer(input: { name: string; phone?: string | null; note?: string | null }): Promise<Customer>;
  updateCustomer(id: string, patch: Partial<Customer>): Promise<void>;
  removeCustomer(id: string): Promise<void>;
  addEntry(customerId: string, amount: number, note: string | null): Promise<void>;
  removeEntry(id: string): Promise<void>;
  /** Ghi nhận trên máy khoản nợ của đơn vừa bán (máy chủ đã ghi trong cùng giao dịch) */
  applyOrder(order: Order): void;
  removeOrderEntries(orderId: string): void;
}

const Ctx = createContext<DebtsState | null>(null);

export function DebtsProvider({ children }: { children: ReactNode }) {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [entries, setEntries] = useState<DebtEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setError(null);
    try {
      const [c, e] = await Promise.all([backend.list('customers'), backend.list('debts')]);
      setCustomers(c.sort((a, b) => a.name.localeCompare(b.name, 'vi')));
      setEntries(e.sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const addCustomer = useCallback(async (input: { name: string; phone?: string | null; note?: string | null }) => {
    const c = await backend.insert('customers', {
      id: newId(),
      name: input.name.trim(),
      phone: input.phone?.trim() || null,
      note: input.note?.trim() || null,
      createdAt: new Date().toISOString(),
    });
    setCustomers((list) => [...list, c].sort((a, b) => a.name.localeCompare(b.name, 'vi')));
    return c;
  }, []);

  const updateCustomer = useCallback(async (id: string, patch: Partial<Customer>) => {
    const c = await backend.update('customers', id, patch);
    setCustomers((list) => list.map((x) => (x.id === id ? c : x)));
  }, []);

  const removeCustomer = useCallback(async (id: string) => {
    if (backend.mode === 'local') for (const e of entries.filter((x) => x.customerId === id)) await backend.remove('debts', e.id);
    await backend.remove('customers', id);
    setCustomers((list) => list.filter((x) => x.id !== id));
    setEntries((list) => list.filter((x) => x.customerId !== id));
  }, [entries]);

  const addEntry = useCallback(async (customerId: string, amount: number, note: string | null) => {
    const e = await backend.insert('debts', {
      id: newId(),
      customerId,
      amount,
      note,
      orderId: null,
      createdAt: new Date().toISOString(),
    });
    setEntries((list) => [e, ...list]);
  }, []);

  const removeEntry = useCallback(async (id: string) => {
    await backend.remove('debts', id);
    setEntries((list) => list.filter((x) => x.id !== id));
  }, []);

  const applyOrder = useCallback((order: Order) => {
    if (order.payment !== 'debt' || !order.customerId) return;
    const e: DebtEntry = { id: order.id, customerId: order.customerId, amount: order.total, note: 'Mua hàng', orderId: order.id, createdAt: order.createdAt };
    setEntries((list) => (list.some((x) => x.id === e.id) ? list : [e, ...list]));
  }, []);

  const removeOrderEntries = useCallback((orderId: string) => setEntries((list) => list.filter((x) => x.orderId !== orderId)), []);

  const value = useMemo<DebtsState>(() => {
    const balances = new Map<string, number>();
    for (const e of entries) balances.set(e.customerId, (balances.get(e.customerId) ?? 0) + e.amount);
    const totalDebt = [...balances.values()].reduce((s, v) => s + Math.max(0, v), 0);
    return { customers, entries, balances, totalDebt, loading, error, reload, addCustomer, updateCustomer, removeCustomer, addEntry, removeEntry, applyOrder, removeOrderEntries };
  }, [customers, entries, loading, error, reload, addCustomer, updateCustomer, removeCustomer, addEntry, removeEntry, applyOrder, removeOrderEntries]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useDebts() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useDebts phải nằm trong DebtsProvider');
  return ctx;
}
