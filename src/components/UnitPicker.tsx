import type { Product, ProductUnit } from '../data/types';
import { formatMoney } from '../lib/format';
import { Sheet } from './Sheet';

/** Chọn bán theo đơn vị nào: gói / lốc / thùng… */
export function UnitPicker({ product, onPick, onClose }: { product: Product; onPick: (u: ProductUnit | null) => void; onClose: () => void }) {
  return (
    <Sheet title={product.name} onClose={onClose}>
      <div className="stack">
        <button className="btn big unit-btn" onClick={() => onPick(null)}>
          <span>{product.unit || 'Lẻ'}</span>
          <strong>{formatMoney(product.price)}</strong>
        </button>
        {product.units.map((u) => (
          <button key={u.name} className="btn big unit-btn" onClick={() => onPick(u)}>
            <span>
              {u.name} <small className="muted">({u.qty} {product.unit || 'cái'})</small>
            </span>
            <strong>{formatMoney(u.price)}</strong>
          </button>
        ))}
      </div>
    </Sheet>
  );
}
