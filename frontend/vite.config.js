import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
    plugins: [react()],
    server: {
        host: '0.0.0.0',
        port: 5173,
        allowedHosts: true,
        watch: {
            usePolling: true,
            interval: 400,
        },
        proxy: {
            '/api': {
                target: process.env.VITE_BACKEND_URL || 'http://backend:8000',
                changeOrigin: true,
            },
        },
    },
    build: {
        outDir: 'dist',
        sourcemap: false,
    },
})
