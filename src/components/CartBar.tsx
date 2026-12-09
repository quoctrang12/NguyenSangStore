import { Link } from 'react-router-dom';
import { formatMoney } from '../lib/format';
import { useCart } from '../state/cart';
import { Icon } from './Icon';

/** Thanh tổng tiền luôn hiện ở trang bán hàng */
export function CartBar() {
  const { active, totalQty, total, carts } = useCart();
  if (totalQty === 0) return null;
  return (
    <Link to="/gio-hang" className="cart-bar">
      <span className="cart-bar-info">
        <span className="cart-bar-name">
          <Icon name="cart" size={18} /> {carts.length > 1 ? active.name : 'Giỏ hàng'} · {totalQty} món
        </span>
        <strong>{formatMoney(total)}</strong>
      </span>
      <span className="cart-bar-go">
        Tính tiền <Icon name="next" size={18} />
      </span>
    </Link>
  );
}
