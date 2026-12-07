import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import rwa from './api/rwa.js';

export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'local-rwa-function',
      configureServer(server) {
        const { CMC_API_KEY } = loadEnv(mode, server.config.envDir, 'CMC_API_KEY');
        if (process.env.CMC_API_KEY === undefined && CMC_API_KEY !== undefined) {
          process.env.CMC_API_KEY = CMC_API_KEY;
        }
        server.middlewares.use((req, res, next) => {
          if (new URL(req.url, 'http://localhost').pathname !== '/api/rwa') return next();
          return rwa(req, res);
        });
      },
    },
  ],
}));
