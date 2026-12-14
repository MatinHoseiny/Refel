import React from 'react';
import { displayWeight } from '../utils/api';

/**
 * Pure SVG editorial sparkline — zero library bloat, tabular mono labels.
 */
const TrendSparkline = ({
    points = [],
    metric = 'weight',
    unit = 'kg',
    height = 84,
    accentColor = 'var(--accent-primary)',
}) => {
    const clean = points
        .map((p) => {
            const raw =
                metric === 'weight'
                    ? displayWeight(p.weight_kg, unit)
                    : metric === 'adherence'
                    ? p.training_adherence
                    : p.sleep_hours;
            return raw !== null && raw !== undefined ? { label: `W${p.week}`, date: p.date, val: Number(raw) } : null;
        })
        .filter(Boolean);

    if (clean.length < 2) {
        return (
            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', padding: '14px 0' }}>
                Submit at least 2 check-ins to plot trajectory.
            </div>
        );
    }

    const width = 460;
    const padX = 24;
    const padY = 18;
    const vals = clean.map((d) => d.val);
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const span = max - min || 1;

    const coords = clean.map((d, i) => {
        const x = padX + (i / (clean.length - 1)) * (width - padX * 2);
        const y = padY + (1 - (d.val - min) / span) * (height - padY * 2 - 14);
        return { ...d, x, y };
    });

    const linePath = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' ');
    const areaPath = `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(height - 14).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(height - 14).toFixed(1)} Z`;

    return (
        <svg viewBox={`0 0 ${width} ${height}`} width="100%" height={height} style={{ display: 'block', overflow: 'visible' }}>
            <defs>
                <linearGradient id={`sparkGrad-${metric}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={accentColor} stopOpacity="0.18" />
                    <stop offset="100%" stopColor={accentColor} stopOpacity="0.0" />
                </linearGradient>
            </defs>

            <path d={areaPath} fill={`url(#sparkGrad-${metric})`} />
            <path
                d={linePath}
                fill="none"
                stroke={accentColor}
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
            />

            {coords.map((c, idx) => {
                const isLast = idx === coords.length - 1;
                return (
                    <g key={c.label}>
                        <circle
                            cx={c.x}
                            cy={c.y}
                            r={isLast ? 4.5 : 3}
                            fill={isLast ? accentColor : 'var(--bg-elevated)'}
                            stroke={accentColor}
                            strokeWidth="2"
                        />
                        <text
                            x={c.x}
                            y={height - 2}
                            textAnchor="middle"
                            fontSize="9.5"
                            fontFamily="var(--font-mono)"
                            fill="var(--text-muted)"
                        >
                            {c.label}
                        </text>
                        {(idx === 0 || isLast) && (
                            <text
                                x={c.x}
                                y={c.y - 9}
                                textAnchor={idx === 0 ? 'start' : 'end'}
                                fontSize="10"
                                fontFamily="var(--font-mono)"
                                fontWeight="600"
                                fill="var(--text-primary)"
                            >
                                {metric === 'adherence' ? `${c.val}%` : c.val.toFixed(1)}
                            </text>
                        )}
                    </g>
                );
            })}
        </svg>
    );
};

export default TrendSparkline;
