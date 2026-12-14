import React from 'react'

/**
 * Official Refel Logo Mark (F1 — Calm Capsule RF)
 * Exact 100x100 vector geometry exported from Refel Brand Identity Studio.
 */
export function RefelMark({ size = 28, variant = 'dark', className = '' }) {
    const palette = {
        dark: { ink: '#F4F1EA', accent: '#8FC0A9' },
        light: { ink: '#13161A', accent: '#2D6A4F' },
        mono: { ink: 'currentColor', accent: 'currentColor' },
    }[variant] || { ink: '#F4F1EA', accent: '#8FC0A9' }

    return (
        <svg
            width={size}
            height={size}
            viewBox="0 0 100 100"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className={className}
            aria-hidden="true"
        >
            <rect x="20" y="20" width="58" height="13" rx="6.5" fill={palette.ink} />
            <rect x="20" y="43.5" width="48" height="13" rx="6.5" fill={palette.ink} />
            <path
                d="M 47.5 67 H 59.5 Q 62.5 67 64.5 69.3 L 71.8 77.6 Q 74.2 80 70.8 80 H 58.8 Q 55.8 80 53.8 77.7 L 46.5 69.4 Q 44.1 67 47.5 67 Z"
                fill={palette.accent}
            />
        </svg>
    )
}

export function RefelLockup({
    size = 28,
    variant = 'dark',
    showWordmark = true,
    subtitle = null,
    className = '',
}) {
    const textColor = variant === 'light' ? '#13161A' : '#F4F1EA'
    const subColor = variant === 'light' ? '#767D87' : '#8E95A0'

    return (
        <div
            className={`refel-lockup ${className}`}
            style={{ display: 'inline-flex', alignItems: 'center', gap: Math.max(8, Math.round(size * 0.34)) }}
        >
            <RefelMark size={size} variant={variant} />
            {showWordmark && (
                <div style={{ display: 'flex', flexDirection: 'column', lineHeight: 1 }}>
                    <span
                        style={{
                            fontFamily: 'var(--font-sans)',
                            fontSize: Math.max(13, Math.round(size * 0.52)),
                            fontWeight: 600,
                            letterSpacing: '0.28em',
                            marginRight: '-0.28em',
                            color: textColor,
                            textTransform: 'uppercase',
                        }}
                    >
                        REFEL
                    </span>
                    {subtitle && (
                        <span
                            style={{
                                fontFamily: 'var(--font-mono)',
                                fontSize: 10,
                                letterSpacing: '0.14em',
                                color: subColor,
                                textTransform: 'uppercase',
                                marginTop: 4,
                            }}
                        >
                            {subtitle}
                        </span>
                    )}
                </div>
            )}
        </div>
    )
}

export default RefelLockup
