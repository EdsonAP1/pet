/// <reference types="vitest" />
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';

export default defineConfig({
  base: './',
  plugins: [react()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    port: 5173,
    open: false,
    // El vigilante de archivos provoca errores EBUSY al escribir (antivirus o
    // sistema de archivos virtualizado) y corrompe la cache del optimizador.
    // No se necesita HMR: la recarga es manual con Ctrl+Shift+R.
    watch: null,
  },
  optimizeDeps: {
    // Entradas explícitas para que la caché del optimizador sea reproducible.
    include: [
      'react',
      'react-dom',
      'react-dom/client',
      'three',
      '@react-three/fiber',
      '@react-three/drei',
      'chart.js',
      'react-chartjs-2',
    ],
  },
  build: {
    target: 'es2022',
    outDir: 'dist',
    chunkSizeWarningLimit: 1400,
    rollupOptions: {
      output: {
        // Rollup 5 exige la forma de función para manualChunks.
        manualChunks(id: string) {
          if (/[\\/]node_modules[\\/].*[\\/]three[\\/]/.test(id)) return 'three';
          if (id.includes('@react-three')) return 'r3f';
          if (id.includes('chart.js') || id.includes('react-chartjs-2')) return 'charts';
          return undefined;
        },
      },
    },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.{ts,tsx}'],
    reporters: ['default'],
    testTimeout: 20000,
    // El pool "forks" lanza procesos hijos con pipes, que algunos entornos
    // (sandbox de Windows) bloquean con EPERM. Los hilos funcionan siempre.
    pool: 'threads',
    fileParallelism: false,
  },
});
