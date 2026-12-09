import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { backend, flushOutbox } from '../data';
import { OUTBOX_EVENT, pendingOrders } from '../data/offline';
import type { Order } from '../data/types';
import { useDebts } from './debts';
import { useProducts } from './products';

interface SyncState {
  online: boolean;
  pending: number;
  syncing: boolean;
  syncNow(): Promise<void>;
  /** Ghi đơn: lưu + trừ kho + ghi nợ; mất mạng thì vào hàng đợi */
  recordOrder(order: Order): Promise<void>;
  deleteOrder(order: Order): Promise<void>;
}

const Ctx = createContext<SyncState | null>(null);

export function SyncProvider({ children }: { children: ReactNode }) {
  const products = useProducts();
  const debts = useDebts();
  const [online, setOnline] = useState(navigator.onLine);
  const [pending, setPending] = useState(0);
  const [syncing, setSyncing] = useState(false);

  const refreshPending = useCallback(async () => setPending((await pendingOrders()).length), []);

  const syncNow = useCallback(async () => {
    if (backend.mode !== 'cloud') return;
    setSyncing(true);
    try {
      const sent = await flushOutbox();
      if (sent) await Promise.all([products.reload(true), debts.reload()]);
    } catch {
      /* thử lại lần sau */
    } finally {
      setSyncing(false);
      void refreshPending();
    }
  }, [products, debts, refreshPending]);

  useEffect(() => {
    void refreshPending();
    void syncNow();
    const on = () => {
      setOnline(true);
      void syncNow();
    };
    const off = () => setOnline(false);
    const onOutbox = () => void refreshPending();
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    window.addEventListener(OUTBOX_EVENT, onOutbox);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
      window.removeEventListener(OUTBOX_EVENT, onOutbox);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const recordOrder = useCallback(
    async (order: Order) => {
      await backend.recordOrder(order);
      products.applyOrder(order, -1);
      debts.applyOrder(order);
    },
    [products, debts],
  );

  const deleteOrder = useCallback(
    async (order: Order) => {
      await backend.deleteOrder(order.id, true);
      products.applyOrder(order, 1);
      debts.removeOrderEntries(order.id);
    },
    [products, debts],
  );

  const value = useMemo(() => ({ online, pending, syncing, syncNow, recordOrder, deleteOrder }), [online, pending, syncing, syncNow, recordOrder, deleteOrder]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSync() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useSync phải nằm trong SyncProvider');
  return ctx;
}
