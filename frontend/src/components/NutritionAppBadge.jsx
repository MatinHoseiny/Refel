import React, { useId } from 'react';

/**
 * Unified Refel Nutrition Identity:
 * - One bespoke, precision-crafted instrument emblem (`NutritionImportEmblem`) for upload surfaces.
 * - One razor-sharp compact vector mark (`NutritionAppGlyph`) for coach & client data strips.
 */

/**
 * Bespoke hero emblem for the unified Food Log Import dropzone.
 * Matte Obsidian instrument tile + calibrated 3-macro precision dial + Refel capsule bars
 * + docked Deep Botanical ingest jewel. Designed specifically for Refel's editorial language.
 */
export const NutritionImportEmblem = ({ size = 56, className = '' }) => {
    const uid = useId().replace(/:/g, '');
    const bodyId = `${uid}-body`;
    const rimId = `${uid}-rim`;
    const sageId = `${uid}-sage`;

    return (
        <svg
            width={size}
            height={size}
            viewBox="0 0 60 60"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className={className}
            aria-hidden="true"
        >
            <defs>
                <linearGradient id={bodyId} x1="6" y1="4" x2="50" y2="54" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#1D2229" />
                    <stop offset="100%" stopColor="#0E1013" />
                </linearGradient>
                <linearGradient id={rimId} x1="8" y1="4" x2="48" y2="52" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#F6F3EE" stopOpacity="0.24" />
                    <stop offset="55%" stopColor="#F6F3EE" stopOpacity="0.06" />
                    <stop offset="100%" stopColor="#8FC0A9" stopOpacity="0.18" />
                </linearGradient>
                <linearGradient id={sageId} x1="28" y1="12" x2="42" y2="39" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#9ED0B9" />
                    <stop offset="100%" stopColor="#5D9E82" />
                </linearGradient>
            </defs>

            {/* Matte Obsidian precision housing */}
            <rect x="3" y="3" width="50" height="50" rx="15" fill={`url(#${bodyId})`} />
            <rect x="3.5" y="3.5" width="49" height="49" rx="14.5" stroke={`url(#${rimId})`} strokeWidth="1" />

            {/* Subtle outer calibrated dial ticks */}
            <circle
                cx="28"
                cy="28"
                r="19.5"
                stroke="#F6F3EE"
                strokeOpacity="0.16"
                strokeWidth="1"
                strokeDasharray="1.1 5.02"
                strokeLinecap="round"
            />

            {/* 3 mathematically balanced macro arcs (equal 22deg gaps, r=15.5) */}
            {/* Protein arc — Clinical Sage */}
            <path
                d="M 28 12.5 A 15.5 15.5 0 0 1 39.52 38.37"
                stroke={`url(#${sageId})`}
                strokeWidth="2.9"
                strokeLinecap="round"
            />
            {/* Carbs arc — Warm Bone Ivory */}
            <path
                d="M 34.79 41.93 A 15.5 15.5 0 0 1 12.84 31.22"
                stroke="#F6F3EE"
                strokeWidth="2.9"
                strokeLinecap="round"
            />
            {/* Fat / Fiber arc — Muted Slate Ivory */}
            <path
                d="M 12.74 25.31 A 15.5 15.5 0 0 1 22.19 13.63"
                stroke="#F6F3EE"
                strokeOpacity="0.34"
                strokeWidth="2.9"
                strokeLinecap="round"
            />

            {/* Center Refel capsule ledger bars (echoing the F1 brand mark) */}
            <rect x="21.5" y="22.8" width="13" height="2.6" rx="1.3" fill="#F6F3EE" />
            <rect x="21.5" y="27.2" width="9.6" height="2.6" rx="1.3" fill="#F6F3EE" fillOpacity="0.82" />
            <rect x="21.5" y="31.6" width="6.2" height="2.6" rx="1.3" fill="#8FC0A9" />
            <circle cx="33.2" cy="32.9" r="1.3" fill="#8FC0A9" fillOpacity="0.5" />

            {/* Docked Deep Botanical import jewel */}
            <circle
                cx="47.5"
                cy="47.5"
                r="9.5"
                fill="#2D6A4F"
                stroke="var(--drop-bg, #F6F3EE)"
                strokeWidth="2.2"
            />
            <path
                d="M47.5 51.2V44.2M44.6 46.8L47.5 43.9L50.4 46.8"
                stroke="#FAF8F4"
                strokeWidth="1.7"
                strokeLinecap="round"
                strokeLinejoin="round"
            />
        </svg>
    );
};

/**
 * Compact unified precision macro-ring mark for Coach Studio & Client Review Card strips.
 * Crisp at 14px-20px while echoing the hero NutritionImportEmblem geometry.
 */
export const NutritionAppGlyph = ({ size = 15, className = '' }) => (
    <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        aria-hidden="true"
    >
        {/* 3-segment calibrated macro dial */}
        <path
            d="M 12 3.5 A 8.5 8.5 0 0 1 18.32 17.69"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
        />
        <path
            d="M 15.73 19.64 A 8.5 8.5 0 0 1 3.69 13.77"
            stroke="currentColor"
            strokeOpacity="0.65"
            strokeWidth="1.9"
            strokeLinecap="round"
        />
        <path
            d="M 3.63 10.52 A 8.5 8.5 0 0 1 8.82 4.12"
            stroke="currentColor"
            strokeOpacity="0.32"
            strokeWidth="1.9"
            strokeLinecap="round"
        />
        {/* Inner Refel ledger micro-bars */}
        <rect x="8.6" y="9.4" width="6.8" height="1.5" rx="0.75" fill="currentColor" />
        <rect x="8.6" y="12.1" width="4.8" height="1.5" rx="0.75" fill="currentColor" fillOpacity="0.65" />
    </svg>
);

export default NutritionAppGlyph;
