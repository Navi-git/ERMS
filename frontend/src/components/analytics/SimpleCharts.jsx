import React from 'react';

export function Sparkline({ data = [], color = '#10b981', height = 32 }) {
  if (!data || data.length < 2) {
    return (
      <div className="h-8 w-full flex items-end">
        <div className="w-full h-0.5 bg-slate-100 rounded" />
      </div>
    );
  }
  const width = 180;
  const max = Math.max(...data, 1);
  const min = Math.min(...data, 0);
  const range = max - min || 1;
  const pts = data.map((v, i) => {
    const x = (i / (data.length - 1)) * width;
    const y = height - 4 - ((v - min) / range) * (height - 8);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const areaPts = `0,${height} ${pts.join(' ')} ${width},${height}`;

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-8 overflow-visible" preserveAspectRatio="none">
      <polygon points={areaPts} fill={color} fillOpacity="0.12" />
      <polyline fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" points={pts.join(' ')} />
    </svg>
  );
}

export function DualLineAreaChart({
  data = [],
  primaryKey = 'primary',
  secondaryKey = 'secondary',
  primaryLabel = 'Current',
  secondaryLabel = 'Previous',
  primaryColor = '#0f172a',
  secondaryColor = '#94a3b8',
  labelKey = 'label',
  height = 220,
}) {
  if (!data || data.length === 0) {
    return (
      <div className="h-52 flex items-center justify-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-xl">
        No time-series data for this period.
      </div>
    );
  }

  const width = 640;
  const padL = 36;
  const padR = 16;
  const padT = 16;
  const padB = 28;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  const allVals = data.flatMap((d) => [Number(d[primaryKey] || 0), Number(d[secondaryKey] || 0)]);
  const maxVal = Math.max(...allVals, 1);

  const toCoords = (key) =>
    data.map((d, i) => {
      const x = padL + (data.length === 1 ? innerW / 2 : (i / (data.length - 1)) * innerW);
      const y = padT + innerH - (Number(d[key] || 0) / maxVal) * innerH;
      return { x, y, val: Number(d[key] || 0), label: d[labelKey] };
    });

  const p1 = toCoords(primaryKey);
  const p2 = toCoords(secondaryKey);
  const line1 = p1.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const line2 = p2.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const area1 = `${padL},${padT + innerH} ${line1} ${p1[p1.length - 1].x.toFixed(1)},${padT + innerH}`;

  const yTicks = [0, 0.25, 0.5, 0.75, 1];
  const step = Math.max(1, Math.ceil(data.length / 6));

  return (
    <div className="space-y-3">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-56 overflow-visible">
        {yTicks.map((t) => {
          const y = padT + innerH - t * innerH;
          const label = Math.round(maxVal * t);
          return (
            <g key={t}>
              <line x1={padL} y1={y} x2={width - padR} y2={y} stroke="#f1f5f9" strokeWidth="1" />
              <text x={padL - 8} y={y + 3} textAnchor="end" className="fill-slate-400 text-[10px]">
                {label >= 1000 ? `${(label / 1000).toFixed(1)}k` : label}
              </text>
            </g>
          );
        })}

        {secondaryKey && p2.length > 1 && (
          <polyline
            fill="none"
            stroke={secondaryColor}
            strokeWidth="2"
            strokeDasharray="4 4"
            points={line2}
          />
        )}

        {p1.length > 1 && <polygon points={area1} fill={primaryColor} fillOpacity="0.08" />}
        {p1.length > 1 && (
          <polyline fill="none" stroke={primaryColor} strokeWidth="2.5" strokeLinecap="round" points={line1} />
        )}

        {p1.map((pt, i) => (
          <g key={i}>
            {(p1.length <= 14 || i % step === 0 || i === p1.length - 1) && (
              <>
                <circle cx={pt.x} cy={pt.y} r="3" fill="#fff" stroke={primaryColor} strokeWidth="2" />
                <text x={pt.x} y={height - 6} textAnchor="middle" className="fill-slate-400 text-[10px]">
                  {pt.label}
                </text>
              </>
            )}
          </g>
        ))}
      </svg>

      <div className="flex items-center justify-center gap-6 text-xs text-slate-600">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: primaryColor }} />
          {primaryLabel}
        </span>
        {secondaryKey && (
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: secondaryColor }} />
            {secondaryLabel}
          </span>
        )}
      </div>
    </div>
  );
}

export function DonutChart({ segments = [], centerValue = '0', centerLabel = 'Total' }) {
  const total = segments.reduce((acc, s) => acc + (s.value || 0), 0);
  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  return (
    <div className="relative w-36 h-36 mx-auto">
      <svg viewBox="0 0 140 140" className="w-full h-full -rotate-90">
        <circle cx="70" cy="70" r={radius} fill="none" stroke="#f1f5f9" strokeWidth="18" />
        {total > 0 &&
          segments.map((seg) => {
            const frac = seg.value / total;
            const dash = frac * circumference;
            const el = (
              <circle
                key={seg.label}
                cx="70"
                cy="70"
                r={radius}
                fill="none"
                stroke={seg.color}
                strokeWidth="18"
                strokeDasharray={`${dash} ${circumference - dash}`}
                strokeDashoffset={-offset}
              />
            );
            offset += dash;
            return el;
          })}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-xl font-extrabold text-[#191c1e]">{centerValue}</span>
        <span className="text-[10px] font-bold uppercase tracking-wider text-[#71787e]">{centerLabel}</span>
      </div>
    </div>
  );
}
