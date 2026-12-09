import { useMemo, useState } from 'react';
import { formatMoney, formatShort } from '../lib/format';

export interface Bar {
  label: string;
  /** Nhãn đầy đủ trong khung chi tiết */
  title: string;
  value: number;
  sub?: string;
}

const H = 180;
const PAD_L = 40;
const PAD_B = 22;
const PAD_T = 8;

/** Biểu đồ cột 1 dãy số liệu: chạm vào cột để xem số */
export function BarChart({ bars, ariaLabel }: { bars: Bar[]; ariaLabel: string }) {
  const [sel, setSel] = useState<number | null>(null);
  const W = 340;
  const max = Math.max(1, ...bars.map((b) => b.value));
  const ticks = useMemo(() => {
    const step = niceStep(max / 3);
    const out: number[] = [];
    for (let v = 0; v <= max + step * 0.01; v += step) out.push(v);
    return out;
  }, [max]);
  const top = ticks[ticks.length - 1] || 1;
  const plotW = W - PAD_L;
  const plotH = H - PAD_B - PAD_T;
  const slot = plotW / Math.max(1, bars.length);
  const barW = Math.max(2, Math.min(28, slot - 2));
  const labelEvery = Math.ceil(bars.length / 7);
  const y = (v: number) => PAD_T + plotH - (v / top) * plotH;

  return (
    <div className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={ariaLabel} onMouseLeave={() => setSel(null)}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD_L} x2={W} y1={y(t)} y2={y(t)} className="chart-grid" />
            <text x={PAD_L - 6} y={y(t)} className="chart-axis" textAnchor="end" dominantBaseline="middle">
              {formatShort(t)}
            </text>
          </g>
        ))}
        {bars.map((b, i) => {
          const x = PAD_L + i * slot + (slot - barW) / 2;
          const h = Math.max(b.value > 0 ? 2 : 0, (b.value / top) * plotH);
          const r = Math.min(4, barW / 2, h);
          const yTop = PAD_T + plotH - h;
          const yBase = PAD_T + plotH;
          return (
            <g key={i}>
              {h > 0 && (
                <path
                  className={`chart-bar${sel === i ? ' active' : ''}${sel !== null && sel !== i ? ' dim' : ''}`}
                  d={`M${x},${yBase} V${yTop + r} Q${x},${yTop} ${x + r},${yTop} H${x + barW - r} Q${x + barW},${yTop} ${x + barW},${yTop + r} V${yBase} Z`}
                />
              )}
              {/* vùng chạm lớn hơn cột để dễ bấm trên điện thoại */}
              <rect x={PAD_L + i * slot} y={PAD_T} width={slot} height={plotH} fill="transparent" onClick={() => setSel(sel === i ? null : i)} onMouseEnter={() => setSel(i)} />
              {i % labelEvery === 0 && (
                <text x={x + barW / 2} y={H - 6} className="chart-axis" textAnchor="middle">
                  {b.label}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      <div className="chart-tip" aria-live="polite">
        {sel !== null ? (
          <>
            <span className="muted">{bars[sel].title}</span> <strong>{formatMoney(bars[sel].value)}</strong>
            {bars[sel].sub && <span className="muted"> · {bars[sel].sub}</span>}
          </>
        ) : (
          <span className="muted small">Chạm vào cột để xem chi tiết</span>
        )}
      </div>
    </div>
  );
}

function niceStep(raw: number) {
  if (raw <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(raw));
  const n = raw / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
}
