import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    Plus,
    Link2,
    ExternalLink,
    FlaskConical,
    SlidersHorizontal,
    Sun,
    Moon,
    LogOut,
    Check,
    AlertTriangle,
    Send,
    Eye,
    Clock,
    Copy,
    RotateCw,
    Trash2,
    X,
    Loader2,
    Settings2,
    Flame,
    CheckCircle2,
    Image as ImageIcon,
} from 'lucide-react';
import {
    authAPI,
    studioAPI,
    clearAuthSession,
    getStoredPractitioner,
    setAuthSession,
    getAuthToken,
    getApiErrorMessage,
    studioPhotoUrl,
    studioVoiceUrl,
    displayWeight,
    displayWeightDelta,
    inputWeightToKg,
    GOAL_LABELS,
    formatRelativeTime,
} from '../utils/api';
import { useTheme } from '../context/ThemeContext';
import { RefelLockup } from './RefelLogo';
import PhotoCompareSlider from './PhotoCompareSlider';
import VoiceNoteRecorder from './VoiceNoteRecorder';
import TrendSparkline from './TrendSparkline';
import LabsDrawer from './LabsDrawer';
import { NutritionAppGlyph } from './NutritionAppBadge';
import './CoachStudio.css';

const ACTION_CHIP_OPTIONS = [
    'Keep Plan',
    'Adjust Macros',
    'Push Load',
    'Deload Week',
    'Sleep Priority',
    'Carb Timing',
    'Travel Mode',
];

const BRAND_SWATCHES = ['#2D6A4F', '#1B4332', '#1F3A5F', '#7C4D2B', '#5A3D5C', '#111317'];

const initials = (name = '') =>
    name
        .split(' ')
        .filter(Boolean)
        .slice(0, 2)
        .map((p) => p[0].toUpperCase())
        .join('') || 'CL';

const draftKey = (checkinId) => `refel_review_draft_${checkinId}`;

