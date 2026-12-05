import { useId } from 'react';

const fallback = [{ label: '', value: 0 }];

export function AreaChart({ data = fallback, height = 150, accent = '#1b5ce8', label = 'Trend' }) {
  const gradientId = useId();
  const points = data.length >= 2 ? data : [data[0] || fallback[0], data[0] || fallback[0]];
  const max = Math.max(...points.map((point) => point.value), 1);
  const width = 320;
  const usableHeight = height - 30;
  const step = width / Math.max(points.length - 1, 1);

  const coords = points.map((point, index) => ({
    x: index * step,
    y: usableHeight - (point.value / max) * (usableHeight - 16) + 6,
  }));

  const line = coords.map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x},${point.y}`).join(' ');
  const area = `${line} L${width},${usableHeight} L0,${usableHeight} Z`;

  return (
    <figure>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full"
        role="img"
        aria-label={`${label}: ${data.map((point) => `${point.label} ${point.value}`).join(', ')}`}
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={accent} stopOpacity="0.22" />
            <stop offset="100%" stopColor={accent} stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0.25, 0.5, 0.75].map((fraction) => (
          <line
            key={fraction}
            x1="0"
            x2={width}
            y1={usableHeight * fraction}
            y2={usableHeight * fraction}
            stroke="#e2e8f0"
            strokeWidth="1"
            strokeDasharray="3 5"
          />
        ))}
        <path d={area} fill={`url(#${gradientId})`} />
        <path d={line} fill="none" stroke={accent} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        {coords.map((point, index) => (
          <circle key={index} cx={point.x} cy={point.y} r="3" fill="#fff" stroke={accent} strokeWidth="2" vectorEffect="non-scaling-stroke" />
        ))}
      </svg>
      <div className="mt-2 flex justify-between text-[11px] text-ink-mute">
        {data.map((point) => (
          <span key={point.label}>{point.label}</span>
        ))}
      </div>
    </figure>
  );
}

export function BarChart({ data = [], height = 160, accent = '#169f99', label = 'Comparison' }) {
  if (!data.length) return null;
  const max = Math.max(...data.map((item) => item.value), 1);
  return (
    <figure>
      <div className="flex items-end gap-2" style={{ height }} role="img" aria-label={`${label}: ${data.map((item) => `${item.label} ${item.value}`).join(', ')}`}>
        {data.map((item) => (
          <div key={item.label} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
            <span className="text-[11px] font-semibold text-ink-soft">{item.value}</span>
            <div
              className="w-full rounded-t-md transition-all"
              style={{
                height: `${Math.max((item.value / max) * 100, 3)}%`,
                backgroundColor: item.color || accent,
              }}
            />
          </div>
        ))}
      </div>
      <div className="mt-2 flex gap-2">
        {data.map((item) => (
          <span key={item.label} className="flex-1 text-center text-[11px] text-ink-mute">
            {item.label}
          </span>
        ))}
      </div>
    </figure>
  );
}

export function DonutChart({ segments = [], size = 132, thickness = 14, centerValue, centerLabel }) {
  const total = segments.reduce((sum, segment) => sum + segment.value, 0) || 1;
  const radius = (size - thickness) / 2;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  return (
    <figure className="flex items-center gap-4">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label="Distribution">
          <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="#eef2f7" strokeWidth={thickness} />
          {segments.map((segment) => {
            const length = (segment.value / total) * circumference;
            const dash = `${length} ${circumference - length}`;
            const circle = (
              <circle
                key={segment.label}
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill="none"
                stroke={segment.color}
                strokeWidth={thickness}
                strokeDasharray={dash}
                strokeDashoffset={-offset}
                strokeLinecap="round"
                transform={`rotate(-90 ${size / 2} ${size / 2})`}
              />
            );
            offset += length;
            return circle;
          })}
        </svg>
        <div className="absolute inset-0 grid place-items-center text-center">
          <div>
            <p className="text-xl font-semibold text-ink">{centerValue ?? total}</p>
            {centerLabel && <p className="text-[10px] uppercase tracking-wide text-ink-mute">{centerLabel}</p>}
          </div>
        </div>
      </div>
      <figcaption className="min-w-0 space-y-1.5 text-xs">
        {segments.map((segment) => (
          <div key={segment.label} className="flex items-center gap-2">
            <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: segment.color }} />
            <span className="truncate text-ink-mute">{segment.label}</span>
            <span className="ml-auto pl-2 font-medium text-ink">{segment.value}</span>
          </div>
        ))}
      </figcaption>
    </figure>
  );
}
