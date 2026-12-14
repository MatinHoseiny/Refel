import React, { useEffect, useState, useRef } from 'react';
import { useParams, Link } from 'react-router-dom';
import { Play, Pause, Volume2, ArrowUpRight, Target, Loader2 } from 'lucide-react';
import {
    publicAPI,
    displayWeight,
    displayWeightDelta,
} from '../utils/api';
import { RefelMark } from './RefelLogo';
import PhotoCompareSlider from './PhotoCompareSlider';
import TrendSparkline from './TrendSparkline';
import { NutritionAppGlyph } from './NutritionAppBadge';
import './ClientReviewCard.css';

const fmtDur = (sec) => {
    if (!sec) return '0:00';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${s.toString().padStart(2, '0')}`;
};

const ClientReviewCard = () => {
    const { token } = useParams();
    const [loading, setLoading] = useState(true);
    const [data, setData] = useState(null);
    const [playing, setPlaying] = useState(false);
    const [progress, setProgress] = useState(0);
    const audioRef = useRef(null);

    useEffect(() => {
        let active = true;
        publicAPI
            .getReviewCard(token)
            .then(({ data: res }) => {
                if (active) setData(res);
            })
            .catch(() => {
                if (active) setData(null);
            })
            .finally(() => {
                if (active) setLoading(false);
            });
        return () => {
            active = false;
        };
    }, [token]);

    const toggleAudio = () => {
        if (!audioRef.current) return;
        if (playing) {
            audioRef.current.pause();
            setPlaying(false);
        } else {
            audioRef.current.play();
            setPlaying(true);
        }
    };

    if (loading) {
        return (
            <div className="crc-shell crc-center">
                <Loader2 size={24} className="refel-spin" />
            </div>
        );
    }

    if (!data) {
        return (
            <div className="crc-shell crc-center">
                <div className="crc-empty-box">
                    <h1>Review Card not found</h1>
                    <p>This link may have expired. Check with your coach for the latest link.</p>
                </div>
            </div>
        );
    }

    const { brand, client, review, metrics, nutrition, photos, trend, checkin_url } = data;
    const unit = brand.default_unit || 'kg';
    const accent = brand.brand_color || '#2D6A4F';

    return (
        <div className="crc-shell" style={{ '--brand-accent': accent }}>
            <article className="crc-card-wrap">
                {/* Brand Masthead */}
                <header className="crc-head">
                    <div className="crc-brand-bar">
                        <span className="crc-brand-pill">
                            <i /> {brand.practice_name}
                        </span>
                        <span className="crc-week-badge">Week {review.week_number} Review</span>
                    </div>
                    <h1 className="crc-headline">{review.headline}</h1>
                    <p className="crc-byline">
                        Prepared for <strong>{client.full_name}</strong> by {brand.coach_name}
                    </p>
                </header>

                {/* Matte Obsidian Voice Note Player (if coach recorded one) */}
                {review.has_voice_note && review.voice_url && (
                    <section className="crc-voice-card">
                        <button type="button" className="crc-play-btn" onClick={toggleAudio}>
                            {playing ? <Pause size={16} /> : <Play size={16} />}
                        </button>
                        <div className="crc-voice-body">
                            <div className="crc-voice-top">
                                <span>
                                    <Volume2 size={13} /> Voice Note from {brand.coach_name.split(' ')[0]}
                                </span>
                                <small>{fmtDur(review.voice_duration_sec)}</small>
                            </div>
                            <div className="crc-progress-track">
                                <div className="crc-progress-fill" style={{ width: `${progress}%` }} />
                            </div>
                        </div>
                        <audio
                            ref={audioRef}
                            src={review.voice_url}
                            onTimeUpdate={(e) => {
                                const el = e.currentTarget;
                                if (el.duration) setProgress((el.currentTime / el.duration) * 100);
                            }}
                            onEnded={() => {
                                setPlaying(false);
                                setProgress(0);
                            }}
                        />
                    </section>
                )}

                {/* 4 Clean Metric Delta Tiles */}
                <section className="crc-kpi-grid">
                    <div className="crc-kpi">
                        <span className="crc-kpi-k">Weight</span>
                        <div className="crc-kpi-v">
                            {metrics?.weight_kg != null ? displayWeight(metrics.weight_kg, unit) : '—'}
                            <small>{unit}</small>
                        </div>
                        {metrics?.wow?.weight_kg != null && (
                            <span className="crc-delta">{displayWeightDelta(metrics.wow.weight_kg, unit)} WoW</span>
                        )}
                    </div>

                    <div className="crc-kpi">
                        <span className="crc-kpi-k">Training</span>
                        <div className="crc-kpi-v">
                            {metrics?.training_adherence ?? '—'}
                            <small>%</small>
                        </div>
                        <span className="crc-sub-m">Nutrition {metrics?.nutrition_adherence ?? '—'}%</span>
                    </div>

                    <div className="crc-kpi">
                        <span className="crc-kpi-k">Sleep Avg</span>
                        <div className="crc-kpi-v">
                            {metrics?.sleep_hours != null ? Number(metrics.sleep_hours).toFixed(1) : '—'}
                            <small>hrs</small>
                        </div>
                        {metrics?.wow?.sleep_hours != null && (
                            <span className="crc-sub-m">
                                {metrics.wow.sleep_hours > 0 ? '+' : ''}
                                {metrics.wow.sleep_hours}h WoW
                            </span>
                        )}
                    </div>

                    <div className="crc-kpi">
                        <span className="crc-kpi-k">Energy</span>
                        <div className="crc-kpi-v">
                            {metrics.energy_score ?? '—'}
                            <small>/5</small>
                        </div>
                        <span className="crc-sub-m">Stress {metrics.stress_score ?? '—'}/5</span>
                    </div>
                </section>

                {/* Logged Food Tracker Averages (if attached) */}
                {nutrition && (
                    <section className="crc-nutr-strip">
                        <span className="crc-nutr-app">
                            <NutritionAppGlyph size={14} />
                            <span>
                                Food Log
                                {nutrition.days_logged ? ` · ${nutrition.days_logged}d avg` : ''}
                            </span>
                        </span>
                        <div className="crc-nutr-vals">
                            {nutrition.avg_calories != null && <span><strong>{nutrition.avg_calories}</strong> kcal</span>}
                            {nutrition.avg_protein_g != null && <span><strong>{nutrition.avg_protein_g}g</strong> P</span>}
                            {nutrition.avg_carbs_g != null && <span><strong>{nutrition.avg_carbs_g}g</strong> C</span>}
                            {nutrition.avg_fat_g != null && <span><strong>{nutrition.avg_fat_g}g</strong> F</span>}
                        </div>
                    </section>
                )}

                {/* Coach Note & Next Week Plan */}
                <section className="crc-panel">
                    {review.action_tags?.length > 0 && (
                        <div className="crc-tags">
                            {review.action_tags.map((tag) => (
                                <span key={tag} className="crc-tag">{tag}</span>
                            ))}
                        </div>
                    )}

                    {review.coach_note && <p className="crc-note">{review.coach_note}</p>}

                    {review.next_week_focus && (
                        <div className="crc-focus-box">
                            <span className="crc-focus-k">
                                <Target size={13} /> Next Week Priority
                            </span>
                            <p>{review.next_week_focus}</p>
                        </div>
                    )}

                    {(review.calories_target || review.protein_target_g) && (
                        <div className="crc-macros">
                            {review.calories_target && (
                                <div className="crc-macro-pill">
                                    <span>Daily Calories</span>
                                    <strong>{review.calories_target} kcal</strong>
                                </div>
                            )}
                            {review.protein_target_g && (
                                <div className="crc-macro-pill">
                                    <span>Daily Protein</span>
                                    <strong>{review.protein_target_g} g</strong>
                                </div>
                            )}
                        </div>
                    )}
                </section>

                {/* Multi-Week Trajectory Sparkline */}
                {trend?.length >= 2 && (
                    <section className="crc-panel">
                        <span className="crc-panel-k">Weight Trajectory ({unit})</span>
                        <TrendSparkline points={trend} metric="weight" unit={unit} accentColor={accent} />
                    </section>
                )}

                {/* Interactive Before / After Photo Comparison */}
                {(photos?.before_url || photos?.after_url) && (
                    <section className="crc-panel">
                        <span className="crc-panel-k">Visual Progress</span>
                        <PhotoCompareSlider
                            beforeUrl={photos.before_url}
                            afterUrl={photos.after_url}
                            beforeLabel={photos.before_week ? `Week ${photos.before_week}` : 'Start'}
                            afterLabel={`Week ${photos.after_week}`}
                        />
                    </section>
                )}

                {/* Next Check-In CTA + Self-Selling Viral Footer */}
                <footer className="crc-footer">
                    <Link to={checkin_url} className="crc-next-btn">
                        Submit Next Week’s Check-In <ArrowUpRight size={15} />
                    </Link>

                    <Link to="/" className="crc-viral-mark">
                        <RefelMark size={15} variant="light" />
                        <span>Built with Refel · Weekly Review Studio for Coaches</span>
                    </Link>
                </footer>
            </article>
        </div>
    );
};

export default ClientReviewCard;
