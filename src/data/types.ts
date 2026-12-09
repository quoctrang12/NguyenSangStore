export interface Product {
  id: string;
  name: string;
  /** Giá bán, đơn vị đồng */
  price: number;
  imageUrl: string | null;
  /** Đường dẫn file ảnh trong kho (chỉ dùng ở chế độ Supabase) */
  imagePath?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ProductInput {
  name: string;
  price: number;
  /** Ảnh mới (đã nén). undefined = giữ nguyên ảnh cũ */
  image?: Blob;
  /** true = xoá ảnh hiện tại */
  removeImage?: boolean;
}

export interface ProductRepo {
  mode: 'local' | 'cloud';
  list(): Promise<Product[]>;
  create(input: ProductInput): Promise<Product>;
  update(prev: Product, input: ProductInput): Promise<Product>;
  remove(product: Product): Promise<void>;
}