const CoachStudio = () => {
    const navigate = useNavigate();
    const { theme, toggleTheme } = useTheme();

    const [practitioner, setPractitioner] = useState(() => getStoredPractitioner());
    const [inbox, setInbox] = useState({ counts: { all: 0, pending: 0, at_risk: 0, reviewed: 0 }, clients: [] });
    const [filter, setFilter] = useState('all'); // 'pending' | 'at_risk' | 'all'
    const [selectedClientId, setSelectedClientId] = useState(null);
    const [dossier, setDossier] = useState(null);
    const [selectedCheckinId, setSelectedCheckinId] = useState(null);
    const [sparkMetric, setSparkMetric] = useState('weight');
    const [loadingInbox, setLoadingInbox] = useState(true);
    const [loadingDossier, setLoadingDossier] = useState(false);
    const dossierReqRef = useRef(0);

    // Anti-Loom Review Composer state (autosaved per check-in!)
    const [headline, setHeadline] = useState('');
    const [coachNote, setCoachNote] = useState('');
    const [nextFocus, setNextFocus] = useState('');
    const [actionTags, setActionTags] = useState([]);
    const [caloriesTarget, setCaloriesTarget] = useState('');
    const [proteinTarget, setProteinTarget] = useState('');
    const [voiceFile, setVoiceFile] = useState(null);
    const [voiceDuration, setVoiceDuration] = useState(0);
    const [removeVoice, setRemoveVoice] = useState(false);
    const [draftSaved, setDraftSaved] = useState(false);
    const [publishing, setPublishing] = useState(false);

    // Drawers & Modals
    const [labsOpen, setLabsOpen] = useState(false);
    const [nutrShotOpen, setNutrShotOpen] = useState(false);
    const [newClientModal, setNewClientModal] = useState(false);
    const [brandModal, setBrandModal] = useState(false);
    const [editClientModal, setEditClientModal] = useState(false);
    const [toast, setToast] = useState('');

    // Form states for modals
    const [newClientForm, setNewClientForm] = useState({
        name: '',
        email: '',
        goal: 'fat_loss',
        target_weight: '',
        coach_notes: '',
    });
    const [createdMagicLink, setCreatedMagicLink] = useState('');

    const [brandForm, setBrandForm] = useState({
        practice_name: '',
        full_name: '',
        tagline: '',
        brand_color: '#2D6A4F',
        default_unit: 'kg',
        checkin_day: 'Sunday',
    });

    const [editForm, setEditForm] = useState({
        name: '',
        goal: 'performance',
        target_weight: '',
        coach_notes: '',
    });

    const unit = practitioner?.default_unit || 'kg';

    const showToast = useCallback((msg) => {
        setToast(msg);
        setTimeout(() => setToast((curr) => (curr === msg ? '' : curr)), 2600);
    }, []);

    const copyText = useCallback(
        (text, label = 'Copied to clipboard') => {
            navigator.clipboard?.writeText(text).catch(() => {});
            showToast(label);
        },
        [showToast]
    );

    // Load authenticated practitioner + Speed Inbox
    const loadInbox = useCallback(
        async (preserveSelection = true) => {
            try {
                const [{ data: meData }, { data: inboxData }] = await Promise.all([
                    authAPI.me(),
                    studioAPI.getInbox(false),
                ]);
                setPractitioner(meData.practitioner);
                setAuthSession(getAuthToken(), meData.practitioner, meData.media_token);
                setInbox(inboxData);

                if (inboxData.clients.length > 0) {
                    setSelectedClientId((curr) => {
                        if (preserveSelection && curr && inboxData.clients.some((c) => c.id === curr)) {
                            return curr;
                        }
                        return inboxData.clients[0].id;
                    });
                } else {
                    setSelectedClientId(null);
                    setDossier(null);
                }
            } catch (err) {
                if (err.response?.status === 401) {
                    clearAuthSession();
                    navigate('/auth');
                }
            } finally {
                setLoadingInbox(false);
            }
        },
        [navigate]
    );

    useEffect(() => {
        if (!getAuthToken()) {
            navigate('/auth');
            return;
        }
        loadInbox(true);
    }, [loadInbox, navigate]);

    // Load selected client dossier (guarded against fast J/K race conditions)
    const loadDossier = useCallback(async (clientId, keepCheckinId = null) => {
        if (!clientId) return;
        const reqId = ++dossierReqRef.current;
        setLoadingDossier(true);
        try {
            const { data } = await studioAPI.getClient(clientId);
            if (reqId !== dossierReqRef.current) return;
            setDossier(data);
            const firstCi = data.checkins?.[0];
            if (keepCheckinId && data.checkins?.some((c) => c.id === keepCheckinId)) {
                setSelectedCheckinId(keepCheckinId);
            } else {
                setSelectedCheckinId(firstCi ? firstCi.id : null);
            }
        } catch (err) {
            if (reqId === dossierReqRef.current) {
                showToast(getApiErrorMessage(err, 'Could not load client check-ins.'));
            }
        } finally {
            if (reqId === dossierReqRef.current) {
                setLoadingDossier(false);
            }
        }
    }, [showToast]);

    useEffect(() => {
        if (selectedClientId) {
            loadDossier(selectedClientId);
        }
    }, [selectedClientId, loadDossier]);

    const filteredClients = useMemo(() => {
        if (filter === 'pending') return inbox.clients.filter((c) => c.analytics.has_pending_checkin);
        if (filter === 'at_risk')
            return inbox.clients.filter((c) => c.analytics.churn_risk === 'high' || c.analytics.churn_risk === 'watch');
        return inbox.clients;
    }, [inbox.clients, filter]);

    const activeCheckin = useMemo(
        () => dossier?.checkins?.find((c) => c.id === selectedCheckinId) || dossier?.checkins?.[0] || null,
        [dossier, selectedCheckinId]
    );

    // Populate composer from saved review OR autosaved local draft whenever activeCheckin changes
    useEffect(() => {
        if (!activeCheckin) {
            setHeadline('');
            setCoachNote('');
            setNextFocus('');
            setActionTags([]);
            setCaloriesTarget('');
            setProteinTarget('');
            setVoiceFile(null);
            setVoiceDuration(0);
            setRemoveVoice(false);
            setDraftSaved(false);
            return;
        }

        const existing = activeCheckin.review;
        let savedDraft = null;
        try {
            const raw = localStorage.getItem(draftKey(activeCheckin.id));
            if (raw) savedDraft = JSON.parse(raw);
        } catch {
            savedDraft = null;
        }

        if (savedDraft) {
            setHeadline(savedDraft.headline || '');
            setCoachNote(savedDraft.coachNote || '');
            setNextFocus(savedDraft.nextFocus || '');
            setActionTags(savedDraft.actionTags || []);
            setCaloriesTarget(savedDraft.caloriesTarget || '');
            setProteinTarget(savedDraft.proteinTarget || '');
            setDraftSaved(true);
        } else if (existing) {
            setHeadline(existing.headline || '');
            setCoachNote(existing.coach_note || '');
            setNextFocus(existing.next_week_focus || '');
            setActionTags(existing.action_tags || []);
            setCaloriesTarget(existing.calories_target ? String(existing.calories_target) : '');
            setProteinTarget(existing.protein_target_g ? String(existing.protein_target_g) : '');
            setDraftSaved(false);
        } else {
            setHeadline('');
            setCoachNote('');
            setNextFocus('');
            setActionTags([]);
            setCaloriesTarget('');
            setProteinTarget('');
            setDraftSaved(false);
        }
        setVoiceFile(null);
        setVoiceDuration(existing?.voice_duration_sec || 0);
        setRemoveVoice(false);
    }, [activeCheckin?.id]);

    // Autosave composer draft cleanly (zero lost reviews!)
    const saveDraft = useCallback(
        (patch) => {
            if (!activeCheckin?.id) return;
            const next = {
                headline,
                coachNote,
                nextFocus,
                actionTags,
                caloriesTarget,
                proteinTarget,
                ...patch,
            };
            try {
                localStorage.setItem(draftKey(activeCheckin.id), JSON.stringify(next));
                setDraftSaved(true);
            } catch {
                // ignore storage quota
            }
        },
        [activeCheckin?.id, headline, coachNote, nextFocus, actionTags, caloriesTarget, proteinTarget]
    );

    const toggleTag = (tag) => {
        const next = actionTags.includes(tag)
            ? actionTags.filter((t) => t !== tag)
            : [...actionTags, tag].slice(0, 5);
        setActionTags(next);
        saveDraft({ actionTags: next });
    };

    const handlePublishReview = useCallback(
        async (e) => {
            e?.preventDefault();
            if (!activeCheckin) return;
            if (!headline.trim() && !coachNote.trim() && !nextFocus.trim() && !voiceFile && !activeCheckin.review?.has_voice_note) {
                showToast('Add a headline, note, focus, or voice clip before publishing.');
                return;
            }

            setPublishing(true);
            try {
                const fd = new FormData();
                fd.append('headline', headline.trim() || `Week ${activeCheckin.week_number} Review`);
                fd.append('coach_note', coachNote.trim());
                fd.append('next_week_focus', nextFocus.trim());
                fd.append('action_tags', JSON.stringify(actionTags));
                if (caloriesTarget) fd.append('calories_target', caloriesTarget);
                if (proteinTarget) fd.append('protein_target_g', proteinTarget);
                if (removeVoice) fd.append('remove_voice_note', 'true');
                if (voiceFile) {
                    fd.append('voice_note', voiceFile);
                    fd.append('voice_duration_sec', String(voiceDuration || 1));
                }

                const { data } = await studioAPI.publishReview(activeCheckin.id, fd);
                localStorage.removeItem(draftKey(activeCheckin.id));
                setDraftSaved(false);
                setVoiceFile(null);
                setRemoveVoice(false);

                await Promise.all([loadInbox(true), loadDossier(selectedClientId, activeCheckin.id)]);
                const fullUrl = `${window.location.origin}${data.review.review_url}`;
                copyText(fullUrl, 'Review Card published & link copied!');
            } catch (err) {
                showToast(getApiErrorMessage(err, 'Could not publish review.'));
            } finally {
                setPublishing(false);
            }
        },
        [
            activeCheckin,
            headline,
            coachNote,
            nextFocus,
            actionTags,
            caloriesTarget,
            proteinTarget,
            voiceFile,
            voiceDuration,
            removeVoice,
            loadInbox,
            loadDossier,
            selectedClientId,
            copyText,
            showToast,
        ]
    );

    // Superhuman-style keyboard speed navigation: J / K step clients, Ctrl+Enter publishes, Esc closes modals
    useEffect(() => {
        const onKeyDown = (e) => {
            if (e.key === 'Escape') {
                setLabsOpen(false);
                setNutrShotOpen(false);
                setNewClientModal(false);
                setBrandModal(false);
                setEditClientModal(false);
                return;
            }
            if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && activeCheckin && !publishing) {
                e.preventDefault();
                handlePublishReview();
                return;
            }
            const tag = document.activeElement?.tagName?.toLowerCase();
            if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
            if (e.key === 'j' || e.key === 'ArrowDown') {
                e.preventDefault();
                const idx = filteredClients.findIndex((c) => c.id === selectedClientId);
                if (idx >= 0 && idx + 1 < filteredClients.length) {
                    setSelectedClientId(filteredClients[idx + 1].id);
                }
            } else if (e.key === 'k' || e.key === 'ArrowUp') {
                e.preventDefault();
                const idx = filteredClients.findIndex((c) => c.id === selectedClientId);
                if (idx > 0) {
                    setSelectedClientId(filteredClients[idx - 1].id);
                }
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [filteredClients, selectedClientId, activeCheckin, publishing, handlePublishReview]);

    // Modal handlers
    const handleCreateClient = async (e) => {
        e.preventDefault();
        if (!newClientForm.name.trim()) return;
        try {
            const payload = {
                name: newClientForm.name.trim(),
                email: newClientForm.email.trim() || null,
                goal: newClientForm.goal,
                target_weight_kg: newClientForm.target_weight
                    ? Number(inputWeightToKg(newClientForm.target_weight, unit))
                    : null,
                coach_notes: newClientForm.coach_notes.trim(),
            };
            const { data } = await studioAPI.createClient(payload);
            const url = `${window.location.origin}${data.client.checkin_url}`;
            setCreatedMagicLink(url);
            await loadInbox(false);
            setSelectedClientId(data.client.id);
        } catch (err) {
            showToast(err.response?.data?.detail || 'Failed to add client.');
        }
    };

    const openBrandModal = () => {
        setBrandForm({
            practice_name: practitioner?.practice_name || '',
            full_name: practitioner?.full_name || '',
            tagline: practitioner?.tagline || '',
            brand_color: practitioner?.brand_color || '#2D6A4F',
            default_unit: practitioner?.default_unit || 'kg',
            checkin_day: practitioner?.checkin_day || 'Sunday',
        });
        setBrandModal(true);
    };

    const handleSaveBrand = async (e) => {
        e.preventDefault();
        try {
            const { data } = await authAPI.updateMe(brandForm);
            setPractitioner(data.practitioner);
            setAuthSession(getAuthToken(), data.practitioner);
            setBrandModal(false);
            showToast('Studio branding saved.');
        } catch {
            showToast('Could not update studio settings.');
        }
    };

    const openEditClientModal = () => {
        if (!dossier?.client) return;
        const c = dossier.client;
        setEditForm({
            name: c.name,
            goal: c.goal,
            target_weight: c.target_weight_kg ? String(displayWeight(c.target_weight_kg, unit)) : '',
            coach_notes: c.coach_notes || '',
        });
        setEditClientModal(true);
    };

    const handleSaveClientEdit = async (e) => {
        e.preventDefault();
        if (!dossier?.client) return;
        try {
            await studioAPI.updateClient(dossier.client.id, {
                name: editForm.name.trim(),
                goal: editForm.goal,
                target_weight_kg: editForm.target_weight
                    ? Number(inputWeightToKg(editForm.target_weight, unit))
                    : null,
                coach_notes: editForm.coach_notes.trim(),
            });
            setEditClientModal(false);
            await Promise.all([loadInbox(true), loadDossier(dossier.client.id, selectedCheckinId)]);
            showToast('Client updated.');
        } catch {
            showToast('Could not update client.');
        }
    };

    const handleRotateLink = async () => {
        if (!dossier?.client) return;
        try {
            const { data } = await studioAPI.rotateToken(dossier.client.id);
            await loadDossier(dossier.client.id, selectedCheckinId);
            copyText(`${window.location.origin}${data.client.checkin_url}`, 'New check-in link generated & copied.');
        } catch {
            showToast('Failed to regenerate link.');
        }
    };

    const handleDeleteClient = async () => {
        if (!dossier?.client) return;
        if (!window.confirm(`Delete ${dossier.client.name} and all their check-ins?`)) return;
        try {
            await studioAPI.deleteClient(dossier.client.id);
            setEditClientModal(false);
            setSelectedClientId(null);
            await loadInbox(false);
            showToast('Client deleted.');
        } catch {
            showToast('Could not delete client.');
        }
    };

    const handleSignOut = () => {
        clearAuthSession();
        navigate('/');
    };

    const activeClient = dossier?.client;
    const analytics = dossier?.analytics;
    const activeReview = activeCheckin?.review;
    const checkinFullUrl = activeClient ? `${window.location.origin}${activeClient.checkin_url}` : '';
    const reviewFullUrl = activeReview ? `${window.location.origin}${activeReview.review_url}` : '';

    return (
        <div className="cs-shell">
            {/* ===============================================================
                LEFT RAIL: PRIORITY-SORTED SPEED INBOX
               =============================================================== */}
            <aside className="cs-rail">
                <div className="cs-rail-top">
                    <button type="button" className="cs-brand-btn" onClick={() => navigate('/')} aria-label="Refel Home">
                        <RefelLockup size={38} variant={theme === 'dark' ? 'dark' : 'light'} />
                    </button>
                    <button
                        type="button"
                        className="cs-icon-circle cs-add-btn"
                        onClick={() => {
                            setCreatedMagicLink('');
                            setNewClientForm({ name: '', email: '', goal: 'fat_loss', target_weight: '', coach_notes: '' });
                            setNewClientModal(true);
                        }}
                        title="Add new client"
                    >
                        <Plus size={16} strokeWidth={1.8} />
                    </button>
                </div>

                {/* Minimal Filter Pills */}
                <div className="cs-filters">
                    <button
                        type="button"
                        className={`cs-filter-pill ${filter === 'all' ? 'active' : ''}`}
                        onClick={() => setFilter('all')}
                    >
                        All <span>{inbox.counts.all}</span>
                    </button>
                    <button
                        type="button"
                        className={`cs-filter-pill ${filter === 'pending' ? 'active' : ''}`}
                        onClick={() => setFilter('pending')}
                    >
                        Inbox <span>{inbox.counts.pending}</span>
                    </button>
                    <button
                        type="button"
                        className={`cs-filter-pill ${filter === 'at_risk' ? 'active' : ''}`}
                        onClick={() => setFilter('at_risk')}
                    >
                        Risk <span>{inbox.counts.at_risk}</span>
                    </button>
                </div>

                {/* Client Queue */}
                <div className="cs-queue">
                    {loadingInbox ? (
                        <div className="cs-queue-empty">Loading roster…</div>
                    ) : filteredClients.length === 0 ? (
                        <div className="cs-queue-empty">
                            No clients in this view.
                        </div>
                    ) : (
                        filteredClients.map((c) => {
                            const selected = c.id === selectedClientId;
                            const risk = c.analytics.churn_risk;
                            const pending = c.analytics.has_pending_checkin;
                            const dotClass =
                                risk === 'high'
                                    ? 'dot-risk'
                                    : pending
                                    ? 'dot-pending'
                                    : risk === 'watch'
                                    ? 'dot-watch'
                                    : 'dot-ok';

                            return (
                                <button
                                    key={c.id}
                                    type="button"
                                    className={`cs-queue-item ${selected ? 'selected' : ''}`}
                                    onClick={() => setSelectedClientId(c.id)}
                                >
                                    <div className={`cs-avatar ${selected ? 'selected' : ''}`}>
                                        {initials(c.name)}
                                    </div>
                                    <div className="cs-queue-body">
                                        <div className="cs-queue-row">
                                            <span className="cs-queue-name">{c.name}</span>
                                            <span className={`cs-status-dot ${dotClass}`} />
                                        </div>
                                        <span className="cs-queue-brief">{c.analytics.auto_brief}</span>
                                        <div className="cs-queue-tags">
                                            {pending && <span className="cs-mini-tag tag-pending">New Check-In</span>}
                                            {risk === 'high' && <span className="cs-mini-tag tag-risk">At Risk</span>}
                                            {risk === 'watch' && <span className="cs-mini-tag tag-watch">Drift Watch</span>}
                                            {!pending && risk === 'low' && (
                                                <span className="cs-mini-tag tag-ok">Reviewed</span>
                                            )}
                                        </div>
                                    </div>
                                </button>
                            );
                        })
                    )}
                </div>

                {/* Minimal Footer Icon Strip */}
                <div className="cs-rail-footer">
                    <div className="cs-coach-chip">
                        <span className="cs-coach-name">{practitioner?.full_name || 'Coach'}</span>
                        <span className="cs-kbd-hint">J / K to navigate</span>
                    </div>
                    <div className="cs-footer-icons">
                        <button
                            type="button"
                            className="cs-icon-circle"
                            onClick={openBrandModal}
                            title="Practice Branding & Units"
                        >
                            <SlidersHorizontal size={15} strokeWidth={1.7} />
                        </button>
                        <button
                            type="button"
                            className="cs-icon-circle"
                            onClick={toggleTheme}
                            title={theme === 'dark' ? 'Switch to Warm Bone Ivory' : 'Switch to Matte Obsidian'}
                        >
                            {theme === 'dark' ? <Sun size={15} strokeWidth={1.7} /> : <Moon size={15} strokeWidth={1.7} />}
                        </button>
                        <button
                            type="button"
                            className="cs-icon-circle"
                            onClick={handleSignOut}
                            title="Sign out"
                        >
                            <LogOut size={15} strokeWidth={1.7} />
                        </button>
                    </div>
                </div>
            </aside>

            {/* ===============================================================
                CENTER STAGE: CLEAN BONE IVORY CHECK-IN BRIEF
               =============================================================== */}
            <main className="cs-stage">
                {loadingDossier && !dossier ? (
                    <div className="cs-center-empty">
                        <Loader2 size={22} className="refel-spin" />
                    </div>
                ) : !activeClient ? (
                    <div className="cs-center-empty">
                        <h2>Add your first client</h2>
                        <p>Send them a zero-login magic check-in link and review their week in 60 seconds.</p>
                        <button
                            type="button"
                            className="cs-btn cs-btn-primary"
                            onClick={() => setNewClientModal(true)}
                        >
                            <Plus size={15} /> New Client
                        </button>
                    </div>
                ) : (
                    <div className="cs-stage-inner">
                        {/* Minimal Client Masthead */}
                        <header className="cs-masthead">
                            <div className="cs-masthead-left">
                                <div className="cs-masthead-meta">
                                    <span className="cs-goal-pill">
                                        {GOAL_LABELS[activeClient.goal] || activeClient.goal}
                                    </span>
                                    {analytics?.streak_weeks > 0 && (
                                        <span className="cs-streak-pill">
                                            <Flame size={11} /> {analytics.streak_weeks}w streak
                                        </span>
                                    )}
                                    {activeCheckin && (
                                        <span className="cs-time-meta">
                                            Week {activeCheckin.week_number} · {formatRelativeTime(activeCheckin.submitted_at)}
                                        </span>
                                    )}
                                </div>
                                <h1 className="cs-client-title">{activeClient.name}</h1>
                            </div>

                            {/* Clean Minimal Icon Action Bar */}
                            <div className="cs-masthead-actions">
                                <button
                                    type="button"
                                    className="cs-pill-action"
                                    onClick={() => copyText(checkinFullUrl, 'Magic check-in link copied!')}
                                    title="Copy zero-login weekly check-in link for this client"
                                >
                                    <Link2 size={14} strokeWidth={1.7} />
                                    <span>Check-In Link</span>
                                </button>
                                <a
                                    href={activeClient.checkin_url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="cs-icon-circle"
                                    title="Preview client mobile check-in form"
                                >
                                    <ExternalLink size={15} strokeWidth={1.7} />
                                </a>
                                <button
                                    type="button"
                                    className="cs-icon-circle cs-labs-btn"
                                    onClick={() => setLabsOpen(true)}
                                    title="Optional Quarterly Labs"
                                >
                                    <FlaskConical size={15} strokeWidth={1.7} />
                                    {dossier.labs_count > 0 && (
                                        <span className="cs-icon-badge">{dossier.labs_count}</span>
                                    )}
                                </button>
                                <button
                                    type="button"
                                    className="cs-icon-circle"
                                    onClick={openEditClientModal}
                                    title="Edit client profile & notes"
                                >
                                    <Settings2 size={15} strokeWidth={1.7} />
                                </button>
                            </div>
                        </header>

                        {/* Silent-Drift Churn Alert Strip (only shown when watch/high) */}
                        {analytics && analytics.churn_risk !== 'low' && (
                            <div className={`cs-churn-strip risk-${analytics.churn_risk}`}>
                                <div className="cs-churn-left">
                                    <AlertTriangle size={15} strokeWidth={1.8} />
                                    <div>
                                        <strong>
                                            {analytics.churn_risk === 'high'
                                                ? 'High Silent-Drift Risk'
                                                : 'Silent-Drift Watch'}
                                        </strong>
                                        <span>{analytics.churn_reasons.join(' · ')}</span>
                                    </div>
                                </div>
                                <button
                                    type="button"
                                    className="cs-churn-action"
                                    onClick={() => copyText(checkinFullUrl, 'Reminder check-in link copied!')}
                                >
                                    Copy Nudge Link
                                </button>
                            </div>
                        )}

                        {/* Week Switcher Strip (if multiple weeks exist) */}
                        {dossier.checkins.length > 1 && (
                            <div className="cs-week-strip">
                                {dossier.checkins.slice(0, 8).map((ci) => (
                                    <button
                                        key={ci.id}
                                        type="button"
                                        className={`cs-week-chip ${ci.id === activeCheckin?.id ? 'active' : ''}`}
                                        onClick={() => setSelectedCheckinId(ci.id)}
                                    >
                                        <span>W{ci.week_number}</span>
                                        {ci.status === 'pending' && <i className="cs-chip-dot" />}
                                    </button>
                                ))}
                            </div>
                        )}

                        {!activeCheckin ? (
                            <div className="cs-empty-checkin">
                                <p>
                                    {activeClient.name} hasn’t submitted their first check-in yet. Copy their zero-login link and send it via WhatsApp or SMS.
                                </p>
                                <div className="cs-empty-checkin-actions">
                                    <button
                                        type="button"
                                        className="cs-btn cs-btn-primary"
                                        onClick={() => copyText(checkinFullUrl, 'Check-in link copied!')}
                                    >
                                        <Copy size={14} /> Copy Check-In Link
                                    </button>
                                    <a
                                        href={activeClient.checkin_url}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="cs-btn cs-btn-secondary"
                                    >
                                        <ExternalLink size={14} /> Test Client Form
                                    </a>
                                </div>
                            </div>
                        ) : (
                            <>
                                {/* 4 Editorial KPI Cards */}
                                <section className="cs-kpi-grid">
                                    <article className="cs-kpi-card">
                                        <span className="cs-kpi-label">Body Weight</span>
                                        <div className="cs-kpi-val">
                                            {activeCheckin.weight_kg != null
                                                ? `${displayWeight(activeCheckin.weight_kg, unit)}`
                                                : '—'}
                                            <small>{unit}</small>
                                        </div>
                                        <div className="cs-kpi-sub">
                                            {activeCheckin.wow?.weight_kg != null ? (
                                                <span className="cs-delta-pill">
                                                    {displayWeightDelta(activeCheckin.wow?.weight_kg, unit)} WoW
                                                </span>
                                            ) : (
                                                <span className="cs-muted">Baseline week</span>
                                            )}
                                            {analytics?.since_start?.weight_kg != null &&
                                                activeCheckin.id === dossier?.checkins?.[0]?.id && (
                                                    <span className="cs-muted">
                                                        {displayWeightDelta(analytics?.since_start?.weight_kg, unit)} total
                                                    </span>
                                                )}
                                        </div>
                                    </article>

                                    <article className="cs-kpi-card">
                                        <span className="cs-kpi-label">Adherence</span>
                                        <div className="cs-kpi-val">
                                            {activeCheckin.training_adherence ?? '—'}
                                            <small>%</small>
                                        </div>
                                        <div className="cs-kpi-sub">
                                            <span className="cs-muted">
                                                Nutrition {activeCheckin.nutrition_adherence ?? '—'}%
                                            </span>
                                            {activeCheckin.wow?.training_adherence != null && (
                                                <span
                                                    className={`cs-delta-pill ${
                                                        activeCheckin.wow.training_adherence <= -15 ? 'delta-warn' : ''
                                                    }`}
                                                >
                                                    {activeCheckin.wow.training_adherence > 0 ? '+' : ''}
                                                    {activeCheckin.wow.training_adherence}%
                                                </span>
                                            )}
                                        </div>
                                    </article>

                                    <article className="cs-kpi-card">
                                        <span className="cs-kpi-label">Sleep Avg</span>
                                        <div className="cs-kpi-val">
                                            {activeCheckin.sleep_hours != null
                                                ? Number(activeCheckin.sleep_hours).toFixed(1)
                                                : '—'}
                                            <small>hrs</small>
                                        </div>
                                        <div className="cs-kpi-sub">
                                            {activeCheckin.wow?.sleep_hours != null ? (
                                                <span
                                                    className={`cs-delta-pill ${
                                                        activeCheckin.sleep_hours < 6 ? 'delta-warn' : ''
                                                    }`}
                                                >
                                                    {activeCheckin.wow.sleep_hours > 0 ? '+' : ''}
                                                    {activeCheckin.wow.sleep_hours}h WoW
                                                </span>
                                            ) : (
                                                <span className="cs-muted">Target ≥ 7.0h</span>
                                            )}
                                        </div>
                                    </article>

                                    <article className="cs-kpi-card">
                                        <span className="cs-kpi-label">Recovery & Waist</span>
                                        <div className="cs-kpi-val">
                                            {activeCheckin.energy_score ?? '—'}
                                            <small>/5 en</small>
                                        </div>
                                        <div className="cs-kpi-sub">
                                            <span className="cs-muted">
                                                Stress {activeCheckin.stress_score ?? '—'}/5
                                            </span>
                                            {activeCheckin.waist_cm && (
                                                <span className="cs-muted">
                                                    {activeCheckin.waist_cm} cm
                                                </span>
                                            )}
                                        </div>
                                    </article>
                                </section>

                                {/* Multi-App Imported Food & Macro Strip (only shown when client uploaded CSV/screenshot) */}
                                {activeCheckin.nutrition && (
                                    <section className="cs-nutr-strip">
                                        <div className="cs-nutr-left">
                                            <span className="cs-nutr-badge">
                                                <NutritionAppGlyph size={14} />
                                                <span>
                                                    Food Log
                                                    {activeCheckin.nutrition.days_logged
                                                        ? ` · ${activeCheckin.nutrition.days_logged}d avg`
                                                        : ''}
                                                </span>
                                            </span>
                                            <div className="cs-nutr-pills">
                                                {activeCheckin.nutrition.avg_calories != null && (
                                                    <span><strong>{activeCheckin.nutrition.avg_calories}</strong> kcal</span>
                                                )}
                                                {activeCheckin.nutrition.avg_protein_g != null && (
                                                    <span><strong>{activeCheckin.nutrition.avg_protein_g}g</strong> P</span>
                                                )}
                                                {activeCheckin.nutrition.avg_carbs_g != null && (
                                                    <span><strong>{activeCheckin.nutrition.avg_carbs_g}g</strong> C</span>
                                                )}
                                                {activeCheckin.nutrition.avg_fat_g != null && (
                                                    <span><strong>{activeCheckin.nutrition.avg_fat_g}g</strong> F</span>
                                                )}
                                                {activeCheckin.nutrition.avg_fiber_g != null && (
                                                    <span><strong>{activeCheckin.nutrition.avg_fiber_g}g</strong> Fiber</span>
                                                )}
                                            </div>
                                        </div>
                                        {activeCheckin.nutrition.has_screenshot && (
                                            <button
                                                type="button"
                                                className="cs-nutr-shot-btn"
                                                onClick={() => setNutrShotOpen(true)}
                                            >
                                                <ImageIcon size={13} /> Screenshot
                                            </button>
                                        )}
                                    </section>
                                )}

                                {/* Multi-Week Trajectory Card */}
                                <section className="cs-card">
                                    <div className="cs-card-head">
                                        <span className="cs-section-label">Trajectory</span>
                                        <div className="cs-seg">
                                            {['weight', 'adherence', 'sleep'].map((m) => (
                                                <button
                                                    key={m}
                                                    type="button"
                                                    className={sparkMetric === m ? 'active' : ''}
                                                    onClick={() => setSparkMetric(m)}
                                                >
                                                    {m === 'weight'
                                                        ? `Weight (${unit})`
                                                        : m === 'adherence'
                                                        ? 'Training %'
                                                        : 'Sleep'}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                    <TrendSparkline
                                        points={dossier.trend}
                                        metric={sparkMetric}
                                        unit={unit}
                                    />
                                </section>

                                {/* Client Reflections (Zero Tab-Switching) */}
                                <section className="cs-card cs-reflections">
                                    <span className="cs-section-label">
                                        Client Check-In · Week {activeCheckin.week_number}
                                    </span>
                                    <div className="cs-ref-grid">
                                        {activeCheckin.wins_note && (
                                            <div className="cs-ref-block">
                                                <span className="cs-ref-tag tag-win">Win</span>
                                                <p>{activeCheckin.wins_note}</p>
                                            </div>
                                        )}
                                        {activeCheckin.struggles_note && (
                                            <div className="cs-ref-block">
                                                <span className="cs-ref-tag tag-friction">Friction</span>
                                                <p>{activeCheckin.struggles_note}</p>
                                            </div>
                                        )}
                                    </div>
                                    {activeCheckin.client_note && (
                                        <blockquote className="cs-client-quote">
                                            “{activeCheckin.client_note}”
                                        </blockquote>
                                    )}
                                    {activeClient.coach_notes && (
                                        <div className="cs-private-note">
                                            <strong>Private Coach Context:</strong> {activeClient.coach_notes}
                                        </div>
                                    )}
                                </section>

                                {/* Before / After Progress Photo Drag Slider */}
                                <section className="cs-card cs-photo-section">
                                    <div className="cs-card-head">
                                        <span className="cs-section-label">Progress Comparison</span>
                                        {dossier.photo_compare?.before_checkin_id && (
                                            <span className="cs-mono-hint">Drag handle to compare</span>
                                        )}
                                    </div>
                                    <PhotoCompareSlider
                                        beforeUrl={
                                            dossier.photo_compare?.before_checkin_id
                                                ? studioPhotoUrl(dossier.photo_compare.before_checkin_id, 'front')
                                                : null
                                        }
                                        afterUrl={
                                            dossier.photo_compare?.after_checkin_id
                                                ? studioPhotoUrl(dossier.photo_compare.after_checkin_id, 'front')
                                                : null
                                        }
                                        beforeLabel={
                                            dossier.photo_compare?.before_week
                                                ? `Week ${dossier.photo_compare.before_week} · ${dossier.photo_compare.before_date}`
                                                : 'Baseline'
                                        }
                                        afterLabel={
                                            dossier.photo_compare?.after_week
                                                ? `Week ${dossier.photo_compare.after_week} · ${dossier.photo_compare.after_date}`
                                                : 'Latest'
                                        }
                                    />
                                </section>
                            </>
                        )}
                    </div>
                )}
            </main>

            {/* ===============================================================
                RIGHT PANEL: ANTI-LOOM REVIEW COMPOSER
               =============================================================== */}
            <aside className="cs-composer">
                <div className="cs-composer-head">
                    <div>
                        <span className="cs-section-label">Weekly Review Card</span>
                        {activeReview ? (
                            <span className="cs-engagement-pill">
                                {activeReview.client_viewed_at ? (
                                    <>
                                        <Eye size={12} /> Viewed {formatRelativeTime(activeReview.client_viewed_at)}
                                    </>
                                ) : (
                                    <>
                                        <Clock size={12} /> Sent · Unopened
                                    </>
                                )}
                            </span>
                        ) : (
                            <span className="cs-pending-pill">Ready to review</span>
                        )}
                    </div>
                    {draftSaved && (
                        <span className="cs-draft-pill">
                            <Check size={11} /> Draft saved
                        </span>
                    )}
                </div>

                {!activeCheckin ? (
                    <div className="cs-composer-empty">
                        Select a client with a submitted check-in to compose their Weekly Review Card.
                    </div>
                ) : (
                    <form className="cs-composer-form" onSubmit={handlePublishReview}>
                        {/* Anti-Loom Voice Note Recorder */}
                        <VoiceNoteRecorder
                            existingAudioUrl={
                                activeReview?.has_voice_note && !removeVoice
                                    ? studioVoiceUrl(activeReview.id)
                                    : null
                            }
                            existingDuration={activeReview?.voice_duration_sec || 0}
                            onRecordingReady={(file, dur) => {
                                setVoiceFile(file);
                                setVoiceDuration(dur);
                                setRemoveVoice(false);
                            }}
                            onRemoveExisting={() => setRemoveVoice(true)}
                        />

                        {/* Tactile Coaching Decision Chips */}
                        <div className="cs-field">
                            <label>Decision Tags</label>
                            <div className="cs-chips">
                                {ACTION_CHIP_OPTIONS.map((tag) => (
                                    <button
                                        key={tag}
                                        type="button"
                                        className={`cs-chip ${actionTags.includes(tag) ? 'selected' : ''}`}
                                        onClick={() => toggleTag(tag)}
                                    >
                                        {tag}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="cs-field">
                            <label htmlFor="rev-headline">Headline</label>
                            <input
                                id="rev-headline"
                                placeholder={`e.g. Great Week ${activeCheckin.week_number} momentum`}
                                value={headline}
                                onChange={(e) => {
                                    setHeadline(e.target.value);
                                    saveDraft({ headline: e.target.value });
                                }}
                            />
                        </div>

                        <div className="cs-field">
                            <label htmlFor="rev-note">Coach Note</label>
                            <textarea
                                id="rev-note"
                                rows={4}
                                placeholder="Short, human feedback referencing their week…"
                                value={coachNote}
                                onChange={(e) => {
                                    setCoachNote(e.target.value);
                                    saveDraft({ coachNote: e.target.value });
                                }}
                            />
                        </div>

                        <div className="cs-field">
                            <label htmlFor="rev-focus">Next Week Focus</label>
                            <input
                                id="rev-focus"
                                placeholder="One crisp priority for next week…"
                                value={nextFocus}
                                onChange={(e) => {
                                    setNextFocus(e.target.value);
                                    saveDraft({ nextFocus: e.target.value });
                                }}
                            />
                        </div>

                        <div className="cs-macro-row">
                            <div className="cs-field">
                                <label htmlFor="rev-cal">Calories (opt)</label>
                                <input
                                    id="rev-cal"
                                    type="number"
                                    placeholder="2100"
                                    value={caloriesTarget}
                                    onChange={(e) => {
                                        setCaloriesTarget(e.target.value);
                                        saveDraft({ caloriesTarget: e.target.value });
                                    }}
                                />
                            </div>
                            <div className="cs-field">
                                <label htmlFor="rev-prot">Protein g (opt)</label>
                                <input
                                    id="rev-prot"
                                    type="number"
                                    placeholder="150"
                                    value={proteinTarget}
                                    onChange={(e) => {
                                        setProteinTarget(e.target.value);
                                        saveDraft({ proteinTarget: e.target.value });
                                    }}
                                />
                            </div>
                        </div>

                        <button
                            type="submit"
                            className="cs-publish-btn"
                            disabled={publishing}
                        >
                            {publishing ? (
                                <Loader2 size={15} className="refel-spin" />
                            ) : (
                                <Send size={14} strokeWidth={1.8} />
                            )}
                            <span>
                                {activeReview ? 'Update & Copy Review Card' : 'Publish Review Card'}
                            </span>
                            <kbd>⌘↵</kbd>
                        </button>

                        {/* Published Card Share Strip */}
                        {activeReview && (
                            <div className="cs-published-strip">
                                <div className="cs-pub-top">
                                    <CheckCircle2 size={14} />
                                    <span>Client Review Card Live</span>
                                </div>
                                <div className="cs-pub-actions">
                                    <button
                                        type="button"
                                        className="cs-pub-btn"
                                        onClick={() => copyText(reviewFullUrl, 'Review Card link copied!')}
                                    >
                                        <Copy size={13} /> Copy Link
                                    </button>
                                    <a
                                        href={activeReview.review_url}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="cs-pub-btn cs-pub-btn-open"
                                    >
                                        <ExternalLink size={13} /> Open Card
                                    </a>
                                </div>
                            </div>
                        )}
                    </form>
                )}
            </aside>

            {/* ===============================================================
                QUIET OPTIONAL QUARTERLY LABS DRAWER
               =============================================================== */}
            {labsOpen && activeClient && (
                <LabsDrawer
                    client={activeClient}
                    onClose={() => setLabsOpen(false)}
                    onLabsChanged={() => {
                        loadInbox(true);
                        loadDossier(activeClient.id, selectedCheckinId);
                    }}
                />
            )}

            {/* ===============================================================
                MODAL: NEW CLIENT (+ INSTANT MAGIC LINK)
               =============================================================== */}
            {newClientModal && (
                <div className="cs-modal-backdrop" onClick={() => setNewClientModal(false)}>
                    <div className="cs-modal" onClick={(e) => e.stopPropagation()}>
                        <div className="cs-modal-head">
                            <h3>Add Client</h3>
                            <button type="button" className="cs-icon-circle" onClick={() => setNewClientModal(false)}>
                                <X size={15} />
                            </button>
                        </div>
                        {createdMagicLink ? (
                            <div className="cs-magic-ready">
                                <p>Client folder ready. Send this zero-login link so they can submit weekly check-ins in 90 seconds:</p>
                                <div className="cs-magic-url">{createdMagicLink}</div>
                                <div className="cs-modal-footer">
                                    <button
                                        type="button"
                                        className="cs-btn cs-btn-primary"
                                        onClick={() => copyText(createdMagicLink, 'Magic link copied!')}
                                    >
                                        <Copy size={14} /> Copy Magic Link
                                    </button>
                                    <button
                                        type="button"
                                        className="cs-btn cs-btn-secondary"
                                        onClick={() => setNewClientModal(false)}
                                    >
                                        Done
                                    </button>
                                </div>
                            </div>
                        ) : (
                            <form className="cs-modal-form" onSubmit={handleCreateClient}>
                                <div className="cs-field">
                                    <label>Client Full Name</label>
                                    <input
                                        required
                                        autoFocus
                                        placeholder="e.g. Jordan Taylor"
                                        value={newClientForm.name}
                                        onChange={(e) => setNewClientForm({ ...newClientForm, name: e.target.value })}
                                    />
                                </div>
                                <div className="cs-macro-row">
                                    <div className="cs-field">
                                        <label>Primary Goal</label>
                                        <select
                                            value={newClientForm.goal}
                                            onChange={(e) => setNewClientForm({ ...newClientForm, goal: e.target.value })}
                                        >
                                            <option value="fat_loss">Fat Loss</option>
                                            <option value="muscle_gain">Muscle Gain</option>
                                            <option value="recomp">Body Recomp</option>
                                            <option value="performance">Performance</option>
                                            <option value="maintenance">Maintenance</option>
                                        </select>
                                    </div>
                                    <div className="cs-field">
                                        <label>Target Weight ({unit})</label>
                                        <input
                                            type="number"
                                            step="0.1"
                                            placeholder={unit === 'lb' ? '165' : '75'}
                                            value={newClientForm.target_weight}
                                            onChange={(e) =>
                                                setNewClientForm({ ...newClientForm, target_weight: e.target.value })
                                            }
                                        />
                                    </div>
                                </div>
                                <div className="cs-field">
                                    <label>Private Coach Context (optional)</label>
                                    <textarea
                                        rows={2}
                                        placeholder="Travel schedule, injury history, macro strategy…"
                                        value={newClientForm.coach_notes}
                                        onChange={(e) =>
                                            setNewClientForm({ ...newClientForm, coach_notes: e.target.value })
                                        }
                                    />
                                </div>
                                <div className="cs-modal-footer">
                                    <button type="button" className="cs-btn cs-btn-secondary" onClick={() => setNewClientModal(false)}>
                                        Cancel
                                    </button>
                                    <button type="submit" className="cs-btn cs-btn-primary">
                                        Create & Generate Link
                                    </button>
                                </div>
                            </form>
                        )}
                    </div>
                </div>
            )}

            {/* ===============================================================
                MODAL: PRACTICE BRANDING & DEFAULTS
               =============================================================== */}
            {brandModal && (
                <div className="cs-modal-backdrop" onClick={() => setBrandModal(false)}>
                    <div className="cs-modal" onClick={(e) => e.stopPropagation()}>
                        <div className="cs-modal-head">
                            <h3>Studio Branding & Units</h3>
                            <button type="button" className="cs-icon-circle" onClick={() => setBrandModal(false)}>
                                <X size={15} />
                            </button>
                        </div>
                        <form className="cs-modal-form" onSubmit={handleSaveBrand}>
                            <div className="cs-field">
                                <label>Practice / Coaching Brand Name</label>
                                <input
                                    value={brandForm.practice_name}
                                    onChange={(e) => setBrandForm({ ...brandForm, practice_name: e.target.value })}
                                    placeholder="Vance Performance Studio"
                                />
                            </div>
                            <div className="cs-field">
                                <label>Coach Name</label>
                                <input
                                    value={brandForm.full_name}
                                    onChange={(e) => setBrandForm({ ...brandForm, full_name: e.target.value })}
                                />
                            </div>
                            <div className="cs-field">
                                <label>Card Tagline (shown on client links)</label>
                                <input
                                    value={brandForm.tagline}
                                    onChange={(e) => setBrandForm({ ...brandForm, tagline: e.target.value })}
                                    placeholder="Evidence-led weekly coaching."
                                />
                            </div>
                            <div className="cs-macro-row">
                                <div className="cs-field">
                                    <label>Weight Unit</label>
                                    <select
                                        value={brandForm.default_unit}
                                        onChange={(e) => setBrandForm({ ...brandForm, default_unit: e.target.value })}
                                    >
                                        <option value="kg">Metric (kg)</option>
                                        <option value="lb">Imperial (lb)</option>
                                    </select>
                                </div>
                                <div className="cs-field">
                                    <label>Check-In Day</label>
                                    <select
                                        value={brandForm.checkin_day}
                                        onChange={(e) => setBrandForm({ ...brandForm, checkin_day: e.target.value })}
                                    >
                                        {['Sunday', 'Monday', 'Friday', 'Saturday'].map((d) => (
                                            <option key={d} value={d}>{d}</option>
                                        ))}
                                    </select>
                                </div>
                            </div>
                            <div className="cs-field">
                                <label>Client Card Accent Color</label>
                                <div className="cs-swatches">
                                    {BRAND_SWATCHES.map((hex) => (
                                        <button
                                            key={hex}
                                            type="button"
                                            className={`cs-swatch ${brandForm.brand_color === hex ? 'selected' : ''}`}
                                            style={{ background: hex }}
                                            onClick={() => setBrandForm({ ...brandForm, brand_color: hex })}
                                        />
                                    ))}
                                </div>
                            </div>
                            <div className="cs-modal-footer">
                                <button type="button" className="cs-btn cs-btn-secondary" onClick={() => setBrandModal(false)}>
                                    Cancel
                                </button>
                                <button type="submit" className="cs-btn cs-btn-primary">
                                    Save Studio Brand
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* ===============================================================
                MODAL: EDIT CLIENT & SECURITY LINK CONTROLS
               =============================================================== */}
            {editClientModal && activeClient && (
                <div className="cs-modal-backdrop" onClick={() => setEditClientModal(false)}>
                    <div className="cs-modal" onClick={(e) => e.stopPropagation()}>
                        <div className="cs-modal-head">
                            <h3>Client Settings</h3>
                            <button type="button" className="cs-icon-circle" onClick={() => setEditClientModal(false)}>
                                <X size={15} />
                            </button>
                        </div>
                        <form className="cs-modal-form" onSubmit={handleSaveClientEdit}>
                            <div className="cs-field">
                                <label>Client Name</label>
                                <input
                                    required
                                    value={editForm.name}
                                    onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                                />
                            </div>
                            <div className="cs-macro-row">
                                <div className="cs-field">
                                    <label>Goal</label>
                                    <select
                                        value={editForm.goal}
                                        onChange={(e) => setEditForm({ ...editForm, goal: e.target.value })}
                                    >
                                        <option value="fat_loss">Fat Loss</option>
                                        <option value="muscle_gain">Muscle Gain</option>
                                        <option value="recomp">Body Recomp</option>
                                        <option value="performance">Performance</option>
                                        <option value="maintenance">Maintenance</option>
                                    </select>
                                </div>
                                <div className="cs-field">
                                    <label>Target Weight ({unit})</label>
                                    <input
                                        type="number"
                                        step="0.1"
                                        value={editForm.target_weight}
                                        onChange={(e) => setEditForm({ ...editForm, target_weight: e.target.value })}
                                    />
                                </div>
                            </div>
                            <div className="cs-field">
                                <label>Private Coach Notes</label>
                                <textarea
                                    rows={3}
                                    value={editForm.coach_notes}
                                    onChange={(e) => setEditForm({ ...editForm, coach_notes: e.target.value })}
                                />
                            </div>
                            <div className="cs-danger-row">
                                <button type="button" className="cs-link-util" onClick={handleRotateLink}>
                                    <RotateCw size={13} /> Rotate Check-In Link
                                </button>
                                <button type="button" className="cs-link-danger" onClick={handleDeleteClient}>
                                    <Trash2 size={13} /> Delete Client
                                </button>
                            </div>
                            <div className="cs-modal-footer">
                                <button type="button" className="cs-btn cs-btn-secondary" onClick={() => setEditClientModal(false)}>
                                    Cancel
                                </button>
                                <button type="submit" className="cs-btn cs-btn-primary">
                                    Save Changes
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Minimal Lightbox for Client's Private Nutrition Screenshot */}
            {nutrShotOpen && activeCheckin?.nutrition?.has_screenshot && (
                <div className="cs-modal-backdrop" onClick={() => setNutrShotOpen(false)}>
                    <div className="cs-modal cs-shot-modal" onClick={(e) => e.stopPropagation()}>
                        <div className="cs-modal-head">
                            <h3>Food Log · Week {activeCheckin.week_number}</h3>
                            <button type="button" className="cs-icon-circle" onClick={() => setNutrShotOpen(false)}>
                                <X size={15} />
                            </button>
                        </div>
                        <img
                            src={studioPhotoUrl(activeCheckin.id, 'nutrition')}
                            alt="Client nutrition summary screenshot"
                            className="cs-shot-img"
                        />
                    </div>
                </div>
            )}

            {/* Minimal Floating Toast */}
            {toast && <div className="cs-toast">{toast}</div>}
        </div>
    );
};

export default CoachStudio;
