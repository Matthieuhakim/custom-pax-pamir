import { defineConfig } from 'vite';

// Relative base so the build works at any path (GitHub Pages serves it under /<repo>/).
export default defineConfig({
  base: './',
  // Card art lives in public/assets/, so keep Vite's hashed bundles in their own folder.
  build: { assetsDir: 'static' },
});
