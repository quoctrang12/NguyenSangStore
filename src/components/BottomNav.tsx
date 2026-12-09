import { useEffect, useState } from 'react';
import { NavLink } from 'react-router-dom';
import { BACKUP_EVENT, getLastBackup } from '../lib/backup';
import { useCart } from '../state/cart';
import { useProducts } from '../state/products';
import { Icon } from './Icon';

const WEEK = 7 * 24 * 60 * 60 * 1000;

export function BottomNav() {
  const { totalQty } = useCart();
  const { products } = useProducts();
  const [last, setLast] = useState(getLastBackup);
  useEffect(() => {
    const onBackup = () => setLast(getLastBackup());
    window.addEventListener(BACKUP_EVENT, onBackup);
    return () => window.removeEventListener(BACKUP_EVENT, onBackup);
  }, []);
  const backupDue = products.length > 0 && (!last || Date.now() - new Date(last).getTime() > WEEK);
  const cls = ({ isActive }: { isActive: boolean }) => `nav-item${isActive ? ' active' : ''}`;

  return (
    <nav className="bottom-nav">
      <NavLink to="/" end className={cls}>
        <Icon name="box" />
        <span>Sản phẩm</span>
      </NavLink>
      <NavLink to="/them" className={cls}>
        <Icon name="plus" />
        <span>Thêm SP</span>
      </NavLink>
      <NavLink to="/gio-hang" className={cls}>
        <span className="nav-icon">
          <Icon name="cart" />
          {totalQty > 0 && <span className="badge">{totalQty > 99 ? '99+' : totalQty}</span>}
        </span>
        <span>Giỏ hàng</span>
      </NavLink>
      <NavLink to="/cai-dat" className={cls}>
        <span className="nav-icon">
          <Icon name="settings" />
          {backupDue && <span className="dot" aria-label="Nên sao lưu" />}
        </span>
        <span>Cài đặt</span>
      </NavLink>
    </nav>
  );
}
