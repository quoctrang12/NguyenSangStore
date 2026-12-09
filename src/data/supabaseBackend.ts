import type { SupabaseClient } from '@supabase/supabase-js';
import { newId } from '../lib/format';
import { normalizeProduct } from './normalize';
import type { Backend, TableName, Tables } from './types';

const BUCKET = 'product-images';
const PAGE = 1000;

const toSnake = (k: string) => k.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
const toCamel = (k: string) => k.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());

/** Chỉ đổi tên khoá cấp 1; dữ liệu jsonb bên trong (items, units, data) giữ nguyên */
function toRow(obj: object): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) if (v !== undefined) out[toSnake(k)] = v;
  return out;
}

function fromRow<K extends TableName>(table: K, row: Record<string, unknown>): Tables[K] {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(row)) out[toCamel(k)] = v;
  for (const k of ['price', 'cost', 'subtotal', 'discount', 'total', 'costTotal', 'paid', 'amount']) {
    if (out[k] !== null && out[k] !== undefined) out[k] = Number(out[k]);
  }
  if (table === 'products') return normalizeProduct(out as unknown as Tables['products']) as Tables[K];
  return out as unknown as Tables[K];
}

function fail(error: { message: string } | null): asserts error is null {
  if (error) throw new Error(error.message);
}

/** Lưu trên Supabase: dữ liệu dùng chung mọi thiết bị, cần đăng nhập. */
export function createSupabaseBackend(sb: SupabaseClient): Backend {
  return {
    mode: 'cloud',

    async list(table, opts) {
      const out: Tables[typeof table][] = [];
      for (let start = 0; ; start += PAGE) {
        let q = sb.from(table).select('*');
        if (opts?.from) q = q.gte('created_at', opts.from);
        if (opts?.to) q = q.lt('created_at', opts.to);
        if (table !== 'settings') q = q.order('created_at', { ascending: false }).order('id');
        const { data, error } = await q.range(start, start + PAGE - 1);
        fail(error);
        out.push(...(data as Record<string, unknown>[]).map((r) => fromRow(table, r)));
        if (data.length < PAGE) break;
      }
      return out;
    },

    async get(table, id) {
      const { data, error } = await sb.from(table).select('*').eq('id', id).maybeSingle();
      fail(error);
      return data ? fromRow(table, data) : null;
    },

    async insert(table, row) {
      const { data, error } = await sb.from(table).insert(toRow(row)).select().single();
      fail(error);
      return fromRow(table, data);
    },

    async upsert(table, row) {
      const { data, error } = await sb.from(table).upsert(toRow(row)).select().single();
      fail(error);
      return fromRow(table, data);
    },

    async update(table, id, patch) {
      const { data, error } = await sb.from(table).update(toRow(patch)).eq('id', id).select().single();
      fail(error);
      return fromRow(table, data);
    },

    async remove(table, id) {
      const { data, error } = await sb.from(table).delete().eq('id', id).select();
      fail(error);
      return data[0] ? fromRow(table, data[0]) : null;
    },

    async uploadImage(blob) {
      const path = `${newId()}.jpg`;
      const { error } = await sb.storage.from(BUCKET).upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' });
      if (error) throw new Error(`Tải ảnh lên thất bại: ${error.message}`);
      return { path, url: sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl };
    },

    async deleteImage(path) {
      if (path) await sb.storage.from(BUCKET).remove([path]);
    },

    async recordOrder(order) {
      const { error } = await sb.rpc('record_order', { o: order });
      fail(error);
    },

    async deleteOrder(id, restock) {
      const { error } = await sb.rpc('delete_order', { p_id: id, p_restock: restock });
      fail(error);
    },

    async productSales(from) {
      const { data, error } = await sb.rpc('product_sales', { p_from: from });
      fail(error);
      const out: Record<string, number> = {};
      for (const r of data as { product_id: string; qty: number }[]) out[r.product_id] = Number(r.qty);
      return out;
    },
  };
}
