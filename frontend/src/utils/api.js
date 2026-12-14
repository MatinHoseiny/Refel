import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';
const TOKEN_KEY = 'refel_token';
const MEDIA_TOKEN_KEY = 'refel_media_token';
const PRACTITIONER_KEY = 'refel_practitioner';

export const getAuthToken = () => localStorage.getItem(TOKEN_KEY);
export const getMediaToken = () => localStorage.getItem(MEDIA_TOKEN_KEY);

export const setAuthSession = (token, practitioner, mediaToken = null) => {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    if (mediaToken) localStorage.setItem(MEDIA_TOKEN_KEY, mediaToken);
    if (practitioner) localStorage.setItem(PRACTITIONER_KEY, JSON.stringify(practitioner));
};

export const getStoredPractitioner = () => {
    try {
        const raw = localStorage.getItem(PRACTITIONER_KEY);
        return raw ? JSON.parse(raw) : null;
    } catch {
        return null;
    }
};

export const clearAuthSession = () => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(MEDIA_TOKEN_KEY);
    localStorage.removeItem(PRACTITIONER_KEY);
};

export const getApiErrorMessage = (err, fallback = 'Request failed. Please try again.') => {
    if (!err) return fallback;
    if (!err.response) {
        return 'Cannot reach the Refel server right now. Check your connection and try again.';
    }
    if (err.response.status === 429) {
        return err.response.data?.detail || 'Too many requests — please wait a moment and try again.';
    }
    if (err.response.status === 413) {
        return err.response.data?.detail || 'File is too large. Please choose a smaller file.';
    }
    return err.response.data?.detail || fallback;
};

export const api = axios.create({
    baseURL: API_BASE_URL,
    headers: { 'Content-Type': 'application/json' },
    timeout: 30000,
});

