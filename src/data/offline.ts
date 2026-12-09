import { createStore, del, entries, get, set } from 'idb-keyval';
import type { Backend, Order, TableName } from './types';

/**
 * Lớp bọc cho chế độ Supabase:
 *  - Mỗi lần tải danh sách thành công thì lưu bản sao trên máy → mất mạng vẫn xem được.
 *  - Bán hàng lúc mất mạng: đơn được giữ trong "hàng đợi" và tự gửi lên khi có mạng.
 */
const cacheStore = createStore('nss-cache', 'tables');
const outboxStore = createStore('nss-outbox', 'orders');
export const OUTBOX_EVENT = 'nss-outbox-change';

export function isNetworkError(e: unknown): boolean {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return true;
  const msg = e instanceof Error ? e.message : String(e);
  return /failed to fetch|networkerror|load failed|network request failed|fetch failed/i.test(msg);
}

export const offlineError = () => new Error('Đang mất mạng – thao tác này cần có kết nối Internet');

export async function cacheRows(table: TableName, rows: unknown[]) {
  try {
    await set(table, rows, cacheStore);
  } catch {
    /* bỏ qua */
  }
}

export async function pendingOrders(): Promise<Order[]> {
  try {
    return (await entries<string, Order>(outboxStore)).map(([, o]) => o);
  } catch {
    return [];
  }
}

const notify = () => window.dispatchEvent(new Event(OUTBOX_EVENT));

export function withOffline(b: Backend): Backend & { flush(): Promise<number> } {
  let flushing: Promise<number> | null = null;

  async function flush(): Promise<number> {
    if (flushing) return flushing;
    flushing = (async () => {
      let sent = 0;
      for (const o of await pendingOrders()) {
        try {
          await b.recordOrder(o);
          await del(o.id, outboxStore);
          sent++;
        } catch (e) {
          if (isNetworkError(e)) break;
          throw e;
        }
      }
      if (sent) notify();
      return sent;
    })().finally(() => {
      flushing = null;
    });
    return flushing;
  }

  function guard<A extends unknown[], R>(fn: (...a: A) => Promise<R>) {
    return async (...a: A) => {
      if (!navigator.onLine) throw offlineError();
      try {
        return await fn(...a);
      } catch (e) {
        throw isNetworkError(e) ? offlineError() : e;
      }
    };
  }

  return {
    ...b,
    flush,

    async list(table, opts) {
      try {
        const rows = await b.list(table, opts);
        if (!opts) void cacheRows(table, rows);
        return rows;
      } catch (e) {
        if (!isNetworkError(e)) throw e;
        if (table === 'orders') {
          const pend = await pendingOrders();
          return pend.filter((o) => (!opts?.from || o.createdAt >= opts.from) && (!opts?.to || o.createdAt < opts.to)) as never;
        }
        const cached = await get(table, cacheStore);
        if (cached) return cached as never;
        throw offlineError();
      }
    },

    get: guard(b.get),
    insert: guard(b.insert),
    upsert: guard(b.upsert),
    update: guard(b.update),
    remove: guard(b.remove),
    uploadImage: guard(b.uploadImage),
    deleteImage: guard(b.deleteImage),
    deleteOrder: guard(b.deleteOrder),

    async productSales(from) {
      try {
        return await b.productSales(from);
      } catch (e) {
        if (isNetworkError(e)) return {};
        throw e;
      }
    },

    async recordOrder(order) {
      const queue = async () => {
        await set(order.id, order, outboxStore);
        notify();
      };
      if (!navigator.onLine) return queue();
      try {
        await b.recordOrder(order);
      } catch (e) {
        if (isNetworkError(e)) return queue();
        throw e;
      }
    },
  };
}
