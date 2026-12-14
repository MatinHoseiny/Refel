import React from 'react';
import { RefelLockup } from './RefelLogo';

class ErrorBoundary extends React.Component {
    constructor(props) {
        super(props);
        this.state = { hasError: false };
    }

    static getDerivedStateFromError() {
        return { hasError: true };
    }

    componentDidCatch(error, info) {
        console.error('Refel UI ErrorBoundary caught:', error, info);
    }

    render() {
        if (!this.state.hasError) {
            return this.props.children;
        }
        return (
            <div
                style={{
                    minHeight: '100vh',
                    background: '#F6F3EE',
                    color: '#111317',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: 24,
                }}
            >
                <div
                    style={{
                        maxWidth: 440,
                        width: '100%',
                        background: '#FAF8F4',
                        border: '1px solid rgba(17, 19, 23, 0.1)',
                        borderRadius: 22,
                        padding: '30px 28px',
                        textAlign: 'center',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: 14,
                    }}
                >
                    <RefelLockup size={26} variant="light" />
                    <h1
                        style={{
                            fontFamily: "var(--font-display, 'Instrument Serif', Georgia, serif)",
                            fontSize: '2rem',
                            fontWeight: 400,
                            lineHeight: 1.1,
                        }}
                    >
                        Something interrupted the studio
                    </h1>
                    <p style={{ fontSize: '0.88rem', color: '#525760', lineHeight: 1.55 }}>
                        Your saved drafts and client records are safe. Reload to resume right where you left off.
                    </p>
                    <div style={{ display: 'flex', gap: 10, marginTop: 6 }}>
                        <button
                            type="button"
                            onClick={() => window.location.reload()}
                            style={{
                                padding: '10px 20px',
                                borderRadius: 999,
                                border: 'none',
                                background: '#111317',
                                color: '#F6F3EE',
                                fontSize: '0.85rem',
                                fontWeight: 500,
                                cursor: 'pointer',
                            }}
                        >
                            Reload Studio
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                window.location.href = '/';
                            }}
                            style={{
                                padding: '10px 18px',
                                borderRadius: 999,
                                border: '1px solid rgba(17, 19, 23, 0.16)',
                                background: '#FFFFFF',
                                color: '#111317',
                                fontSize: '0.85rem',
                                fontWeight: 500,
                                cursor: 'pointer',
                            }}
                        >
                            Return Home
                        </button>
                    </div>
                </div>
            </div>
        );
    }
}

export default ErrorBoundary;
