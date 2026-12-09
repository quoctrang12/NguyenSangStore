import { useEffect, useState } from 'react';
import { NavLink } from 'react-router-dom';
import { BACKUP_EVENT, getLastBackup } from '../lib/backup';
import { useCart } from '../state/cart';
import { useProducts } from '../state/products';
import { Icon, type IconName } from './Icon';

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

  const item = (to: string, icon: IconName, label: string, extra?: React.ReactNode) => (
    <NavLink to={to} end={to === '/'} className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}>
      <span className="nav-icon">
        <Icon name={icon} />
        {extra}
      </span>
      <span>{label}</span>
    </NavLink>
  );

  return (
    <nav className="bottom-nav">
      {item('/', 'box', 'Bán hàng')}
      {item('/gio-hang', 'cart', 'Giỏ hàng', totalQty > 0 && <span className="badge">{totalQty > 99 ? '99+' : totalQty}</span>)}
      {item('/so-no', 'book', 'Sổ nợ')}
      {item('/bao-cao', 'chart', 'Báo cáo')}
      {item('/cai-dat', 'settings', 'Cài đặt', backupDue && <span className="dot" aria-label="Nên sao lưu" />)}
    </nav>
  );
}
