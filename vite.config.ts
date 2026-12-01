import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // Relative base ensures the app works on any GitHub Pages repo URL (https://<user>.github.io/<repo>/)
  base: './',
});
