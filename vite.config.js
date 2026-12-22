import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In development the page runs on Vite (5173) and sends /api calls to the Blast server (3000).
export default defineConfig({
  base: './', // works on a site root and under /eBlast/ on GitHub Pages
  plugins: [react()],
  server: {
    port: Number(process.env.BLAST_DEV_PORT) || 5173,
    strictPort: true,
    proxy: { '/api': { target: `http://localhost:${process.env.PORT || 3000}`, changeOrigin: true } },
  },
  build: { outDir: 'dist', emptyOutDir: true },
});
