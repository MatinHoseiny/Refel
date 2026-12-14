import React, { useEffect, useState, useRef } from 'react';
import { useParams, Link } from 'react-router-dom';
import { Camera, CheckCircle2, Loader2, ArrowRight, X } from 'lucide-react';
import {
    publicAPI,
    displayWeight,
    inputWeightToKg,
    compressImageFile,
    getApiErrorMessage,
} from '../utils/api';
import { RefelMark } from './RefelLogo';
import { NutritionImportEmblem } from './NutritionAppBadge';
import './ClientCheckInPage.css';

const SCORE_LEVELS = [1, 2, 3, 4, 5];

const ClientCheckInPage = () => {
    const { token } = useParams();
    const [loading, setLoading] = useState(true);
    const [notFound, setNotFound] = useState(false);
    const [meta, setMeta] = useState(null);
    const [submitting, setSubmitting] = useState(false);
    const [submittedInfo, setSubmittedInfo] = useState(null);
    const [error, setError] = useState('');

    // Form fields
    const [weightInput, setWeightInput] = useState('');
    const [waistCm, setWaistCm] = useState('');
    const [sleepHours, setSleepHours] = useState('7.2');
    const [energy, setEnergy] = useState(4);
    const [stress, setStress] = useState(2);
    const [digestion, setDigestion] = useState(4);
    const [trainingAdh, setTrainingAdh] = useState(85);
    const [nutritionAdh, setNutritionAdh] = useState(85);
    const [stepsAvg, setStepsAvg] = useState('');
    const [winsNote, setWinsNote] = useState('');
    const [strugglesNote, setStrugglesNote] = useState('');
    const [clientNote, setClientNote] = useState('');

    // Unified Nutrition Import (CSV or Weekly Summary Screenshot — auto-detected)
    const [detectedSource, setDetectedSource] = useState('other');
    const [manualMacroOpen, setManualMacroOpen] = useState(false);
    const [nutritionImportType, setNutritionImportType] = useState('');
    const [nutritionParsing, setNutritionParsing] = useState(false);
    const [nutritionStatusMsg, setNutritionStatusMsg] = useState('');
    const [nutritionError, setNutritionError] = useState('');
    const [nutritionCsvFile, setNutritionCsvFile] = useState(null);
    const [nutritionShotFile, setNutritionShotFile] = useState(null);
    const [nutritionShotPreview, setNutritionShotPreview] = useState(null);
    const [nutrAvgCal, setNutrAvgCal] = useState('');
    const [nutrAvgProt, setNutrAvgProt] = useState('');
    const [nutrAvgCarb, setNutrAvgCarb] = useState('');
    const [nutrAvgFat, setNutrAvgFat] = useState('');
    const [nutrAvgFiber, setNutrAvgFiber] = useState('');
    const [nutrDaysLogged, setNutrDaysLogged] = useState('');

    // Optional progress photos (client-side compressed before upload)
    const [photos, setPhotos] = useState({ front: null, side: null, back: null });
    const [previews, setPreviews] = useState({ front: null, side: null, back: null });
    const previewsRef = useRef(previews);
    previewsRef.current = previews;
    const nutrPreviewRef = useRef(nutritionShotPreview);
    nutrPreviewRef.current = nutritionShotPreview;

    useEffect(() => {
        return () => {
            Object.values(previewsRef.current).forEach((url) => {
                if (url) URL.revokeObjectURL(url);
            });
            if (nutrPreviewRef.current) URL.revokeObjectURL(nutrPreviewRef.current);
        };
    }, []);

    useEffect(() => {
        let active = true;
        publicAPI
            .getCheckinForm(token)
            .then(({ data }) => {
                if (!active) return;
                setMeta(data);
                if (data.last_checkin?.weight_kg) {
                    setWeightInput(String(displayWeight(data.last_checkin.weight_kg, data.brand.default_unit)));
                }
            })
            .catch(() => {
                if (active) setNotFound(true);
            })
            .finally(() => {
                if (active) setLoading(false);
            });
        return () => {
            active = false;
        };
    }, [token]);

    const handlePhotoPick = async (slot, e) => {
        const raw = e.target.files?.[0];
        if (!raw) return;
        const compressed = await compressImageFile(raw, 1400, 0.84);
        setPhotos((prev) => ({ ...prev, [slot]: compressed }));
        setPreviews((prev) => {
            if (prev[slot]) URL.revokeObjectURL(prev[slot]);
            return { ...prev, [slot]: URL.createObjectURL(compressed) };
        });
    };

    const clearNutritionImport = () => {
        setDetectedSource('other');
        setManualMacroOpen(false);
        setNutritionImportType('');
        setNutritionStatusMsg('');
        setNutritionError('');
        setNutritionCsvFile(null);
        setNutritionShotFile(null);
        if (nutritionShotPreview) URL.revokeObjectURL(nutritionShotPreview);
        setNutritionShotPreview(null);
        setNutrAvgCal('');
        setNutrAvgProt('');
        setNutrAvgCarb('');
        setNutrAvgFat('');
        setNutrAvgFiber('');
        setNutrDaysLogged('');
    };

    const handleNutritionFilePick = async (e) => {
        const rawFile = e.target.files?.[0];
        e.target.value = '';
        if (!rawFile) return;

        setNutritionError('');
        setNutritionStatusMsg('');
        setNutritionParsing(true);

        const isCsv =
            rawFile.name.toLowerCase().endsWith('.csv') ||
            rawFile.type === 'text/csv' ||
            rawFile.type === 'application/vnd.ms-excel';

        try {
            let fileToSend = rawFile;
            if (isCsv) {
                setNutritionCsvFile(rawFile);
                setNutritionShotFile(null);
                if (nutritionShotPreview) {
                    URL.revokeObjectURL(nutritionShotPreview);
                    setNutritionShotPreview(null);
                }
                setNutritionImportType('csv');
            } else {
                fileToSend = await compressImageFile(rawFile, 1400, 0.86);
                setNutritionShotFile(fileToSend);
                setNutritionCsvFile(null);
                if (nutritionShotPreview) URL.revokeObjectURL(nutritionShotPreview);
                setNutritionShotPreview(URL.createObjectURL(fileToSend));
                setNutritionImportType('screenshot');
            }

            const fd = new FormData();
            fd.append('source', 'other');
            fd.append('file', fileToSend);

            const { data } = await publicAPI.parseNutrition(token, fd);
            const p = data.parsed || {};
            const resolvedSource = p.source || 'other';
            setDetectedSource(resolvedSource);
            if (p.avg_calories != null) setNutrAvgCal(String(p.avg_calories));
            if (p.avg_protein_g != null) setNutrAvgProt(String(p.avg_protein_g));
            if (p.avg_carbs_g != null) setNutrAvgCarb(String(p.avg_carbs_g));
            if (p.avg_fat_g != null) setNutrAvgFat(String(p.avg_fat_g));
            if (p.avg_fiber_g != null) setNutrAvgFiber(String(p.avg_fiber_g));
            if (p.days_logged != null) setNutrDaysLogged(String(p.days_logged));

            if (isCsv) {
                setNutritionStatusMsg(
                    `Parsed ${p.days_logged || 1} logged day${p.days_logged === 1 ? '' : 's'} from your CSV — verify or adjust below.`
                );
            } else if (p.ocr_used && (p.avg_calories != null || p.avg_protein_g != null)) {
                setNutritionStatusMsg('Screenshot attached & weekly averages extracted — verify below.');
            } else {
                setNutritionStatusMsg('Screenshot attached for your coach. Optionally enter your 7-day averages below.');
            }
        } catch (err) {
            setNutritionError(getApiErrorMessage(err, 'Could not read that file. Upload a .csv export or JPG/PNG screenshot.'));
            if (isCsv) {
                setNutritionCsvFile(null);
                setNutritionImportType('');
            }
        } finally {
            setNutritionParsing(false);
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (submitting) return;
        setError('');
        setSubmitting(true);

        try {
            const unit = meta?.brand?.default_unit || 'kg';
            const fd = new FormData();
            if (weightInput !== '') fd.append('weight_kg', inputWeightToKg(weightInput, unit));
            if (waistCm !== '') fd.append('waist_cm', waistCm);
            if (sleepHours !== '') fd.append('sleep_hours', sleepHours);
            fd.append('energy_score', String(energy));
            fd.append('stress_score', String(stress));
            fd.append('digestion_score', String(digestion));
            fd.append('training_adherence', String(trainingAdh));
            fd.append('nutrition_adherence', String(nutritionAdh));
            if (stepsAvg !== '') fd.append('steps_avg', stepsAvg);
            fd.append('wins_note', winsNote);
            fd.append('struggles_note', strugglesNote);
            fd.append('client_note', clientNote);

            const hasNutrData = Boolean(
                nutritionCsvFile ||
                    nutritionShotFile ||
                    nutrAvgCal !== '' ||
                    nutrAvgProt !== ''
            );
            if (hasNutrData) {
                fd.append('nutrition_source', detectedSource);
                if (nutritionImportType) fd.append('nutrition_import_type', nutritionImportType);
                if (nutrAvgCal !== '') fd.append('nutrition_avg_calories', nutrAvgCal);
                if (nutrAvgProt !== '') fd.append('nutrition_avg_protein_g', nutrAvgProt);
                if (nutrAvgCarb !== '') fd.append('nutrition_avg_carbs_g', nutrAvgCarb);
                if (nutrAvgFat !== '') fd.append('nutrition_avg_fat_g', nutrAvgFat);
                if (nutrAvgFiber !== '') fd.append('nutrition_avg_fiber_g', nutrAvgFiber);
                if (nutrDaysLogged !== '') fd.append('nutrition_days_logged', nutrDaysLogged);
                if (nutritionCsvFile) fd.append('nutrition_csv', nutritionCsvFile);
                if (nutritionShotFile) fd.append('nutrition_screenshot', nutritionShotFile);
            }

            if (photos.front) fd.append('photo_front', photos.front);
            if (photos.side) fd.append('photo_side', photos.side);
            if (photos.back) fd.append('photo_back', photos.back);

            const { data } = await publicAPI.submitCheckin(token, fd);
            setSubmittedInfo(data);
        } catch (err) {
            setError(getApiErrorMessage(err, 'Could not submit check-in. Please verify your entries.'));
        } finally {
            setSubmitting(false);
        }
    };

    if (loading) {
        return (
            <div className="ccp-shell ccp-center">
                <Loader2 size={24} className="refel-spin" />
            </div>
        );
    }

    if (notFound || !meta) {
        return (
            <div className="ccp-shell ccp-center">
                <div className="ccp-card ccp-narrow">
                    <h1>Link unavailable</h1>
                    <p>This check-in link is invalid or has been refreshed by your coach. Ask your coach for your updated link.</p>
                </div>
            </div>
        );
    }

    const brand = meta.brand;
    const unit = brand.default_unit || 'kg';
    const accent = brand.brand_color || '#2D6A4F';
    const showMacroFields = Boolean(
        manualMacroOpen || nutritionImportType || nutritionShotPreview || nutrAvgCal !== '' || nutrAvgProt !== ''
    );

    if (submittedInfo) {
        return (
            <div className="ccp-shell ccp-center" style={{ '--brand-accent': accent }}>
                <div className="ccp-card ccp-narrow ccp-done">
                    <div className="ccp-done-icon">
                        <CheckCircle2 size={28} strokeWidth={1.6} />
                    </div>
                    <span className="ccp-kicker">{brand.practice_name}</span>
                    <h1>Week {submittedInfo.week_number} Check-In Sent</h1>
                    <p>
                        Nice work, {meta.client.first_name}. {brand.coach_name} has your metrics and will send your Weekly Review Card shortly.
                    </p>
                    {meta.latest_review_token && (
                        <Link to={`/r/${meta.latest_review_token}`} className="ccp-btn-secondary">
                            View Last Week’s Review Card <ArrowRight size={14} />
                        </Link>
                    )}
                </div>
            </div>
        );
    }

    return (
        <div className="ccp-shell" style={{ '--brand-accent': accent }}>
            <div className="ccp-container">
                {/* Brand Masthead */}
                <header className="ccp-header">
                    <div className="ccp-brand-row">
                        <span className="ccp-brand-dot" />
                        <span className="ccp-brand-name">{brand.practice_name}</span>
                        {meta.latest_review_token && (
                            <Link to={`/r/${meta.latest_review_token}`} className="ccp-last-review-link">
                                Last Review <ArrowRight size={12} />
                            </Link>
                        )}
                    </div>
                    <h1>
                        Week {meta.client.next_week_number} Check-In, <em>{meta.client.first_name}</em>
                    </h1>
                    <p className="ccp-sub">
                        Takes about 90 seconds — no app download or login needed.
                        {meta.last_checkin?.weight_kg ? (
                            <span className="ccp-prev-chip">
                                Last week: {displayWeight(meta.last_checkin.weight_kg, unit)} {unit}
                            </span>
                        ) : null}
                    </p>
                </header>

                <form className="ccp-form" onSubmit={handleSubmit}>
                    {/* Core Numbers */}
                    <section className="ccp-card">
                        <span className="ccp-section-kicker">01 · Core Metrics</span>
                        <div className="ccp-grid-3">
                            <div className="ccp-field">
                                <label>Morning Weight ({unit})</label>
                                <input
                                    type="number"
                                    step="0.1"
                                    placeholder={unit === 'lb' ? '154.0' : '70.0'}
                                    value={weightInput}
                                    onChange={(e) => setWeightInput(e.target.value)}
                                />
                            </div>
                            <div className="ccp-field">
                                <label>Avg Sleep (hrs)</label>
                                <input
                                    type="number"
                                    step="0.1"
                                    min="1"
                                    max="16"
                                    value={sleepHours}
                                    onChange={(e) => setSleepHours(e.target.value)}
                                />
                            </div>
                            <div className="ccp-field">
                                <label>Waist (cm · opt)</label>
                                <input
                                    type="number"
                                    step="0.1"
                                    placeholder="74.0"
                                    value={waistCm}
                                    onChange={(e) => setWaistCm(e.target.value)}
                                />
                            </div>
                        </div>

                        {/* Adherence Sliders */}
                        <div className="ccp-slider-grid">
                            <div className="ccp-slider-field">
                                <div className="ccp-slider-top">
                                    <label>Training Adherence</label>
                                    <span>{trainingAdh}%</span>
                                </div>
                                <input
                                    type="range"
                                    min="0"
                                    max="100"
                                    step="5"
                                    value={trainingAdh}
                                    onChange={(e) => setTrainingAdh(Number(e.target.value))}
                                />
                            </div>
                            <div className="ccp-slider-field">
                                <div className="ccp-slider-top">
                                    <label>Nutrition Adherence</label>
                                    <span>{nutritionAdh}%</span>
                                </div>
                                <input
                                    type="range"
                                    min="0"
                                    max="100"
                                    step="5"
                                    value={nutritionAdh}
                                    onChange={(e) => setNutritionAdh(Number(e.target.value))}
                                />
                            </div>
                        </div>
                    </section>

                    {/* Biofeedback 1-5 Tactile Pills */}
                    <section className="ccp-card">
                        <span className="ccp-section-kicker">02 · Biofeedback (1 – 5)</span>
                        <div className="ccp-bio-list">
                            {[
                                { label: 'Energy', val: energy, set: setEnergy, low: 'Drained', high: 'High' },
                                { label: 'Stress', val: stress, set: setStress, low: 'Calm', high: 'High' },
                                { label: 'Digestion', val: digestion, set: setDigestion, low: 'Off', high: 'Great' },
                            ].map((row) => (
                                <div key={row.label} className="ccp-bio-row">
                                    <div className="ccp-bio-label">
                                        <span>{row.label}</span>
                                        <small>{row.low} → {row.high}</small>
                                    </div>
                                    <div className="ccp-pills">
                                        {SCORE_LEVELS.map((n) => (
                                            <button
                                                key={n}
                                                type="button"
                                                className={row.val === n ? 'active' : ''}
                                                onClick={() => row.set(n)}
                                            >
                                                {n}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </section>

                    {/* 03 · Unified Food Log Import (Auto-detects any tracker CSV or screenshot) */}
                    <section className="ccp-card">
                        <div className="ccp-nutr-head">
                            <span className="ccp-section-kicker">03 · Food Log Import (Optional)</span>
                            {showMacroFields && (
                                <button
                                    type="button"
                                    className="ccp-nutr-clear"
                                    onClick={clearNutritionImport}
                                >
                                    <X size={12} /> Clear
                                </button>
                            )}
                        </div>

                        <label className={`ccp-nutr-drop ${nutritionParsing ? 'is-busy' : ''}`}>
                            {nutritionParsing ? (
                                <div className="ccp-nutr-busy">
                                    <Loader2 size={20} className="refel-spin" />
                                    <strong className="ccp-nutr-title">Reading your food log…</strong>
                                    <span className="ccp-nutr-hint">Auto-detecting tracker format and weekly averages</span>
                                </div>
                            ) : nutritionShotPreview ? (
                                <div className="ccp-nutr-preview-row">
                                    <img src={nutritionShotPreview} alt="Nutrition summary" />
                                    <div>
                                        <strong>Weekly Screenshot Ready</strong>
                                        <span>Tap to replace with another screenshot or CSV</span>
                                    </div>
                                </div>
                            ) : nutritionCsvFile ? (
                                <div className="ccp-nutr-preview-row">
                                    <NutritionImportEmblem size={44} className="ccp-nutr-emblem-sm" />
                                    <div>
                                        <strong>{nutritionCsvFile.name}</strong>
                                        <span>CSV parsed · Tap to replace</span>
                                    </div>
                                </div>
                            ) : (
                                <div className="ccp-nutr-idle">
                                    <NutritionImportEmblem size={60} className="ccp-nutr-emblem" />
                                    <strong className="ccp-nutr-title">Drop a weekly screenshot or CSV export</strong>
                                    <span className="ccp-nutr-hint">
                                        Works with exports or screenshots from any food tracker
                                    </span>
                                    <small className="ccp-nutr-formats">CSV · PNG · JPG · WEBP · NO LOGIN</small>
                                </div>
                            )}
                            <input
                                type="file"
                                accept=".csv,text/csv,image/jpeg,image/png,image/webp"
                                onChange={handleNutritionFilePick}
                                disabled={nutritionParsing}
                                hidden
                            />
                        </label>

                        {!showMacroFields && (
                            <button
                                type="button"
                                className="ccp-nutr-manual-btn"
                                onClick={() => setManualMacroOpen(true)}
                            >
                                Or enter 7-day averages manually
                            </button>
                        )}

                        {nutritionStatusMsg && <div className="ccp-nutr-ok">{nutritionStatusMsg}</div>}
                        {nutritionError && <div className="ccp-error">{nutritionError}</div>}

                        {showMacroFields && (
                            <div className="ccp-macro-inputs">
                                <div className="ccp-field">
                                    <label>Avg kcal</label>
                                    <input
                                        type="number"
                                        placeholder="1950"
                                        value={nutrAvgCal}
                                        onChange={(e) => setNutrAvgCal(e.target.value)}
                                    />
                                </div>
                                <div className="ccp-field">
                                    <label>Protein (g)</label>
                                    <input
                                        type="number"
                                        placeholder="145"
                                        value={nutrAvgProt}
                                        onChange={(e) => setNutrAvgProt(e.target.value)}
                                    />
                                </div>
                                <div className="ccp-field">
                                    <label>Carbs (g)</label>
                                    <input
                                        type="number"
                                        placeholder="200"
                                        value={nutrAvgCarb}
                                        onChange={(e) => setNutrAvgCarb(e.target.value)}
                                    />
                                </div>
                                <div className="ccp-field">
                                    <label>Fat (g)</label>
                                    <input
                                        type="number"
                                        placeholder="60"
                                        value={nutrAvgFat}
                                        onChange={(e) => setNutrAvgFat(e.target.value)}
                                    />
                                </div>
                                <div className="ccp-field">
                                    <label>Fiber (g)</label>
                                    <input
                                        type="number"
                                        placeholder="30"
                                        value={nutrAvgFiber}
                                        onChange={(e) => setNutrAvgFiber(e.target.value)}
                                    />
                                </div>
                            </div>
                        )}
                    </section>

                    {/* Reflections */}
                    <section className="ccp-card">
                        <span className="ccp-section-kicker">04 · Weekly Reflections</span>
                        <div className="ccp-field">
                            <label>Biggest Win This Week</label>
                            <textarea
                                rows={2}
                                placeholder="e.g. Hit all 4 sessions and felt stronger on squats…"
                                value={winsNote}
                                onChange={(e) => setWinsNote(e.target.value)}
                            />
                        </div>
                        <div className="ccp-field">
                            <label>Any Friction or Obstacles</label>
                            <textarea
                                rows={2}
                                placeholder="e.g. Travel, poor sleep, social dinners, soreness…"
                                value={strugglesNote}
                                onChange={(e) => setStrugglesNote(e.target.value)}
                            />
                        </div>
                        <div className="ccp-field">
                            <label>Question or Note for {brand.coach_name.split(' ')[0]}</label>
                            <textarea
                                rows={2}
                                placeholder="Anything you want adjusted next week?"
                                value={clientNote}
                                onChange={(e) => setClientNote(e.target.value)}
                            />
                        </div>
                        <div className="ccp-field">
                            <label>Avg Daily Steps (optional)</label>
                            <input
                                type="number"
                                placeholder="9500"
                                value={stepsAvg}
                                onChange={(e) => setStepsAvg(e.target.value)}
                            />
                        </div>
                    </section>

                    {/* Optional Progress Photos */}
                    <section className="ccp-card">
                        <span className="ccp-section-kicker">05 · Progress Photos (Optional · Private)</span>
                        <div className="ccp-photo-grid">
                            {['front', 'side', 'back'].map((slot) => (
                                <label key={slot} className="ccp-photo-slot">
                                    {previews[slot] ? (
                                        <img src={previews[slot]} alt={slot} />
                                    ) : (
                                        <>
                                            <Camera size={18} strokeWidth={1.6} />
                                            <span>{slot}</span>
                                        </>
                                    )}
                                    <input
                                        type="file"
                                        accept="image/jpeg,image/png,image/webp"
                                        onChange={(e) => handlePhotoPick(slot, e)}
                                        hidden
                                    />
                                </label>
                            ))}
                        </div>
                    </section>

                    {error && <div className="ccp-error">{error}</div>}

                    <button type="submit" className="ccp-submit" disabled={submitting}>
                        {submitting ? <Loader2 size={16} className="refel-spin" /> : null}
                        <span>{submitting ? 'Sending Check-In…' : `Submit Week ${meta.client.next_week_number} Check-In`}</span>
                    </button>
                </form>

                <footer className="ccp-footer">
                    <Link to="/" className="ccp-powered">
                        <RefelMark size={15} variant="light" />
                        <span>Powered by Refel</span>
                    </Link>
                </footer>
            </div>
        </div>
    );
};

export default ClientCheckInPage;
