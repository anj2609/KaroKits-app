import { defineConfig } from 'vite';

export default defineConfig({
  server: { port: 5173, host: true },
  build: {
    /* Capacitor serves from the filesystem, so relative asset URLs are
       required for the eventual Android/iOS wrap to work unchanged. */
    assetsDir: 'assets',
    outDir: 'dist',
  },
  base: './',
});
