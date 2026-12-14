import React, { useState, useRef } from 'react';
import { MoveHorizontal, Camera } from 'lucide-react';
import './PhotoCompareSlider.css';

/**
 * Tactile Before/After Progress Photo Comparison Slider inside an Obsidian gallery frame.
 * Works seamlessly with mouse drag, touch drag, and keyboard range scrubbing.
 */
const PhotoCompareSlider = ({
    beforeUrl,
    afterUrl,
    beforeLabel = 'Week 1',
    afterLabel = 'Latest',
}) => {
    const [position, setPosition] = useState(50);
    const frameRef = useRef(null);
    const draggingRef = useRef(false);

    const updateFromClientX = (clientX) => {
        if (!frameRef.current) return;
        const rect = frameRef.current.getBoundingClientRect();
        const pct = ((clientX - rect.left) / rect.width) * 100;
        setPosition(Math.max(4, Math.min(96, pct)));
    };

    const handlePointerDown = (e) => {
        draggingRef.current = true;
        e.currentTarget.setPointerCapture?.(e.pointerId);
        updateFromClientX(e.clientX);
    };

    const handlePointerMove = (e) => {
        if (!draggingRef.current) return;
        updateFromClientX(e.clientX);
    };

    const handlePointerUp = () => {
        draggingRef.current = false;
    };

    if (!afterUrl && !beforeUrl) {
        return (
            <div className="pcs-empty">
                <Camera size={18} strokeWidth={1.6} />
                <div>
                    <p className="pcs-empty-title">No progress photos yet</p>
                    <p className="pcs-empty-sub">When your client adds front photos in their weekly link, Week 1 vs. Latest aligns here automatically.</p>
                </div>
            </div>
        );
    }

    if (!beforeUrl || !afterUrl) {
        return (
            <div className="pcs-single">
                <span className="pcs-pill pcs-pill-right">{afterLabel}</span>
                <img src={afterUrl || beforeUrl} alt="Client progress" className="pcs-img" />
            </div>
        );
    }

    return (
        <div
            ref={frameRef}
            className="pcs-frame"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            role="slider"
            aria-label="Compare before and after progress photos"
            aria-valuemin={4}
            aria-valuemax={96}
            aria-valuenow={Math.round(position)}
            tabIndex={0}
            onKeyDown={(e) => {
                if (e.key === 'ArrowLeft') setPosition((p) => Math.max(4, p - 4));
                if (e.key === 'ArrowRight') setPosition((p) => Math.min(96, p + 4));
            }}
        >
            {/* Base layer: After / Latest */}
            <img src={afterUrl} alt={afterLabel} className="pcs-img" draggable={false} />

            {/* Clipped overlay: Before / Week 1 */}
            <div className="pcs-before-clip" style={{ clipPath: `inset(0 ${100 - position}% 0 0)` }}>
                <img src={beforeUrl} alt={beforeLabel} className="pcs-img" draggable={false} />
            </div>

            <span className="pcs-pill pcs-pill-left">{beforeLabel}</span>
            <span className="pcs-pill pcs-pill-right">{afterLabel}</span>

            {/* Vertical divider + minimal handle */}
            <div className="pcs-divider" style={{ left: `${position}%` }}>
                <div className="pcs-handle">
                    <MoveHorizontal size={14} strokeWidth={1.8} />
                </div>
            </div>
        </div>
    );
};

export default PhotoCompareSlider;
