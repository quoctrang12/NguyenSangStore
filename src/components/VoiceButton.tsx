import { useEffect, useRef, useState } from 'react';
import { listen, speechSupported } from '../lib/speech';
import { useToast } from '../state/toast';
import { Icon } from './Icon';

/** Nút micro: nói tên sản phẩm để tìm */
export function VoiceButton({ onText }: { onText: (t: string) => void }) {
  const [on, setOn] = useState(false);
  const stop = useRef<(() => void) | null>(null);
  const toast = useToast();
  useEffect(() => () => stop.current?.(), []);
  if (!speechSupported()) return null;
  return (
    <button
      type="button"
      className={`icon-btn small${on ? ' listening' : ''}`}
      aria-label={on ? 'Dừng nghe' : 'Tìm bằng giọng nói'}
      onClick={() => {
        if (on) return stop.current?.();
        setOn(true);
        stop.current = listen(onText, (err) => {
          setOn(false);
          if (err) toast(err);
        });
      }}
    >
      <Icon name="mic" size={20} />
    </button>
  );
}
