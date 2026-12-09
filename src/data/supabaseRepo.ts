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
      // Lấy đường dẫn ảnh hiện tại từ CSDL (không tin dữ liệu trên máy có thể đã cũ)
      let oldPath = prev.imagePath;
      if (input.image || input.removeImage) {
        const { data: cur } = await sb.from('products').select('image_path').eq('id', prev.id).single();
        if (cur) oldPath = (cur as Pick<Row, 'image_path'>).image_path;
      }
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
      if ((input.image || input.removeImage) && oldPath !== newImg?.path) await deleteImage(oldPath);
      return fromRow(data as Row);
    },

    async remove(product: Product) {
      // Lấy đường dẫn ảnh từ chính dòng vừa xoá để xoá đúng file ảnh
      const { data, error } = await sb.from('products').delete().eq('id', product.id).select('image_path');
      if (error) throw new Error(error.message);
      const paths = new Set((data as Pick<Row, 'image_path'>[]).map((r) => r.image_path));
      if (product.imagePath) paths.add(product.imagePath);
      for (const path of paths) await deleteImage(path);
    },
  };
}
