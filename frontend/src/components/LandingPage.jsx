import React, { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, useScroll, useTransform, AnimatePresence } from 'framer-motion';
import {
    ArrowRight,
    ShieldCheck,
    Sliders,
    Mic,
    Link2,
    Check,
    FlaskConical,
    Lock,
    TrendingUp,
    Download,
    Smartphone,
    Laptop,
    X,
    Volume2,
    AlertTriangle,
} from 'lucide-react';
import { RefelLockup, RefelMark } from './RefelLogo';
import BiomarkerRangeBar from './BiomarkerRangeBar';
import { authAPI, setAuthSession } from '../utils/api';
import './LandingPage.css';

const SAMPLE_CHECKIN_KG = [
    { name: 'Body Weight', category: 'WEEK 06', value: '62.1', unit: 'kg', referenceRange: '60.0 - 66.0', optimalBand: [60.5, 63.0], previousValue: '62.7', isAbnormal: false },
    { name: 'Training Adherence', category: 'CONSISTENCY', value: '92', unit: '%', referenceRange: '60 - 100', optimalBand: [85, 100], previousValue: '90', isAbnormal: false },
    { name: 'Average Sleep', category: 'RECOVERY', value: '6.8', unit: 'hrs', referenceRange: '5.5 - 9.0', optimalBand: [7.0, 8.5], previousValue: '7.2', isAbnormal: true },
    { name: 'Nutrition Target', category: 'MACROS', value: '90', unit: '%', referenceRange: '60 - 100', optimalBand: [85, 100], previousValue: '88', isAbnormal: false },
];

const SAMPLE_CHECKIN_LB = [
    { name: 'Body Weight', category: 'WEEK 06', value: '136.9', unit: 'lb', referenceRange: '132.0 - 146.0', optimalBand: [133.4, 138.9], previousValue: '138.2', isAbnormal: false },
    { name: 'Training Adherence', category: 'CONSISTENCY', value: '92', unit: '%', referenceRange: '60 - 100', optimalBand: [85, 100], previousValue: '90', isAbnormal: false },
    { name: 'Average Sleep', category: 'RECOVERY', value: '6.8', unit: 'hrs', referenceRange: '5.5 - 9.0', optimalBand: [7.0, 8.5], previousValue: '7.2', isAbnormal: true },
    { name: 'Nutrition Target', category: 'MACROS', value: '90', unit: '%', referenceRange: '60 - 100', optimalBand: [85, 100], previousValue: '88', isAbnormal: false },
];

const STORY_WORDS =
    'Your clients hate clunky coaching apps. You hate spending four hours every Sunday clicking tabs and recording thirty Loom videos. Refel turns that weekend grind into forty-five calm minutes.'.split(' ');

function ScrollWord({ word, index, total, progress }) {
    const start = (index / total) * 0.78;
    const end = Math.min(1, start + 0.14);
    const opacity = useTransform(progress, [start, end], [0.16, 1]);
    const y = useTransform(progress, [start, end], [6, 0]);
    const clean = word.replace(/[.,]/g, '');
    const isHighlight = clean === 'Refel' || clean === 'forty-five' || clean === 'calm';

    return (
        <motion.span
            style={{ opacity, y }}
            className={`refel-story-word ${isHighlight ? 'is-accent' : ''}`}
        >
            {word}{' '}
        </motion.span>
    );
}

const CHAPTERS = [
    {
        num: '01',
        title: 'Clients submit in 90 seconds — zero app download',
        body: 'Send each client one private magic link over WhatsApp or SMS. They log weight, sleep, adherence, reflections, and progress photos straight from their phone browser.',
    },
    {
        num: '02',
        title: 'Review 30 clients in one keyboard-fast Speed Inbox',
        body: 'No tab-switching between forms, spreadsheets, and photo folders. Step through clients with J / K, inspect Week-over-Week deltas and aligned Before/After photos, and spot Silent-Drift churn early.',
    },
    {
        num: '03',
        title: 'Send an Apple-Health-grade Weekly Review Card',
        body: 'Record a crisp 45-second voice note instead of a 10-minute Loom, tap next week’s action chips, and hit Cmd+Enter. Clients get a branded link — and you see the exact minute they open it.',
    },
];