api.interceptors.request.use((config) => {
    const token = getAuthToken();
    if (token && !config.headers.Authorization) {
        config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
});

api.interceptors.response.use(
    (response) => response,
    (error) => {
        if (
            error?.response?.status === 401 &&
            typeof window !== 'undefined' &&
            window.location.pathname.startsWith('/app')
        ) {
            clearAuthSession();
            window.location.replace('/auth?reason=expired');
        }
        return Promise.reject(error);
    }
);

// =========================================================================
// AUTH & BRANDING
// =========================================================================
export const authAPI = {
    register: (payload) => api.post('/auth/register', payload),
    login: (payload) => api.post('/auth/login', payload),
    demo: () => api.post('/auth/demo'),
    me: () => api.get('/auth/me'),
    updateMe: (payload) => api.put('/auth/me', payload),
};

// =========================================================================
// COACH SPEED STUDIO
// =========================================================================
export const studioAPI = {
    getInbox: (includeArchived = false) =>
        api.get('/studio/inbox', { params: { include_archived: includeArchived } }),
    getClient: (clientId) => api.get(`/studio/clients/${clientId}`),
    createClient: (payload) => api.post('/studio/clients', payload),
    updateClient: (clientId, payload) => api.put(`/studio/clients/${clientId}`, payload),
    rotateToken: (clientId) => api.post(`/studio/clients/${clientId}/rotate-token`),
    deleteClient: (clientId) => api.delete(`/studio/clients/${clientId}`),

    publishReview: (checkinId, formData) =>
        api.post(`/studio/checkins/${checkinId}/review`, formData, {
            headers: { 'Content-Type': 'multipart/form-data' },
            timeout: 45000,
        }),

    // Quiet Optional Quarterly Labs Drawer
    listLabs: (clientId) => api.get(`/studio/clients/${clientId}/labs`),
    addLabMarker: (clientId, payload) => api.post(`/studio/clients/${clientId}/labs`, payload),
    uploadLabPdf: (clientId, file) => {
        const fd = new FormData();
        fd.append('file', file);
        return api.post(`/studio/clients/${clientId}/labs/upload`, fd, {
            headers: { 'Content-Type': 'multipart/form-data' },
            timeout: 90000,
        });
    },
    deleteLabMarker: (markerId) => api.delete(`/studio/labs/${markerId}`),
};

// =========================================================================
// ZERO-LOGIN CLIENT MAGIC LINKS
// =========================================================================
export const publicAPI = {
    getCheckinForm: (checkinToken) =>
        axios.get(`${API_BASE_URL}/public/checkin/${checkinToken}`),
    parseNutrition: (checkinToken, formData) =>
        axios.post(`${API_BASE_URL}/public/checkin/${checkinToken}/parse-nutrition`, formData, {
            headers: { 'Content-Type': 'multipart/form-data' },
            timeout: 45000,
        }),
    submitCheckin: (checkinToken, formData) =>
        axios.post(`${API_BASE_URL}/public/checkin/${checkinToken}`, formData, {
            headers: { 'Content-Type': 'multipart/form-data' },
            timeout: 45000,
        }),
    getReviewCard: (reviewToken) =>
        axios.get(`${API_BASE_URL}/public/review/${reviewToken}`),
};

// =========================================================================
// SCOPED PRIVATE MEDIA URL HELPERS (Uses short-lived media_token, NEVER master JWT)
// =========================================================================
export const studioPhotoUrl = (checkinId, slot = 'front') => {
    const mt = getMediaToken();
    return `${API_BASE_URL}/studio/media/photo/${checkinId}/${slot}?mt=${encodeURIComponent(mt || '')}`;
};

export const studioVoiceUrl = (reviewId) => {
    const mt = getMediaToken();
    return `${API_BASE_URL}/studio/media/voice/${reviewId}?mt=${encodeURIComponent(mt || '')}`;
};

// =========================================================================
// UNIT & FORMAT UTILITIES
// =========================================================================
const KG_TO_LB = 2.20462262;

export const displayWeight = (kg, unit = 'kg') => {
    if (kg === null || kg === undefined || Number.isNaN(Number(kg))) return null;
    const val = unit === 'lb' ? Number(kg) * KG_TO_LB : Number(kg);
    return Number(val.toFixed(1));
};

export const displayWeightDelta = (deltaKg, unit = 'kg') => {
    if (deltaKg === null || deltaKg === undefined || Number.isNaN(Number(deltaKg))) return null;
    const val = unit === 'lb' ? Number(deltaKg) * KG_TO_LB : Number(deltaKg);
    const rounded = Number(val.toFixed(1));
    if (rounded === 0) return `0.0 ${unit}`;
    return `${rounded > 0 ? '+' : ''}${rounded.toFixed(1)} ${unit}`;
};

export const inputWeightToKg = (val, unit = 'kg') => {
    if (val === '' || val === null || val === undefined) return '';
    const num = Number(val);
    if (Number.isNaN(num)) return '';
    return unit === 'lb' ? (num / KG_TO_LB).toFixed(2) : num.toFixed(2);
};

export const GOAL_LABELS = {
    fat_loss: 'Fat Loss',
    muscle_gain: 'Muscle Gain',
    recomp: 'Body Recomp',
    performance: 'Performance',
    maintenance: 'Maintenance',
};

export const formatRelativeTime = (iso) => {
    if (!iso) return '';
    const diffMs = Date.now() - new Date(iso).getTime();
    const mins = Math.floor(diffMs / 60000);
    if (mins < 1) return 'just now';
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    const days = Math.floor(hrs / 24);
    if (days === 1) return 'yesterday';
    return `${days}d ago`;
};

// =========================================================================
// CLIENT-SIDE CANVAS IMAGE COMPRESSOR (12 MB iPhone JPEG -> ~180 KB)
// =========================================================================
export const compressImageFile = (file, maxDimension = 1400, quality = 0.84) =>
    new Promise((resolve) => {
        if (!file || !file.type.startsWith('image/')) {
            resolve(file);
            return;
        }
        const img = new Image();
        const url = URL.createObjectURL(file);
        img.onload = () => {
            URL.revokeObjectURL(url);
            let { width, height } = img;
            if (width <= maxDimension && height <= maxDimension && file.size < 800 * 1024) {
                resolve(file);
                return;
            }
            const scale = Math.min(maxDimension / width, maxDimension / height, 1);
            width = Math.round(width * scale);
            height = Math.round(height * scale);
            const canvas = document.createElement('canvas');
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0, width, height);
            canvas.toBlob(
                (blob) => {
                    if (!blob) {
                        resolve(file);
                        return;
                    }
                    const compressed = new File(
                        [blob],
                        file.name.replace(/\.[^.]+$/, '.jpg'),
                        { type: 'image/jpeg' }
                    );
                    resolve(compressed);
                },
                'image/jpeg',
                quality
            );
        };
        img.onerror = () => {
            URL.revokeObjectURL(url);
            resolve(file);
        };
        img.src = url;
    });
