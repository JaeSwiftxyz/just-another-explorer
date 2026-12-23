import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  base: '/explorer/app/',
  plugins: [react()],
  build: { outDir: 'dist', emptyOutDir: true },
});
