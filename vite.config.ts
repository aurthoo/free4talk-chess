import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // Relative paths make the build work at a GitHub Pages project subpath.
  base: './',
  build: {
    target: 'es2020',
    assetsInlineLimit: 0
  }
});
