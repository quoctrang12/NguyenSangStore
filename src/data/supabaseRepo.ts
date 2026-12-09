import type { SupabaseClient } from '@supabase/supabase-js';
import { newId } from '../lib/format';
import type { Product, ProductInput, ProductRepo } from './types';

const BUCKET = 'product-images';

interface Row {
  id: string;
  name: string;
  price: number;
  image_url: string | null;
  image_path: string | null;
  created_at: string;
  updated_at: string;
}

function fromRow(r: Row): Product {
  return {
    id: r.id,
    name: r.name,
    price: Number(r.price),
    imageUrl: r.image_url,
    imagePath: r.image_path,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

/** Lưu trên Supabase: dữ liệu dùng chung mọi thiết bị, cần đăng nhập. */
export function createSupabaseRepo(sb: SupabaseClient): ProductRepo {
  async function uploadImage(image: Blob) {
    const path = `${newId()}.jpg`;
    const { error } = await sb.storage.from(BUCKET).upload(path, image, {
      contentType: 'image/jpeg',
      cacheControl: '31536000',
    });
    if (error) throw new Error(`Tải ảnh lên thất bại: ${error.message}`);
    const { data } = sb.storage.from(BUCKET).getPublicUrl(path);
    return { path, url: data.publicUrl };
  }

  async function deleteImage(path?: string | null) {
    if (path) await sb.storage.from(BUCKET).remove([path]);
  }

  return {
    mode: 'cloud',

    async list() {
      const { data, error } = await sb.from('products').select('*');
      if (error) throw new Error(error.message);
      return (data as Row[]).map(fromRow);
    },

    async create(input: ProductInput) {
      const img = input.image ? await uploadImage(input.image) : null;
      const { data, error } = await sb
        .from('products')
        .insert({
          name: input.name.trim(),
          price: input.price,
          image_url: img?.url ?? null,
          image_path: img?.path ?? null,
        })
        .select()
        .single();
      if (error) {
        await deleteImage(img?.path);
        throw new Error(error.message);
      }
      return fromRow(data as Row);
    },

    async update(prev: Product, input: ProductInput) {
      const patch: Partial<Row> = {
        name: input.name.trim(),
        price: input.price,
        updated_at: new Date().toISOString(),
      };
      let newImg: { path: string; url: string } | null = null;
      if (input.image) {
        newImg = await uploadImage(input.image);
        patch.image_url = newImg.url;
        patch.image_path = newImg.path;
      } else if (input.removeImage) {
        patch.image_url = null;
        patch.image_path = null;
      }

      const { data, error } = await sb.from('products').update(patch).eq('id', prev.id).select().single();
      if (error) {
        await deleteImage(newImg?.path);
        throw new Error(error.message);
      }
      if (input.image || input.removeImage) await deleteImage(prev.imagePath);
      return fromRow(data as Row);
    },

    async remove(product: Product) {
      const { error } = await sb.from('products').delete().eq('id', product.id);
      if (error) throw new Error(error.message);
      await deleteImage(product.imagePath);
    },
  };
}
