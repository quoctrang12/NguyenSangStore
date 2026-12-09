import { createStore, del, set, values } from 'idb-keyval';
import { blobToDataUrl } from '../lib/image';
import { newId } from '../lib/format';
import type { Product, ProductInput, ProductRepo } from './types';

const store = createStore('nguyen-sang-store', 'products');

/** Lưu ngay trong trình duyệt của điện thoại (IndexedDB). */
export const localRepo: ProductRepo = {
  mode: 'local',

  async list() {
    return values<Product>(store);
  },

  async create(input: ProductInput) {
    const now = new Date().toISOString();
    const product: Product = {
      id: newId(),
      name: input.name.trim(),
      price: input.price,
      imageUrl: input.image ? await blobToDataUrl(input.image) : null,
      createdAt: now,
      updatedAt: now,
    };
    await set(product.id, product, store);
    return product;
  },

  async update(prev: Product, input: ProductInput) {
    let imageUrl = prev.imageUrl;
    if (input.image) imageUrl = await blobToDataUrl(input.image);
    else if (input.removeImage) imageUrl = null;

    const product: Product = {
      ...prev,
      name: input.name.trim(),
      price: input.price,
      imageUrl,
      updatedAt: new Date().toISOString(),
    };
    await set(product.id, product, store);
    return product;
  },

  async remove(product: Product) {
    await del(product.id, store);
  },
};
