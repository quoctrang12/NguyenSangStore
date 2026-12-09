/** Đơn vị bán khác (lốc, thùng…): qty = số đơn vị cơ bản, price = giá bán cả đơn vị */
export interface ProductUnit {
  name: string;
  qty: number;
  price: number;
}

export interface Product {
  id: string;
  name: string;
  /** Giá bán 1 đơn vị cơ bản (đồng) */
  price: number;
  imageUrl: string | null;
  imagePath?: string | null;
  barcode: string | null;
  category: string | null;
  /** Giá nhập 1 đơn vị cơ bản */
  cost: number | null;
  /** null = không theo dõi tồn kho */
  stock: number | null;
  lowStock: number | null;
  /** Tên đơn vị cơ bản: gói, chai, cái… */
  unit: string | null;
  units: ProductUnit[];
  createdAt: string;
  updatedAt: string;
}

export type ProductFields = Pick<Product, 'name' | 'price' | 'barcode' | 'category' | 'cost' | 'stock' | 'lowStock' | 'unit' | 'units'>;

export interface ProductInput extends ProductFields {
  /** Ảnh mới (đã nén). undefined = giữ nguyên ảnh cũ */
  image?: Blob;
  removeImage?: boolean;
}

export interface OrderItem {
  productId: string;
  name: string;
  /** null = đơn vị cơ bản */
  unitName: string | null;
  /** Số đơn vị cơ bản trong 1 đơn vị bán (gói = 1, lốc = 5…) */
  unitQty: number;
  /** Giá bán 1 đơn vị bán */
  price: number;
  /** Giá nhập 1 đơn vị bán (null nếu chưa nhập giá vốn) */
  cost: number | null;
  qty: number;
}

export type Payment = 'cash' | 'transfer' | 'debt';

export interface Order {
  id: string;
  createdAt: string;
  items: OrderItem[];
  subtotal: number;
  discount: number;
  total: number;
  costTotal: number | null;
  payment: Payment;
  customerId: string | null;
  customerName: string | null;
  paid: number | null;
  note: string | null;
}

export interface Customer {
  id: string;
  name: string;
  phone: string | null;
  note: string | null;
  createdAt: string;
}

/** amount > 0: ghi nợ thêm; amount < 0: khách trả */
export interface DebtEntry {
  id: string;
  customerId: string;
  amount: number;
  note: string | null;
  orderId: string | null;
  createdAt: string;
}

export interface ShopSettings {
  storeName: string;
  address: string;
  phone: string;
  bankBin: string;
  accountNo: string;
  accountName: string;
  lowStockDefault: number;
}

export const DEFAULT_SETTINGS: ShopSettings = {
  storeName: 'Tạp hoá Nguyễn Sang',
  address: '',
  phone: '',
  bankBin: '',
  accountNo: '',
  accountName: '',
  lowStockDefault: 5,
};

export interface SettingsRow {
  id: string;
  data: Partial<ShopSettings>;
}

export interface Tables {
  products: Product;
  orders: Order;
  customers: Customer;
  debts: DebtEntry;
  settings: SettingsRow;
}
export type TableName = keyof Tables;

export interface ListOptions {
  /** Lọc theo createdAt (ISO), dùng cho đơn hàng */
  from?: string;
  to?: string;
}

export interface Backend {
  mode: 'local' | 'cloud';
  list<K extends TableName>(table: K, opts?: ListOptions): Promise<Tables[K][]>;
  get<K extends TableName>(table: K, id: string): Promise<Tables[K] | null>;
  insert<K extends TableName>(table: K, row: Tables[K]): Promise<Tables[K]>;
  update<K extends TableName>(table: K, id: string, patch: Partial<Tables[K]>): Promise<Tables[K]>;
  upsert<K extends TableName>(table: K, row: Tables[K]): Promise<Tables[K]>;
  /** Trả về dòng vừa xoá (null nếu không có) */
  remove<K extends TableName>(table: K, id: string): Promise<Tables[K] | null>;
  uploadImage(blob: Blob): Promise<{ path: string | null; url: string }>;
  deleteImage(path: string | null | undefined): Promise<void>;
  /** Lưu đơn + trừ kho + ghi nợ (gửi lại nhiều lần vẫn chỉ tính 1 lần) */
  recordOrder(order: Order): Promise<void>;
  deleteOrder(id: string, restock: boolean): Promise<void>;
  /** productId -> số đơn vị cơ bản đã bán kể từ `from` */
  productSales(from: string): Promise<Record<string, number>>;
}
