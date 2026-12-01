import { defineConfig } from 'vite';

export default defineConfig({
  // Keep assets working on both local development and GitHub Pages project URLs.
  base: './',
  build: { outDir: 'dist', assetsDir: 'assets', target: 'es2020' }
});
