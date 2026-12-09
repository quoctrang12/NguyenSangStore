import { useSync } from '../state/sync';
import { Icon } from './Icon';

/** Báo mất mạng / còn đơn chưa gửi lên máy chủ */
export function SyncBanner() {
  const { online, pending, syncing, syncNow } = useSync();
  if (online && pending === 0) return null;
  return (
    <div className={`sync-banner${online ? '' : ' offline'}`}>
      <Icon name={online ? 'refresh' : 'cloudOff'} size={18} />
      <span>
        {online ? `${pending} đơn chưa đồng bộ` : 'Đang mất mạng – vẫn bán được, đơn sẽ tự đồng bộ khi có mạng'}
        {!online && pending > 0 && ` (${pending} đơn chờ)`}
      </span>
      {online && (
        <button className="link-btn" disabled={syncing} onClick={() => void syncNow()}>
          {syncing ? 'Đang gửi…' : 'Gửi ngay'}
        </button>
      )}
    </div>
  );
}