export function LandingPage() {
    const navigate = useNavigate();
    const [unitMode, setUnitMode] = useState('KG');
    const [activeChapter, setActiveChapter] = useState(0);
    const [demoLoading, setDemoLoading] = useState(false);
    const [videoFailed, setVideoFailed] = useState(false);
    const [showDownloadModal, setShowDownloadModal] = useState(false);
    const [waitlistEmail, setWaitlistEmail] = useState('');
    const [waitlistSaved, setWaitlistSaved] = useState(false);

    const heroTopRef = useRef(null);
    const { scrollYProgress: heroTopScroll } = useScroll({
        target: heroTopRef,
        offset: ['start start', 'end start'],
    });
    const heroBgY = useTransform(heroTopScroll, [0, 1], ['0%', '18%']);
    const heroBgOpacity = useTransform(heroTopScroll, [0, 0.85, 1], [1, 0.85, 0.55]);

    const heroStageRef = useRef(null);
    const { scrollYProgress: heroScroll } = useScroll({
        target: heroStageRef,
        offset: ['start end', 'end start'],
    });
    const stageScale = useTransform(heroScroll, [0, 0.42, 1], [0.93, 1.01, 0.98]);
    const stageY = useTransform(heroScroll, [0, 0.5, 1], [36, 0, -24]);
    const leftWingY = useTransform(heroScroll, [0, 0.5, 1], [72, 10, -28]);
    const leftWingX = useTransform(heroScroll, [0, 0.5], [-12, 0]);
    const rightWingY = useTransform(heroScroll, [0, 0.5, 1], [86, 18, -32]);
    const rightWingX = useTransform(heroScroll, [0, 0.5], [12, 0]);

    const editorialRef = useRef(null);
    const { scrollYProgress: editorialScroll } = useScroll({
        target: editorialRef,
        offset: ['start end', 'end start'],
    });
    const photoY = useTransform(editorialScroll, [0, 1], ['-8%', '8%']);
    const photoScale = useTransform(editorialScroll, [0, 0.5, 1], [1.08, 1.02, 1.06]);
    const overlayCardsY = useTransform(editorialScroll, [0, 1], [34, -34]);

    const privacyRef = useRef(null);
    const { scrollYProgress: privacyScroll } = useScroll({
        target: privacyRef,
        offset: ['start end', 'end start'],
    });
    const privacyPhotoY = useTransform(privacyScroll, [0, 1], ['-8%', '8%']);
    const privacyPhotoScale = useTransform(privacyScroll, [0, 0.5, 1], [1.08, 1.02, 1.06]);

    const manifestoRef = useRef(null);
    const { scrollYProgress: manifestoScroll } = useScroll({
        target: manifestoRef,
        offset: ['start 0.8', 'end 0.45'],
    });

    const activePanel = unitMode === 'KG' ? SAMPLE_CHECKIN_KG : SAMPLE_CHECKIN_LB;

    const handleLaunchDemo = async () => {
        try {
            setDemoLoading(true);
            const { data } = await authAPI.demo();
            setAuthSession(data.token, data.practitioner, data.media_token);
            navigate('/app');
        } catch (err) {
            console.error('Demo launch failed:', err);
            navigate('/auth');
        } finally {
            setDemoLoading(false);
        }
    };

    return (
        <div className="refel-landing">
            {/* Subtle Atmospheric Washes & Hairline Calibration Grid */}
            <div className="refel-landing-atmosphere" aria-hidden="true">
                <div className="refel-wash refel-wash-sage" />
                <div className="refel-wash refel-wash-stone" />
                <div className="refel-grid-lines" />
            </div>

            {/* Sticky Minimal Floating Navigation */}
            <header className="refel-nav-shell">
                <nav className="refel-nav">
                    <a href="#top" className="refel-nav-brand" aria-label="Refel Home">
                        <RefelLockup size={36} variant="light" />
                    </a>

                    <div className="refel-nav-links">
                        <a href="#performance">Retention</a>
                        <a href="#workflow">How it works</a>
                        <a href="#privacy">Privacy</a>
                        <a href="#pricing">Pricing</a>
                    </div>

                    <div className="refel-nav-actions">
                        <button
                            type="button"
                            className="refel-nav-link-btn refel-nav-getapp"
                            onClick={() => setShowDownloadModal(true)}
                        >
                            <Download size={13} />
                            <span>Get App</span>
                        </button>
                        <button
                            type="button"
                            className="refel-nav-link-btn"
                            onClick={() => navigate('/auth')}
                        >
                            Sign in
                        </button>
                        <button
                            type="button"
                            className="refel-pill-cta"
                            onClick={handleLaunchDemo}
                            disabled={demoLoading}
                        >
                            {demoLoading ? 'Opening...' : 'Live Demo'}
                            <ArrowRight size={14} />
                        </button>
                    </div>
                </nav>
            </header>

            {/* HERO SECTION — FULL-BLEED CINEMATIC WHOOP / APPLE HEALTH MOTION BACKDROP */}
            <section id="top" ref={heroTopRef} className="refel-hero-band">
                {/* Full-bleed real slow-motion HD athletic video backdrop (WHOOP caliber) */}
                <div className="refel-hero-cinema" aria-hidden="true">
                    <motion.div
                        className="refel-hero-cinema-media"
                        style={{ y: heroBgY, opacity: heroBgOpacity }}
                    >
                        {videoFailed ? (
                            <img
                                src="/images/refel-hero-motion.jpg"
                                alt=""
                                className="refel-hero-cinema-video"
                            />
                        ) : (
                            <video
                                className="refel-hero-cinema-video"
                                autoPlay
                                muted
                                loop
                                playsInline
                                preload="auto"
                                poster="/images/refel-hero-motion.jpg"
                                onError={() => setVideoFailed(true)}
                            >
                                <source src="/videos/refel-hero.mp4" type="video/mp4" />
                            </video>
                        )}
                    </motion.div>
                    <div className="refel-hero-cinema-scrim" />
                </div>

                <div className="refel-hero">
                <motion.div
                    className="refel-hero-copy"
                    initial={{ opacity: 0, y: 24 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.75, ease: [0.22, 1, 0.36, 1] }}
                >
                    <h1 className="refel-hero-title font-display">
                        Sunday check-ins in.
                        <br />
                        Calibrated <em>client clarity</em> out.
                    </h1>

                    <p className="refel-hero-subtitle">
                        Replace Google Forms, endless spreadsheet tabs, and 4-hour Loom marathons.
                        Clients check in via one zero-login link; you review 30 rosters in 45 minutes
                        and publish a branded Weekly Review Card with a 45-second voice note.
                    </p>

                    <div className="refel-hero-cta-row">
                        <button
                            type="button"
                            className="refel-btn-hero-sage"
                            onClick={handleLaunchDemo}
                            disabled={demoLoading}
                        >
                            {demoLoading ? 'Opening Coach Studio...' : 'Explore Live Studio'}
                            <ArrowRight size={16} />
                        </button>
                        <button
                            type="button"
                            className="refel-btn-hero-glass"
                            onClick={() => navigate('/auth?mode=register')}
                        >
                            Create Free Coach Studio
                        </button>
                    </div>

                    <div className="refel-hero-proof">
                        <span><Check size={13} /> Zero client app download</span>
                        <span><Check size={13} /> Silent-Drift churn alerts</span>
                        <span><Check size={13} /> Built-in 45s voice notes + optional labs</span>
                    </div>
                </motion.div>

                {/* OURA-INSPIRED 3-PANEL STAGGERED OBSIDIAN PRODUCT STAGE */}
                <div ref={heroStageRef} className="refel-stage-wrapper">
                    {/* Left Flank: 6-Week Progress Arc */}
                    <motion.div
                        className="refel-wing-card refel-wing-left"
                        style={{ y: leftWingY, x: leftWingX }}
                    >
                        <div className="refel-wing-top">
                            <span className="refel-mono-tag">6-WEEK ARC</span>
                            <TrendingUp size={14} color="#8FC0A9" />
                        </div>
                        <div className="refel-wing-metric font-display">
                            {unitMode === 'KG' ? '-3.3 kg' : '-7.3 lb'}
                        </div>
                        <p className="refel-wing-desc">
                            {unitMode === 'KG'
                                ? '65.4 → 62.1 kg across 6 consistent Sunday check-ins.'
                                : '144.2 → 136.9 lb across 6 consistent Sunday check-ins.'}
                        </p>
                        <svg viewBox="0 0 220 82" className="refel-sparkline" fill="none">
                            <line x1="8" y1="62" x2="212" y2="62" stroke="rgba(143,192,169,0.28)" strokeDasharray="3 4" />
                            <text x="160" y="76" fill="#8FC0A9" fontSize="8.5" fontFamily="JetBrains Mono, monospace">ON PACE</text>
                            <path
                                d="M 14 18 C 58 24, 92 34, 128 42 C 162 50, 186 55, 204 58"
                                stroke="#8FC0A9"
                                strokeWidth="2.4"
                                strokeLinecap="round"
                            />
                            <circle cx="14" cy="18" r="3.5" fill="#7C838E" />
                            <circle cx="112" cy="39" r="3.5" fill="#F4F1EA" />
                            <circle cx="204" cy="58" r="4.5" fill="#8FC0A9" />
                        </svg>
                        <div className="refel-wing-axis">
                            <span>Wk 1</span>
                            <span>Wk 3</span>
                            <span>Wk 6</span>
                        </div>
                    </motion.div>

                    {/* Center Hero: Live Interactive Obsidian Coach Studio Preview */}
                    <motion.div
                        className="refel-center-device"
                        style={{ scale: stageScale, y: stageY }}
                    >
                        <div className="refel-device-topbar">
                            <div className="refel-device-brand">
                                <RefelMark size={18} variant="dark" />
                                <span>REFEL SPEED INBOX</span>
                            </div>

                            {/* Live Interactive KG / LB Switcher right in the Hero */}
                            <div className="refel-unit-switch" role="group" aria-label="Weight unit">
                                <button
                                    type="button"
                                    className={unitMode === 'KG' ? 'active' : ''}
                                    onClick={() => setUnitMode('KG')}
                                >
                                    Metric · kg
                                </button>
                                <button
                                    type="button"
                                    className={unitMode === 'LB' ? 'active' : ''}
                                    onClick={() => setUnitMode('LB')}
                                >
                                    Imperial · lb
                                </button>
                            </div>
                        </div>

                        <div className="refel-device-client-bar">
                            <div>
                                <div className="refel-device-client-name">Maya Lin · Week 6 Check-In</div>
                                <div className="refel-device-client-meta">
                                    Fat Loss · 6-week streak · Before/After photos aligned
                                </div>
                            </div>
                            <span className="refel-optimal-chip">92% Adherence</span>
                        </div>

                        <div className="refel-device-sliders">
                            {activePanel.map((metric) => (
                                <BiomarkerRangeBar
                                    key={`${unitMode}-${metric.name}`}
                                    name={metric.name}
                                    category={metric.category}
                                    value={metric.value}
                                    unit={metric.unit}
                                    referenceRange={metric.referenceRange}
                                    optimalBand={metric.optimalBand}
                                    previousValue={metric.previousValue}
                                    isAbnormal={metric.isAbnormal}
                                    surface="dark"
                                />
                            ))}
                        </div>
                    </motion.div>

                    {/* Right Flank: Branded Warm Bone Ivory Shareable Client Review Card */}
                    <motion.div
                        className="refel-wing-card refel-wing-right"
                        style={{ y: rightWingY, x: rightWingX }}
                    >
                        <div className="refel-pdf-mini">
                            <div className="refel-pdf-mini-head">
                                <RefelLockup size={18} variant="light" />
                                <span>REVIEW CARD</span>
                            </div>
                            <div className="refel-pdf-mini-title font-display">
                                Week 6 Momentum
                            </div>
                            <div className="refel-pdf-mini-bars">
                                <BiomarkerRangeBar
                                    name="Weight"
                                    value={unitMode === 'KG' ? '62.1' : '136.9'}
                                    unit={unitMode === 'KG' ? 'kg' : 'lb'}
                                    referenceRange={unitMode === 'KG' ? '60 - 66' : '132 - 146'}
                                    optimalBand={unitMode === 'KG' ? [60.5, 63] : [133.4, 138.9]}
                                    surface="light"
                                    compact
                                />
                                <BiomarkerRangeBar
                                    name="Sleep"
                                    value="6.8"
                                    unit="hrs"
                                    referenceRange="5.5 - 9.0"
                                    optimalBand={[7.0, 8.5]}
                                    isAbnormal
                                    surface="light"
                                    compact
                                />
                            </div>
                            <div className="refel-pdf-mini-foot">
                                <Volume2 size={11} />
                                <span>0:42 Coach Voice Note · Viewed</span>
                            </div>
                        </div>
                    </motion.div>
                </div>
                </div>
            </section>

            {/* WHOOP / OURA FULL-BLEED CINEMATIC PARALLAX EDITORIAL SECTION */}
            <section id="performance" ref={editorialRef} className="refel-cinematic-band">
                <motion.div
                    className="refel-cinematic-photo-wrap"
                    style={{ y: photoY, scale: photoScale }}
                    aria-hidden="true"
                >
                    <img
                        src="/images/refel-dawn-athlete.png"
                        alt="Endurance athlete overlooking misty Nordic coast at dawn"
                        className="refel-cinematic-photo"
                    />
                </motion.div>
                <div className="refel-cinematic-scrim" aria-hidden="true" />

                <div className="refel-cinematic-grid">
                    <motion.div
                        className="refel-cinematic-copy"
                        initial={{ opacity: 0, y: 28 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true, amount: 0.3 }}
                        transition={{ duration: 0.7 }}
                    >
                        <div className="refel-mono-tag">STOP SILENT-DRIFT CHURN</div>
                        <h2 className="font-display">
                            Spot drifting clients two weeks before they cancel.
                        </h2>
                        <p>
                            Online clients rarely quit over one bad workout — they drift away quietly
                            when travel, broken sleep, and falling adherence pile up unseen. Refel
                            surfaces churn signals automatically at the top of your inbox so one
                            45-second voice note saves a $200/mo client.
                        </p>
                        <button
                            type="button"
                            className="refel-btn-sage"
                            onClick={handleLaunchDemo}
                            disabled={demoLoading}
                        >
                            <span>Inspect Live Speed Inbox</span>
                            <ArrowRight size={15} />
                        </button>
                    </motion.div>

                    <motion.div className="refel-floating-metrics" style={{ y: overlayCardsY }}>
                        <div className="refel-glass-stat">
                            <div className="refel-glass-stat-top">
                                <span>SILENT-DRIFT WATCH · MARCUS</span>
                                <span style={{ color: '#E2A958' }}>-30% ADHERENCE</span>
                            </div>
                            <div className="refel-glass-stat-val tabular-nums font-display">
                                55% <span>training</span>
                            </div>
                            <div className="refel-glass-rail">
                                <div className="refel-glass-opt" style={{ left: '62%', width: '32%' }} />
                                <div className="refel-glass-dot" style={{ left: '36%', background: '#E2A958' }} />
                            </div>
                            <div className="refel-glass-stat-sub">Sleep dipped to 5.4h · Travel stress 5/5 · Flagged automatically</div>
                        </div>

                        <div className="refel-glass-stat">
                            <div className="refel-glass-stat-top">
                                <span>ANTI-LOOM VOICE REVIEW</span>
                                <span className="is-sage">VIEWED 3H AGO</span>
                            </div>
                            <div className="refel-glass-stat-val tabular-nums font-display">
                                0:42 <span>voice note</span>
                            </div>
                            <div className="refel-glass-rail">
                                <div className="refel-glass-opt" style={{ left: '20%', width: '65%' }} />
                                <div className="refel-glass-dot" style={{ left: '72%', background: '#8FC0A9' }} />
                            </div>
                            <div className="refel-glass-stat-sub">30 client check-ins finished in 45 min instead of 4.5 hours</div>
                        </div>
                    </motion.div>
                </div>
            </section>

            {/* APPLE-HEALTH STYLE SCROLL-DRIVEN TEXT REVEAL MANIFESTO */}
            <section ref={manifestoRef} className="refel-manifesto-section">
                <div className="refel-manifesto-inner">
                    <div className="refel-mono-eyebrow">WHY COACHES SWITCH TO REFEL</div>
                    <p className="refel-manifesto-text font-display">
                        {STORY_WORDS.map((word, idx) => (
                            <ScrollWord
                                key={`${word}-${idx}`}
                                word={word}
                                index={idx}
                                total={STORY_WORDS.length}
                                progress={manifestoScroll}
                            />
                        ))}
                    </p>
                </div>
            </section>

            {/* STICKY SPLIT-SCREEN WORKFLOW STORYTELLING */}
            <section id="workflow" className="refel-workflow-section">
                <div className="refel-workflow-grid">
                    <div className="refel-chapters-col">
                        <div className="refel-mono-eyebrow">THREE-STEP WORKFLOW</div>
                        <h2 className="refel-section-heading font-display">
                            Built for speed every Sunday morning.
                        </h2>

                        <div className="refel-chapters-list">
                            {CHAPTERS.map((ch, idx) => (
                                <motion.button
                                    key={ch.num}
                                    type="button"
                                    className={`refel-chapter-item ${activeChapter === idx ? 'is-active' : ''}`}
                                    onClick={() => setActiveChapter(idx)}
                                    onViewportEnter={() => setActiveChapter(idx)}
                                    viewport={{ amount: 0.6 }}
                                >
                                    <span className="refel-chapter-num">{ch.num}</span>
                                    <div className="refel-chapter-copy">
                                        <h3>{ch.title}</h3>
                                        <p>{ch.body}</p>
                                    </div>
                                </motion.button>
                            ))}
                        </div>
                    </div>

                    <div className="refel-sticky-stage">
                        <div className="refel-workflow-photo-strip">
                            <img
                                src="/images/refel-coach-session.png"
                                alt="Coach reviewing weekly client progress in sunlit studio"
                            />
                            <div className="refel-workflow-photo-caption">
                                <span className="refel-mono-tag">REAL COACH WORKFLOW</span>
                                <span>Zero tab-switching. Zero Loom fatigue.</span>
                            </div>
                        </div>
                        <div className="refel-sticky-frame">
                            <AnimatePresence mode="wait">
                                {activeChapter === 0 && (
                                    <motion.div
                                        key="ch-0"
                                        className="refel-stage-panel"
                                        initial={{ opacity: 0, y: 18 }}
                                        animate={{ opacity: 1, y: 0 }}
                                        exit={{ opacity: 0, y: -14 }}
                                        transition={{ duration: 0.35 }}
                                    >
                                        <div className="refel-stage-header">
                                            <span className="refel-mono-tag">01 · ZERO-LOGIN MAGIC LINK</span>
                                            <span className="refel-pill-sage">90s Mobile Form</span>
                                        </div>
                                        <div className="refel-drop-mock">
                                            <Link2 size={24} color="#8FC0A9" />
                                            <div className="refel-drop-mock-title">refel.io/c/maya-lin-wk6</div>
                                            <div className="refel-drop-mock-sub">Weight, sleep, biofeedback, wins &amp; auto-compressed photos — no password</div>
                                        </div>
                                        <div className="refel-scrub-bar">
                                            <ShieldCheck size={15} color="#8FC0A9" />
                                            <span>Private tokenized URLs — photos never exposed publicly.</span>
                                        </div>
                                    </motion.div>
                                )}

                                {activeChapter === 1 && (
                                    <motion.div
                                        key="ch-1"
                                        className="refel-stage-panel"
                                        initial={{ opacity: 0, y: 18 }}
                                        animate={{ opacity: 1, y: 0 }}
                                        exit={{ opacity: 0, y: -14 }}
                                        transition={{ duration: 0.35 }}
                                    >
                                        <div className="refel-stage-header">
                                            <span className="refel-mono-tag">02 · SPEED INBOX + DRIFT RADAR</span>
                                            <Sliders size={15} color="#8FC0A9" />
                                        </div>
                                        <div className="refel-calibrate-stack">
                                            <BiomarkerRangeBar
                                                name="Maya Lin · Wk 6"
                                                category="ON PACE"
                                                value="92"
                                                unit="%"
                                                referenceRange="60 - 100"
                                                optimalBand={[85, 100]}
                                                previousValue="90"
                                                surface="dark"
                                            />
                                            <BiomarkerRangeBar
                                                name="Marcus Chen · Wk 5"
                                                category="DRIFT WATCH"
                                                value="55"
                                                unit="%"
                                                referenceRange="60 - 100"
                                                optimalBand={[85, 100]}
                                                previousValue="76"
                                                isAbnormal
                                                surface="dark"
                                            />
                                            <BiomarkerRangeBar
                                                name="Daniel Brooks · Wk 8"
                                                category="REVIEWED"
                                                value="96"
                                                unit="%"
                                                referenceRange="60 - 100"
                                                optimalBand={[85, 100]}
                                                previousValue="95"
                                                surface="dark"
                                            />
                                        </div>
                                    </motion.div>
                                )}

                                {activeChapter === 2 && (
                                    <motion.div
                                        key="ch-2"
                                        className="refel-stage-panel"
                                        initial={{ opacity: 0, y: 18 }}
                                        animate={{ opacity: 1, y: 0 }}
                                        exit={{ opacity: 0, y: -14 }}
                                        transition={{ duration: 0.35 }}
                                    >
                                        <div className="refel-stage-header">
                                            <span className="refel-mono-tag">03 · BRANDED REVIEW CARD</span>
                                            <Mic size={15} color="#8FC0A9" />
                                        </div>
                                        <div className="refel-deliverable-card">
                                            <div className="refel-deliverable-top">
                                                <RefelLockup size={20} variant="light" />
                                                <span className="refel-deliverable-practice">Vance Performance Studio</span>
                                            </div>
                                            <h4 className="font-display">Elite recovery — clear to push loading</h4>
                                            <p>
                                                7.9 hours of sleep paired with 96% training adherence is rare. Waist is trending down while squat numbers climb.
                                            </p>
                                            <div className="refel-deliverable-questions">
                                                <span>NEXT WEEK FOCUS · 2,550 KCAL · 190G PROTEIN</span>
                                                <ul>
                                                    <li>Add +2.5 kg to top back squat set</li>
                                                    <li>42-second coach voice note attached · Viewed 3h ago</li>
                                                </ul>
                                            </div>
                                        </div>
                                    </motion.div>
                                )}
                            </AnimatePresence>
                        </div>
                    </div>
                </div>
            </section>

            {/* CONTAINED ROUNDED OBSIDIAN PRIVACY & CRAFT BAND (harmonized with upper cinematic band) */}
            <section id="privacy" ref={privacyRef} className="refel-obsidian-band">
                <motion.div
                    className="refel-cinematic-photo-wrap"
                    style={{ y: privacyPhotoY, scale: privacyPhotoScale }}
                    aria-hidden="true"
                >
                    <img
                        src="/images/refel-studio-engine.jpg"
                        alt="Minimalist dark concrete Nordic strength studio overlooking misty mountains at dawn"
                        className="refel-obsidian-photo"
                    />
                </motion.div>
                <div className="refel-obsidian-scrim" aria-hidden="true" />

                <div className="refel-obsidian-inner">
                    <motion.div
                        className="refel-obsidian-header"
                        initial={{ opacity: 0, y: 24 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true, amount: 0.3 }}
                        transition={{ duration: 0.6 }}
                    >
                        <div className="refel-mono-tag">BUILT FOR REAL COACHING PRACTICE</div>
                        <h2 className="font-display">
                            Minimal surface. Serious engine underneath.
                        </h2>
                        <p>
                            Zero bloatware, zero lost drafts, and zero generic AI slop. Every metric
                            delta, churn flag, and photo alignment is deterministic and private.
                        </p>
                    </motion.div>

                    <div className="refel-pillars-grid">
                        {[
                            {
                                icon: <AlertTriangle size={20} />,
                                title: 'Deterministic Churn Radar',
                                desc: 'Flags overdue check-ins, >15% adherence drops, broken sleep, and unopened Review Cards before a client quietly cancels.',
                            },
                            {
                                icon: <Lock size={20} />,
                                title: 'Private Scoped Media',
                                desc: 'Client progress photos and voice notes are never mounted publicly — served strictly behind your coach session or their review link.',
                            },
                            {
                                icon: <FlaskConical size={20} />,
                                title: 'Quiet Optional Quarterly Labs',
                                desc: 'Working with physique or longevity clients? Open the tucked-away Labs drawer anytime for Zero-Retention biomarker tracking.',
                            },
                        ].map((item, idx) => (
                            <motion.div
                                key={item.title}
                                className="refel-pillar-card"
                                initial={{ opacity: 0, y: 22 }}
                                whileInView={{ opacity: 1, y: 0 }}
                                viewport={{ once: true, amount: 0.25 }}
                                transition={{ duration: 0.5, delay: idx * 0.08 }}
                            >
                                <div className="refel-pillar-icon">{item.icon}</div>
                                <h3>{item.title}</h3>
                                <p>{item.desc}</p>
                            </motion.div>
                        ))}
                    </div>
                </div>
            </section>

            {/* TRANSPARENT FLAT PRICING */}
            <section id="pricing" className="refel-pricing-section">
                <motion.div
                    className="refel-pricing-header"
                    initial={{ opacity: 0, y: 20 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.3 }}
                    transition={{ duration: 0.55 }}
                >
                    <div className="refel-mono-eyebrow">FLAT SELF-SERVE PRICING</div>
                    <h2 className="refel-section-heading font-display">
                        One saved client pays for the whole year.
                    </h2>
                    <p>No nickel-and-diming for voice notes, branding, or extra client add-ons.</p>
                </motion.div>

                <div className="refel-pricing-grid">
                    <div className="refel-price-card">
                        <div className="refel-price-tier">Solo Coach</div>
                        <div className="refel-price-amount tabular-nums">
                            $29 <span>/ month</span>
                        </div>
                        <p className="refel-price-note">For independent online gym and nutrition coaches scaling their roster.</p>
                        <ul>
                            <li><Check size={14} /> Up to 25 active clients</li>
                            <li><Check size={14} /> Zero-login mobile check-in links</li>
                            <li><Check size={14} /> Before/After photo slider &amp; autosave drafts</li>
                            <li><Check size={14} /> Built-in 45s voice notes &amp; Review Cards</li>
                        </ul>
                        <button
                            type="button"
                            className="refel-btn-ivory refel-full-btn"
                            onClick={() => navigate('/auth?mode=register')}
                        >
                            Start Free
                        </button>
                    </div>

                    <div className="refel-price-card is-featured">
                        <div className="refel-price-badge">MOST POPULAR</div>
                        <div className="refel-price-tier">Studio Unlimited</div>
                        <div className="refel-price-amount tabular-nums">
                            $59 <span>/ month</span>
                        </div>
                        <p className="refel-price-note">For established online coaches, physique prep teams, and studios.</p>
                        <ul>
                            <li><Check size={14} /> Unlimited clients &amp; weekly Review Cards</li>
                            <li><Check size={14} /> Custom practice branding &amp; accent identity</li>
                            <li><Check size={14} /> Silent-Drift Churn Radar &amp; open tracking</li>
                            <li><Check size={14} /> Quiet Optional Quarterly Labs drawer included</li>
                        </ul>
                        <button
                            type="button"
                            className="refel-btn-sage refel-full-btn"
                            onClick={handleLaunchDemo}
                            disabled={demoLoading}
                        >
                            {demoLoading ? 'Launching...' : 'Try Live Demo Studio'}
                            <ArrowRight size={15} />
                        </button>
                    </div>
                </div>
            </section>

            {/* CALM STUDIO ACCESS & DOWNLOAD APP BAND */}
            <section className="refel-access-section">
                <div className="refel-access-card">
                    <div className="refel-access-media">
                        <img
                            src="/images/refel-calm-studio.png"
                            alt="Minimalist travertine stone and frosted dark glass studio still life"
                        />
                    </div>
                    <div className="refel-access-body">
                        <div className="refel-mono-eyebrow">ACCESS REFEL ANYWHERE</div>
                        <h2 className="font-display">
                            Run Sunday reviews on desktop. Clients open on any phone.
                        </h2>
                        <p>
                            Your Coach Speed Studio runs at 60fps in any desktop browser today, while
                            clients never install an app — every check-in link and Weekly Review Card
                            opens natively in Safari or Chrome.
                        </p>
                        <div className="refel-access-actions">
                            <button
                                type="button"
                                className="refel-btn-obsidian"
                                onClick={() => navigate('/auth?mode=register')}
                            >
                                <Laptop size={15} />
                                <span>Open Web Studio</span>
                            </button>
                            <button
                                type="button"
                                className="refel-btn-ivory"
                                onClick={() => setShowDownloadModal(true)}
                            >
                                <Smartphone size={15} />
                                <span>Coach App Beta (iOS / macOS)</span>
                            </button>
                        </div>
                    </div>
                </div>
            </section>

            {/* FOOTER */}
            <footer className="refel-footer">
                <div className="refel-footer-inner">
                    <RefelLockup size={22} variant="light" />
                    <p className="refel-footer-disclaimer">
                        Refel is a weekly check-in, progress visualization, and client review studio for performance and nutrition coaches.
                    </p>
                    <span className="refel-footer-copy">© {new Date().getFullYear()} Refel</span>
                </div>
            </footer>

            {/* DOWNLOAD APP / ACCESS MODAL */}
            <AnimatePresence>
                {showDownloadModal && (
                    <motion.div
                        className="refel-dl-overlay"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        onClick={() => setShowDownloadModal(false)}
                    >
                        <motion.div
                            className="refel-dl-modal"
                            initial={{ opacity: 0, y: 18, scale: 0.97 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, y: 12, scale: 0.97 }}
                            onClick={(e) => e.stopPropagation()}
                        >
                            <div className="refel-dl-head">
                                <RefelLockup size={22} variant="dark" />
                                <button
                                    type="button"
                                    className="refel-dl-close"
                                    onClick={() => setShowDownloadModal(false)}
                                    aria-label="Close"
                                >
                                    <X size={16} />
                                </button>
                            </div>

                            <h3 className="font-display">Get Refel on every screen</h3>
                            <p className="refel-dl-sub">
                                The Coach Speed Studio is live on the web right now — and clients never need an app download. Native iOS &amp; macOS coach companion apps are in private beta.
                            </p>

                            <div className="refel-dl-options">
                                <button
                                    type="button"
                                    className="refel-dl-tile is-primary"
                                    onClick={() => {
                                        setShowDownloadModal(false);
                                        handleLaunchDemo();
                                    }}
                                >
                                    <Laptop size={18} />
                                    <div>
                                        <strong>Web Speed Studio (Live Now)</strong>
                                        <span>Keyboard-fast inbox on Mac, Windows &amp; iPad</span>
                                    </div>
                                    <ArrowRight size={15} />
                                </button>

                                <div className="refel-dl-tile">
                                    <Smartphone size={18} />
                                    <div>
                                        <strong>iOS &amp; macOS Coach Companion · Beta</strong>
                                        <span>Record voice reviews &amp; triage churn alerts on the move</span>
                                    </div>
                                </div>
                            </div>

                            {waitlistSaved ? (
                                <div className="refel-dl-confirmed">
                                    <Check size={15} />
                                    <span>You&apos;re on the iOS / macOS beta list — we&apos;ll send your TestFlight invite soon.</span>
                                </div>
                            ) : (
                                <form
                                    className="refel-dl-form"
                                    onSubmit={(e) => {
                                        e.preventDefault();
                                        if (waitlistEmail.trim()) setWaitlistSaved(true);
                                    }}
                                >
                                    <input
                                        type="email"
                                        required
                                        placeholder="Enter email for iOS TestFlight invite..."
                                        value={waitlistEmail}
                                        onChange={(e) => setWaitlistEmail(e.target.value)}
                                    />
                                    <button type="submit" className="refel-btn-sage">
                                        Join Beta
                                    </button>
                                </form>
                            )}
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}

export default LandingPage;
