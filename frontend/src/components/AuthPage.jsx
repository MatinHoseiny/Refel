import React, { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowRight, ShieldCheck, ArrowLeft } from 'lucide-react';
import { RefelLockup } from './RefelLogo';
import { authAPI, setAuthSession, getApiErrorMessage } from '../utils/api';
import './AuthPage.css';

export function AuthPage() {
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const initialMode = searchParams.get('mode') === 'register' ? 'register' : 'login';
    const sessionExpired = searchParams.get('reason') === 'expired';

    const [mode, setMode] = useState(initialMode);
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [fullName, setFullName] = useState('');
    const [practiceName, setPracticeName] = useState('');
    const [role, setRole] = useState('Performance Coach');
    const [defaultUnit, setDefaultUnit] = useState('kg');
    const [error, setError] = useState(null);
    const [submitting, setSubmitting] = useState(false);
    const [demoLoading, setDemoLoading] = useState(false);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError(null);
        setSubmitting(true);
        try {
            const { data } =
                mode === 'register'
                    ? await authAPI.register({
                          email,
                          password,
                          full_name: fullName,
                          practice_name: practiceName,
                          role,
                          default_unit: defaultUnit,
                      })
                    : await authAPI.login({ email, password });

            setAuthSession(data.token, data.practitioner, data.media_token);
            navigate('/app');
        } catch (err) {
            setError(getApiErrorMessage(err, 'Authentication failed. Please check your credentials.'));
        } finally {
            setSubmitting(false);
        }
    };

    const handleDemo = async () => {
        setError(null);
        setDemoLoading(true);
        try {
            const { data } = await authAPI.demo();
            setAuthSession(data.token, data.practitioner, data.media_token);
            navigate('/app');
        } catch (err) {
            setError(getApiErrorMessage(err, 'Could not start demo studio.'));
        } finally {
            setDemoLoading(false);
        }
    };

    return (
        <div className="refel-auth-page">
            {/* Left Editorial Obsidian Panel — Fixed 100vh so it NEVER shifts or refreshes */}
            <aside className="refel-auth-aside">
                <button type="button" className="refel-auth-back" onClick={() => navigate('/')}>
                    <ArrowLeft size={14} />
                    <span>Back to Refel</span>
                </button>

                <div className="refel-auth-aside-body">
                    <RefelLockup size={30} variant="dark" subtitle="COACH REVIEW STUDIO" />
                    <h1 className="font-display">
                        Every weekly check-in,
                        <br />
                        reviewed in <em>sixty seconds.</em>
                    </h1>
                    <p>
                        Replace Google Forms, spreadsheets, and Sunday Loom fatigue with one keyboard-fast Speed Inbox, Silent-Drift churn alerts, and shareable Weekly Review Cards.
                    </p>
                </div>

                <div className="refel-auth-trust">
                    <ShieldCheck size={16} color="#8FC0A9" />
                    <span>Private tokenized client links — zero app download or password needed for clients.</span>
                </div>
            </aside>

            {/* Right Auth Form Panel — Top-anchored card so tabs stay pinned & expand downward smoothly */}
            <main className="refel-auth-main">
                <div className="refel-auth-card">
                    {/* Spring-Gliding Segmented Toggle */}
                    <div className="refel-auth-tabs" role="tablist">
                        {[
                            { id: 'login', label: 'Sign in' },
                            { id: 'register', label: 'Create studio' },
                        ].map((tab) => {
                            const active = mode === tab.id;
                            return (
                                <button
                                    key={tab.id}
                                    type="button"
                                    role="tab"
                                    aria-selected={active}
                                    className={active ? 'active' : ''}
                                    onClick={() => {
                                        setMode(tab.id);
                                        setError(null);
                                    }}
                                >
                                    {active && (
                                        <motion.span
                                            layoutId="refel-auth-pill"
                                            className="refel-auth-tab-pill"
                                            transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                                        />
                                    )}
                                    <span className="refel-auth-tab-label">{tab.label}</span>
                                </button>
                            );
                        })}
                    </div>

                    <div className="refel-auth-heading">
                        <AnimatePresence mode="wait" initial={false}>
                            <motion.div
                                key={mode}
                                initial={{ opacity: 0, y: 4 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: -4 }}
                                transition={{ duration: 0.16, ease: 'easeOut' }}
                            >
                                <h2 className="font-display">
                                    {mode === 'login' ? 'Welcome back' : 'Open your coach studio'}
                                </h2>
                                <p>
                                    {mode === 'login'
                                        ? 'Sign in to review pending check-ins and publish client cards.'
                                        : 'Start generating zero-login check-in links for your roster in under a minute.'}
                                </p>
                            </motion.div>
                        </AnimatePresence>
                    </div>

                    {sessionExpired && !error && (
                        <div className="refel-auth-error" style={{ marginBottom: 14 }}>
                            Your session expired. Sign in again — any unsaved review drafts are still preserved.
                        </div>
                    )}

                    <form onSubmit={handleSubmit} className="refel-auth-form">
                        <AnimatePresence initial={false}>
                            {mode === 'register' && (
                                <motion.div
                                    key="register-extra-fields"
                                    className="refel-register-collapse"
                                    initial={{ height: 0, opacity: 0 }}
                                    animate={{ height: 'auto', opacity: 1 }}
                                    exit={{ height: 0, opacity: 0 }}
                                    transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                                >
                                    <div className="refel-register-inner">
                                        <div className="refel-field">
                                            <label htmlFor="refel-fullname">Full name</label>
                                            <input
                                                id="refel-fullname"
                                                type="text"
                                                required
                                                placeholder="Dr. Elena Vance"
                                                value={fullName}
                                                onChange={(e) => setFullName(e.target.value)}
                                            />
                                        </div>
                                        <div className="refel-field-row">
                                            <div className="refel-field">
                                                <label htmlFor="refel-practice">Coaching Brand</label>
                                                <input
                                                    id="refel-practice"
                                                    type="text"
                                                    placeholder="Vance Performance"
                                                    value={practiceName}
                                                    onChange={(e) => setPracticeName(e.target.value)}
                                                />
                                            </div>
                                            <div className="refel-field">
                                                <label htmlFor="refel-unit">Weight Unit</label>
                                                <select
                                                    id="refel-unit"
                                                    value={defaultUnit}
                                                    onChange={(e) => setDefaultUnit(e.target.value)}
                                                >
                                                    <option value="kg">Metric (kg)</option>
                                                    <option value="lb">Imperial (lb)</option>
                                                </select>
                                            </div>
                                        </div>
                                        <div className="refel-field">
                                            <label htmlFor="refel-role">Focus</label>
                                            <select
                                                id="refel-role"
                                                value={role}
                                                onChange={(e) => setRole(e.target.value)}
                                            >
                                                <option value="Performance Coach">Online Gym / Performance Coach</option>
                                                <option value="Nutrition Coach">Nutritionist / Dietitian</option>
                                                <option value="Physique Coach">Physique / Strength Coach</option>
                                                <option value="Longevity Coach">Health &amp; Longevity Coach</option>
                                            </select>
                                        </div>
                                    </div>
                                </motion.div>
                            )}
                        </AnimatePresence>

                        <div className="refel-field">
                            <label htmlFor="refel-email">Work email</label>
                            <input
                                id="refel-email"
                                type="email"
                                required
                                placeholder="coach@studio.com"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                            />
                        </div>

                        <div className="refel-field">
                            <label htmlFor="refel-password">Password</label>
                            <input
                                id="refel-password"
                                type="password"
                                required
                                minLength={8}
                                maxLength={72}
                                placeholder={mode === 'register' ? '8–72 characters' : 'Enter password'}
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                            />
                        </div>

                        {error && <div className="refel-auth-error">{error}</div>}

                        <button type="submit" className="refel-auth-submit" disabled={submitting}>
                            {submitting
                                ? 'Please wait...'
                                : mode === 'login'
                                ? 'Sign in to Studio'
                                : 'Create Coach Studio'}
                            <ArrowRight size={15} />
                        </button>
                    </form>

                    <div className="refel-auth-divider">
                        <span>or preview instantly</span>
                    </div>

                    <button
                        type="button"
                        className="refel-auth-demo-btn"
                        onClick={handleDemo}
                        disabled={demoLoading}
                    >
                        <span>
                            {demoLoading
                                ? 'Loading 4 live demo clients...'
                                : 'Launch Live Demo Studio (4 Clients)'}
                        </span>
                        <ArrowRight size={15} />
                    </button>
                </div>
            </main>
        </div>
    );
}

export default AuthPage;
