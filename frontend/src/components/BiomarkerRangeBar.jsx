import React from 'react'

/**
 * Parse a reference range string such as "30 - 100", "0.45-4.50", or "< 90"
 * into numeric bounds so we can position a biomarker accurately on an Oura-style calibration rail.
 */
function parseRange(rangeStr) {
    if (!rangeStr || typeof rangeStr !== 'string') return null
    const clean = rangeStr.replace(/,/g, '').trim()

    const dashMatch = clean.match(/(-?\d+(?:\.\d+)?)\s*[-–to]+\s*(-?\d+(?:\.\d+)?)/i)
    if (dashMatch) {
        const min = parseFloat(dashMatch[1])
        const max = parseFloat(dashMatch[2])
        if (!Number.isNaN(min) && !Number.isNaN(max) && max > min) {
            return { min, max }
        }
    }

    const ltMatch = clean.match(/^<\s*=?\s*(\d+(?:\.\d+)?)/)
    if (ltMatch) {
        const max = parseFloat(ltMatch[1])
        if (!Number.isNaN(max) && max > 0) return { min: 0, max }
    }

    return null
}

function parseNumeric(val) {
    if (val === null || val === undefined) return null
    const match = String(val).replace(/,/g, '').match(/-?\d+(?:\.\d+)?/)
    return match ? parseFloat(match[0]) : null
}

/**
 * Oura-inspired precision horizontal biomarker calibration bar.
 * Displays value, unit, previous delta (if present), standard vs. optimal band, and marker pip.
 */
