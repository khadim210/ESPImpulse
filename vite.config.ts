import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  optimizeDeps: {
    exclude: ['lucide-react'],
    // xlsx-js-style ships only a CommonJS entry; pre-bundling it makes the
    // dynamic import resolvable in dev (the error overlay hit this).
    include: ['xlsx-js-style'],
  },
});
