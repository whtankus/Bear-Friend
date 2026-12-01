import { defineConfig } from 'vite';

// Relative paths support deployment under the GitHub Pages project URL.
export default defineConfig({ base: './', build: { target: 'es2020' } });
