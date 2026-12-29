import type { DailyLog } from '../types/rehab';

interface TrendChartProps {
  logs: DailyLog[];
  flexionTargetDeg: number;
}

export function TrendChart({ logs, flexionTargetDeg }: TrendChartProps) {
  const recent = [...logs]
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-14);

  const hasData = recent.some((l) => l.flexionDeg !== null || l.painVas !== null);

  if (!hasData) {
    return (
      <div
        style={{
          padding: '24px 12px',
          textAlign: 'center',
          background: 'var(--bg-subtle)',
          borderRadius: 'var(--radius-sm)',
          color: 'var(--ink-muted)',
          fontSize: 13,
        }}
      >
        录入至少 1 天屈膝角度或疼痛评分后，这里会自动绘制恢复趋势曲线。
      </div>
    );
  }

  const width = 340;
  const height = 176;
  const padLeft = 32;
  const padRight = 24;
  const padTop = 16;
  const padBottom = 26;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const xForIndex = (i: number) => {
    if (recent.length <= 1) return padLeft + plotW / 2;
    return padLeft + (i / (recent.length - 1)) * plotW;
  };
  const yForFlex = (deg: number) => padTop + plotH - (Math.min(Math.max(deg, 0), 150) / 150) * plotH;
  const yForPain = (vas: number) => padTop + plotH - (Math.min(Math.max(vas, 0), 10) / 10) * plotH;

  const flexPts = recent
    .map((l, i) => (l.flexionDeg !== null ? { x: xForIndex(i), y: yForFlex(l.flexionDeg), v: l.flexionDeg } : null))
    .filter((p): p is { x: number; y: number; v: number } => p !== null);

  const painPts = recent
    .map((l, i) => (l.painVas !== null ? { x: xForIndex(i), y: yForPain(l.painVas), v: l.painVas } : null))
    .filter((p): p is { x: number; y: number; v: number } => p !== null);

  const targetY = yForFlex(flexionTargetDeg);

  return (
    <div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        style={{ width: '100%', height: 'auto', display: 'block' }}
        role="img"
        aria-label="屈膝角度与疼痛评分趋势图"
      >
        {[0, 50, 100, 150].map((deg) => {
          const y = yForFlex(deg);
          return (
            <g key={deg}>
              <line x1={padLeft} y1={y} x2={width - padRight} y2={y} stroke="#E8EEF4" strokeWidth={1} />
              <text x={padLeft - 6} y={y + 3} textAnchor="end" fontSize="9.5" fill="#64748B">
                {deg}°
              </text>
            </g>
          );
        })}

        {/* 阶段屈膝参考目标线 */}
        <line
          x1={padLeft}
          y1={targetY}
          x2={width - padRight}
          y2={targetY}
          stroke="#94C5CB"
          strokeWidth={1}
          strokeDasharray="3 3"
        />
        <text x={width - padRight} y={targetY - 4} textAnchor="end" fontSize="9" fill="#0F6B75">
          目标 {flexionTargetDeg}°
        </text>

        {/* 屈膝角度实线 */}
        {flexPts.length > 1 && (
          <polyline
            fill="none"
            stroke="#0F6B75"
            strokeWidth={2.2}
            strokeLinejoin="round"
            strokeLinecap="round"
            points={flexPts.map((p) => `${p.x},${p.y}`).join(' ')}
          />
        )}
        {flexPts.map((p, idx) => (
          <circle key={`f-${idx}`} cx={p.x} cy={p.y} r={3.2} fill="#0F6B75" />
        ))}

        {/* 疼痛 VAS 虚线 */}
        {painPts.length > 1 && (
          <polyline
            fill="none"
            stroke="#C2410C"
            strokeWidth={1.8}
            strokeDasharray="4 3"
            strokeLinejoin="round"
            strokeLinecap="round"
            points={painPts.map((p) => `${p.x},${p.y}`).join(' ')}
          />
        )}
        {painPts.map((p, idx) => (
          <circle key={`p-${idx}`} cx={p.x} cy={p.y} r={2.7} fill="#FFFFFF" stroke="#C2410C" strokeWidth={1.6} />
        ))}

        {/* X 轴首尾日期 */}
        <text x={padLeft} y={height - 6} fontSize="9.5" fill="#64748B">
          {recent[0].date.slice(5)}
        </text>
        {recent.length > 1 && (
          <text x={width - padRight} y={height - 6} textAnchor="end" fontSize="9.5" fill="#64748B">
            {recent[recent.length - 1].date.slice(5)}
          </text>
        )}
      </svg>

      <div className="row" style={{ justifyContent: 'space-between', marginTop: 6, fontSize: 12, color: 'var(--ink-secondary)' }}>
        <span className="row" style={{ gap: 6 }}>
          <span style={{ width: 12, height: 2.5, background: '#0F6B75', display: 'inline-block' }} />
          屈膝角度（左轴 0–150°）
        </span>
        <span className="row" style={{ gap: 6 }}>
          <span style={{ width: 12, height: 0, borderTop: '2px dashed #C2410C', display: 'inline-block' }} />
          疼痛 VAS（0–10）
        </span>
      </div>
    </div>
  );
}
