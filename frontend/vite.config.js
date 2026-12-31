import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';
export default defineConfig(function (_a) {
    var mode = _a.mode;
    return ({
        plugins: [react()],
        base: mode === 'production' ? '/learnsync-demo/' : '/',
        resolve: {
            alias: {
                '@': path.resolve(__dirname, './src'),
            },
        },
        server: {
            port: 5173,
            proxy: {
                '/api': {
                    target: 'http://localhost:4000',
                    changeOrigin: true,
                },
                '/uploads': {
                    target: 'http://localhost:4000',
                    changeOrigin: true,
                },
                '/socket.io': {
                    target: 'http://localhost:4000',
                    ws: true,
                },
            },
        },
        preview: {
            host: '0.0.0.0',
            allowedHosts: true,
            proxy: {
                '/api': { target: 'http://127.0.0.1:4000', changeOrigin: true },
                '/uploads': { target: 'http://127.0.0.1:4000', changeOrigin: true },
                '/socket.io': { target: 'http://127.0.0.1:4000', ws: true },
            },
        },
        build: {
            outDir: 'dist',
            sourcemap: false,
        },
    });
});
