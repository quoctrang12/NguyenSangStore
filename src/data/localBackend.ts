import { createStore, del, get, set, values, type UseStore } from 'idb-keyval';
import { blobToDataUrl } from '../lib/image';
import type { Backend, ListOptions, Order, TableName, Tables } from './types';
import { normalizeProduct } from './normalize';

/** Lưu ngay trong trình duyệt của điện thoại (IndexedDB) */
const stores: Record<TableName, UseStore> = {
  products: createStore('nguyen-sang-store', 'products'),
  orders: createStore('nss-orders', 'rows'),
  customers: createStore('nss-customers', 'rows'),
  debts: createStore('nss-debts', 'rows'),
  settings: createStore('nss-settings', 'rows'),
};

function inRange(createdAt: string | undefined, opts?: ListOptions) {
  if (!opts || !createdAt) return true;
  if (opts.from && createdAt < opts.from) return false;
  if (opts.to && createdAt >= opts.to) return false;
  return true;
}

async function list<K extends TableName>(table: K, opts?: ListOptions): Promise<Tables[K][]> {
  const rows = await values<Tables[K]>(stores[table]);
  const out = rows.filter((r) => inRange((r as { createdAt?: string }).createdAt, opts));
  return (table === 'products' ? out.map((p) => normalizeProduct(p as Tables['products'])) : out) as Tables[K][];
}

async function getRow<K extends TableName>(table: K, id: string) {
  return (await get<Tables[K]>(id, stores[table])) ?? null;
}

async function put<K extends TableName>(table: K, row: Tables[K]) {
  await set((row as { id: string }).id, row, stores[table]);
  return row;
}

async function adjustStock(order: Order, sign: 1 | -1) {
  for (const it of order.items) {
    const p = await getRow('products', it.productId);
    if (p && p.stock !== null && p.stock !== undefined) {
      await put('products', { ...p, stock: p.stock + sign * Math.round(it.qty * (it.unitQty || 1)), updatedAt: new Date().toISOString() });
    }
  }
}

export const localBackend: Backend = {
  mode: 'local',
  list,
  get: getRow,
  insert: put,
  upsert: put,

  async update(table, id, patch) {
    const cur = await getRow(table, id);
    if (!cur) throw new Error('Không tìm thấy dữ liệu');
    return put(table, { ...cur, ...patch });
  },

  async remove(table, id) {
    const cur = await getRow(table, id);
    await del(id, stores[table]);
    return cur;
  },

  async uploadImage(blob) {
    return { path: null, url: await blobToDataUrl(blob) };
  },

  async deleteImage() {},

  async recordOrder(order) {
    if (await getRow('orders', order.id)) return;
    await put('orders', order);
    await adjustStock(order, -1);
    if (order.payment === 'debt' && order.customerId) {
      await put('debts', {
        id: order.id,
        customerId: order.customerId,
        amount: order.total,
        note: 'Mua hàng',
        orderId: order.id,
        createdAt: order.createdAt,
      });
    }
  },

  async deleteOrder(id, restock) {
    const order = await getRow('orders', id);
    if (!order) return;
    if (restock) await adjustStock(order, 1);
    for (const d of await list('debts')) if (d.orderId === id) await del(d.id, stores.debts);
    await del(id, stores.orders);
  },

  async productSales(from) {
    const out: Record<string, number> = {};
    for (const o of await list('orders', { from })) {
      for (const it of o.items) out[it.productId] = (out[it.productId] ?? 0) + it.qty * (it.unitQty || 1);
    }
    return out;
  },
};
