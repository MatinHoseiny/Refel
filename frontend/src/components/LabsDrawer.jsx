import React, { useEffect, useState } from 'react';
import { X, Plus, Upload, Trash2, ShieldCheck, FlaskConical, Loader2 } from 'lucide-react';
import { studioAPI } from '../utils/api';
import { useTheme } from '../context/ThemeContext';
import BiomarkerRangeBar from './BiomarkerRangeBar';
import './LabsDrawer.css';

const LabsDrawer = ({ client, onClose, onLabsChanged }) => {
    const { theme } = useTheme();
    const [markers, setMarkers] = useState([]);
    const [hasOcr, setHasOcr] = useState(false);
    const [loading, setLoading] = useState(true);
    const [showAdd, setShowAdd] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [feedback, setFeedback] = useState('');

    const [form, setForm] = useState({
        marker_name: '',
        category: 'Metabolic',
        value: '',
        unit: 'ng/mL',
        reference_range: '',
        status: 'optimal',
    });

    const loadLabs = async () => {
        setLoading(true);
        try {
            const { data } = await studioAPI.listLabs(client.id);
            setMarkers(data.markers || []);
            setHasOcr(Boolean(data.has_gemini_ocr));
        } catch {
            setFeedback('Could not load quarterly labs.');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (client?.id) loadLabs();
    }, [client?.id]);

    const handleAddManual = async (e) => {
        e.preventDefault();
        if (!form.marker_name.trim() || form.value === '') return;
        setFeedback('');
        try {
            await studioAPI.addLabMarker(client.id, {
                ...form,
                value: parseFloat(form.value),
            });
            setForm({
                marker_name: '',
                category: 'Metabolic',
                value: '',
                unit: 'ng/mL',
                reference_range: '',
                status: 'optimal',
            });
            setShowAdd(false);
            await loadLabs();
            onLabsChanged?.();
        } catch (err) {
            setFeedback(err.response?.data?.detail || 'Failed to add biomarker.');
        }
    };

    const handlePdfUpload = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setUploading(true);
        setFeedback('');
        try {
            const { data } = await studioAPI.uploadLabPdf(client.id, file);
            setFeedback(`Extracted ${data.extracted_count} markers · Source PDF purged (Zero-Retention).`);
            await loadLabs();
            onLabsChanged?.();
        } catch (err) {
            setFeedback(err.response?.data?.detail || 'PDF upload failed.');
        } finally {
            setUploading(false);
            e.target.value = '';
        }
    };

    const handleDelete = async (id) => {
        try {
            await studioAPI.deleteLabMarker(id);
            setMarkers((prev) => prev.filter((m) => m.id !== id));
            onLabsChanged?.();
        } catch {
            setFeedback('Could not delete marker.');
        }
    };

    return (
        <div className="ld-backdrop" onClick={onClose}>
            <aside className="ld-drawer" onClick={(e) => e.stopPropagation()}>
                <div className="ld-header">
                    <div>
                        <span className="ld-kicker">
                            <FlaskConical size={12} /> Optional Quarterly Labs
                        </span>
                        <h2>{client.name}</h2>
                    </div>
                    <button type="button" className="ld-close" onClick={onClose} title="Close drawer">
                        <X size={18} />
                    </button>
                </div>

                <div className="ld-privacy-note">
                    <ShieldCheck size={14} />
                    <span>Zero-Retention active — uploaded PDFs are purged right after extraction.</span>
                </div>

                <div className="ld-actions">
                    <button
                        type="button"
                        className="ld-btn ld-btn-primary"
                        onClick={() => setShowAdd((v) => !v)}
                    >
                        <Plus size={14} /> Log Marker
                    </button>
                    <label className={`ld-btn ld-btn-secondary ${uploading ? 'is-disabled' : ''}`}>
                        {uploading ? <Loader2 size={14} className="refel-spin" /> : <Upload size={14} />}
                        {uploading ? 'Parsing PDF…' : 'Upload Lab PDF'}
                        <input
                            type="file"
                            accept="application/pdf,image/jpeg,image/png,image/webp"
                            onChange={handlePdfUpload}
                            disabled={uploading}
                            hidden
                        />
                    </label>
                </div>

                {!hasOcr && (
                    <p className="ld-hint">
                        Manual entry works offline immediately. Add a live <code>GEMINI_API_KEY</code> in <code>.env</code> anytime to enable automatic PDF OCR.
                    </p>
                )}

                {feedback && <div className="ld-feedback">{feedback}</div>}

                {showAdd && (
                    <form className="ld-form" onSubmit={handleAddManual}>
                        <div className="ld-form-grid">
                            <input
                                placeholder="Marker (e.g. Ferritin)"
                                value={form.marker_name}
                                onChange={(e) => setForm({ ...form, marker_name: e.target.value })}
                                required
                            />
                            <input
                                type="number"
                                step="any"
                                placeholder="Value (e.g. 48)"
                                value={form.value}
                                onChange={(e) => setForm({ ...form, value: e.target.value })}
                                required
                            />
                            <input
                                placeholder="Unit (e.g. ng/mL)"
                                value={form.unit}
                                onChange={(e) => setForm({ ...form, unit: e.target.value })}
                            />
                            <input
                                placeholder="Ref range (e.g. 15 - 150)"
                                value={form.reference_range}
                                onChange={(e) => setForm({ ...form, reference_range: e.target.value })}
                            />
                            <select
                                value={form.category}
                                onChange={(e) => setForm({ ...form, category: e.target.value })}
                            >
                                <option value="Metabolic">Metabolic</option>
                                <option value="Lipids">Lipids</option>
                                <option value="Iron Panel">Iron Panel</option>
                                <option value="Vitamins">Vitamins</option>
                                <option value="Hormones">Hormones</option>
                                <option value="Thyroid">Thyroid</option>
                                <option value="Inflammation">Inflammation</option>
                            </select>
                            <select
                                value={form.status}
                                onChange={(e) => setForm({ ...form, status: e.target.value })}
                            >
                                <option value="optimal">Optimal</option>
                                <option value="borderline">Borderline</option>
                                <option value="flagged">Flagged</option>
                            </select>
                        </div>
                        <button type="submit" className="ld-btn ld-btn-primary ld-submit">
                            Save Marker
                        </button>
                    </form>
                )}

                <div className="ld-list">
                    {loading ? (
                        <div className="ld-empty">Loading quarterly labs…</div>
                    ) : markers.length === 0 ? (
                        <div className="ld-empty">
                            No lab markers logged for {client.name.split(' ')[0]} yet. Weekly check-ins stay clean until you need quarterly bloodwork context.
                        </div>
                    ) : (
                        markers.map((m) => (
                            <div key={m.id} className="ld-marker-row">
                                <div className="ld-marker-bar">
                                    <BiomarkerRangeBar
                                        name={m.marker_name}
                                        category={m.category}
                                        value={m.value}
                                        unit={m.unit}
                                        referenceRange={m.reference_range}
                                        isAbnormal={m.status !== 'optimal'}
                                        surface={theme === 'dark' ? 'dark' : 'light'}
                                    />
                                </div>
                                <button
                                    type="button"
                                    className="ld-del-btn"
                                    onClick={() => handleDelete(m.id)}
                                    title="Remove marker"
                                >
                                    <Trash2 size={14} />
                                </button>
                            </div>
                        ))
                    )}
                </div>
            </aside>
        </div>
    );
};

export default LabsDrawer;
