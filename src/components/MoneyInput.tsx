import { formatNumber, parseNumber } from '../lib/format';

/** Ô nhập số tiền có dấu chấm ngăn cách (12.000) và nút ".000" để gõ nhanh */
export function MoneyInput({
  value,
  onChange,
  placeholder = '0',
  thousands = true,
  ariaLabel,
  big = false,
}: {
  value: number | null;
  onChange: (v: number | null) => void;
  placeholder?: string;
  thousands?: boolean;
  ariaLabel?: string;
  big?: boolean;
}) {
  return (
    <div className="price-input">
      <input
        aria-label={ariaLabel}
        className={big ? 'big-num' : ''}
        value={value === null ? '' : formatNumber(value)}
        onChange={(e) => {
          const t = e.target.value.replace(/\D/g, '');
          onChange(t === '' ? null : parseNumber(t));
        }}
        inputMode="numeric"
        placeholder={placeholder}
        autoComplete="off"
        enterKeyHint="done"
      />
      {thousands && (
        <button type="button" className="btn small" onClick={() => onChange((value ?? 0) * 1000)} disabled={!value}>
          .000
        </button>
      )}
    </div>
  );
}
