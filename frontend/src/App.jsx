import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext';
import ErrorBoundary from './components/ErrorBoundary';
import LandingPage from './components/LandingPage';
import AuthPage from './components/AuthPage';
import CoachStudio from './components/CoachStudio';
import ClientCheckInPage from './components/ClientCheckInPage';
import ClientReviewCard from './components/ClientReviewCard';

function App() {
    return (
        <ErrorBoundary>
            <ThemeProvider>
                <BrowserRouter>
                    <Routes>
                        <Route path="/" element={<LandingPage />} />
                        <Route path="/auth" element={<AuthPage />} />
                        <Route path="/app/*" element={<CoachStudio />} />
                        <Route path="/c/:token" element={<ClientCheckInPage />} />
                        <Route path="/r/:token" element={<ClientReviewCard />} />
                        <Route path="*" element={<Navigate to="/" replace />} />
                    </Routes>
                </BrowserRouter>
            </ThemeProvider>
        </ErrorBoundary>
    );
}

export default App;
