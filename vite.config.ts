import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import basicSsl from '@vitejs/plugin-basic-ssl';

// `npm run dev:https` enables a local HTTPS dev server (required by some
// browsers for webcam access). The default `npm run dev` stays plain HTTP,
// which is fine behind an HTTPS reverse proxy (Vercel / preview tunnels).
const useHttps = process.env.HTTPS === 'true';

const base = process.env.NODE_ENV === 'production' ? '/live-beauty-score/' : '/';

export default defineConfig({
  base,
  plugins: [react(), ...(useHttps ? [basicSsl()] : [])],
  server: {
    port: 5173,
    host: '0.0.0.0',
    // accept preview-tunnel hosts (dev convenience)
    allowedHosts: true,
    // /api → local YouCam proxy (npm run proxy). On Vercel the same path is
    // served by the api/youcam.mjs serverless function.
    proxy: {
      '/api': {
        target: 'http://localhost:8787',
        changeOrigin: true,
      },
    },
    ...(useHttps ? { https: {} } : {}),
  },
  preview: {
    port: 4173,
    host: '0.0.0.0',
  },
  test: {
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
    environment: 'node',
  },
});