export function BiomarkerRangeBar({
    name,
    category,
    value,
    unit = '',
    referenceRange = '',
    isAbnormal = false,
    previousValue = null,
    optimalBand = null, // optional [optMin, optMax]
    surface = 'dark', // 'dark' | 'light'
    compact = false,
    onAsk = null,
}) {
    const numVal = parseNumeric(value)
    const prevVal = parseNumeric(previousValue)
    const parsed = parseRange(referenceRange)

    // Compute scale geometry (0% .. 100%)
    let markerPct = isAbnormal ? 84 : 56
    let bandStartPct = 24
    let bandWidthPct = 52
    let statusLabel = isAbnormal ? 'Review' : 'Optimal'
    let statusTone = isAbnormal ? 'warning' : 'optimal'

    if (parsed && numVal !== null) {
        const span = parsed.max - parsed.min
        const scaleMin = Math.max(0, parsed.min - span * 0.35)
        const scaleMax = parsed.max + span * 0.35
        const totalSpan = Math.max(scaleMax - scaleMin, 0.0001)

        const optMin = optimalBand ? optimalBand[0] : parsed.min + span * 0.12
        const optMax = optimalBand ? optimalBand[1] : parsed.max - span * 0.12

        bandStartPct = Math.max(6, Math.min(84, ((optMin - scaleMin) / totalSpan) * 100))
        const bandEndPct = Math.max(bandStartPct + 12, Math.min(94, ((optMax - scaleMin) / totalSpan) * 100))
        bandWidthPct = bandEndPct - bandStartPct

        markerPct = Math.max(4, Math.min(96, ((numVal - scaleMin) / totalSpan) * 100))

        if (numVal < parsed.min) {
            statusLabel = 'Below range'
            statusTone = 'warning'
        } else if (numVal > parsed.max) {
            statusLabel = 'Above range'
            statusTone = 'danger'
        } else if (numVal >= optMin && numVal <= optMax) {
            statusLabel = 'Optimal'
            statusTone = 'optimal'
        } else {
            statusLabel = isAbnormal ? 'Sub-optimal' : 'In range'
            statusTone = isAbnormal ? 'warning' : 'optimal'
        }
    }

    let deltaText = null
    if (numVal !== null && prevVal !== null && prevVal !== numVal) {
        const diff = numVal - prevVal
        const formatted = Math.abs(diff) >= 10 ? Math.round(diff) : Number(diff.toFixed(1))
        deltaText = `${diff > 0 ? '+' : ''}${formatted}`
    }

    const isLight = surface === 'light'
    const palette = isLight
        ? {
            ink: '#13161A',
            muted: '#6C737E',
            track: 'rgba(19, 22, 26, 0.09)',
            band: 'rgba(45, 106, 79, 0.24)',
            optimal: '#2D6A4F',
            warning: '#9A5B13',
            danger: '#B64545',
            dotBorder: '#F6F3EE',
        }
        : {
            ink: '#F4F1EA',
            muted: '#88909B',
            track: 'rgba(244, 241, 234, 0.10)',
            band: 'rgba(143, 192, 169, 0.24)',
            optimal: '#8FC0A9',
            warning: '#D4A36A',
            danger: '#D97777',
            dotBorder: '#13161B',
        }

    const activeToneColor =
        statusTone === 'danger' ? palette.danger : statusTone === 'warning' ? palette.warning : palette.optimal

    return (
        <div
            style={{
                display: 'flex',
                flexDirection: 'column',
                gap: compact ? 7 : 10,
                padding: compact ? '10px 0' : '14px 16px',
                borderRadius: compact ? 0 : 14,
                background: compact ? 'transparent' : isLight ? '#FAF8F4' : 'rgba(244, 241, 234, 0.025)',
                border: compact ? 'none' : `1px solid ${isLight ? 'rgba(19,22,26,0.08)' : 'rgba(244,241,234,0.07)'}`,
            }}
        >
            <div
                className="refel-bio-top"
                style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'baseline',
                    flexWrap: 'wrap',
                    rowGap: 4,
                    columnGap: 10,
                }}
            >
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, minWidth: 0, flex: '1 1 auto' }}>
                    <span
                        style={{
                            color: palette.ink,
                            fontSize: compact ? 13 : 14,
                            fontWeight: 500,
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                        }}
                    >
                        {name}
                    </span>
                    {category && !compact && (
                        <span
                            className="refel-bio-category"
                            style={{
                                fontFamily: 'var(--font-mono)',
                                fontSize: 10,
                                letterSpacing: '0.1em',
                                textTransform: 'uppercase',
                                color: palette.muted,
                                whiteSpace: 'nowrap',
                            }}
                        >
                            {category}
                        </span>
                    )}
                </div>

                <div style={{ display: 'flex', alignItems: 'baseline', gap: 7, flexShrink: 0, marginLeft: 'auto' }}>
                    {deltaText && (
                        <span
                            className="tabular-nums"
                            style={{
                                fontFamily: 'var(--font-mono)',
                                fontSize: 11,
                                color: palette.muted,
                                padding: '1px 6px',
                                borderRadius: 999,
                                background: palette.track,
                            }}
                        >
                            {deltaText}
                        </span>
                    )}
                    <span
                        className="tabular-nums"
                        style={{ color: palette.ink, fontSize: compact ? 13 : 15, fontWeight: 600 }}
                    >
                        {value}
                        {unit ? <span style={{ color: palette.muted, fontWeight: 400, fontSize: 12, marginLeft: 3 }}>{unit}</span> : null}
                    </span>
                    <span
                        style={{
                            fontSize: 11,
                            fontWeight: 500,
                            color: activeToneColor,
                        }}
                    >
                        {statusLabel}
                    </span>
                </div>
            </div>

            {/* Calibration Slider Rail */}
            <div style={{ position: 'relative', height: 6, borderRadius: 999, background: palette.track }}>
                {/* Optimal Zone */}
                <div
                    style={{
                        position: 'absolute',
                        top: 0,
                        bottom: 0,
                        left: `${bandStartPct}%`,
                        width: `${bandWidthPct}%`,
                        borderRadius: 999,
                        background: palette.band,
                    }}
                />
                {/* Calibrated Marker Pip */}
                <div
                    style={{
                        position: 'absolute',
                        top: '50%',
                        left: `${markerPct}%`,
                        transform: 'translate(-50%, -50%)',
                        width: 11,
                        height: 11,
                        borderRadius: '50%',
                        background: activeToneColor,
                        border: `2px solid ${palette.dotBorder}`,
                        boxShadow: '0 1px 4px rgba(0,0,0,0.35)',
                    }}
                />
            </div>

            {/* Bottom Metadata Row */}
            {!compact && (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11, color: palette.muted }}>
                    <span className="tabular-nums" style={{ fontFamily: 'var(--font-mono)' }}>
                        Ref: {referenceRange || 'Standard range'}
                    </span>
                    {onAsk && (
                        <button
                            type="button"
                            onClick={onAsk}
                            style={{
                                background: 'transparent',
                                border: 'none',
                                color: palette.optimal,
                                fontSize: 11,
                                fontWeight: 500,
                                cursor: 'pointer',
                                padding: 0,
                            }}
                        >
                            Ask coach AI →
                        </button>
                    )}
                </div>
            )}
        </div>
    )
}

export default BiomarkerRangeBar
