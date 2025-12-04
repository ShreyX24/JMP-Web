import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  optimizeDeps: {
    exclude: ['echarts']
  },
  build: {
    target: 'esnext',
    rollupOptions: {
      output: {
        manualChunks: {
          'echarts': ['echarts'],
          'vendor': ['react', 'react-dom']
        }
      }
    }
  },
  worker: {
    format: 'es'
  }
});
