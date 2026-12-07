import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // Relative asset paths, so the built app works from any folder or sub-path
  // (e.g. https://<user>.github.io/<repo>/ on GitHub Pages) as well as at a domain root.
  base: './',
  server: { port: 5178 },
});
