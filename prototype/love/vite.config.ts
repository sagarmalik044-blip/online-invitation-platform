import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The loveinvite-mirror prototype: marketing only, no router, no 3D engine.
// Its own port (5300); the owner's preview on 5174 is never touched.
export default defineConfig({
  plugins: [react()],
  build: {
    target: 'es2022',
    cssCodeSplit: false,
  },
});
