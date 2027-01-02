import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'node:path';

export default defineConfig(({ command }) => ({
  plugins: [react()],
  base: process.env.VITE_BASE_PATH ?? (command === 'build' ? '/Saurabh-exam-portal/' : '/'),
  resolve: {
    alias: [
      ...(command==='build'?[{find:'@/seeds/ssc-geometry-40m',replacement:path.resolve(__dirname,'./src/seeds/production-empty.ts')}]:[]),
      {find:'@',replacement:path.resolve(__dirname,'./src')},
    ],
  },
  build: { sourcemap: false },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./tests/setup.ts'],
    include: ['tests/**/*.test.{ts,tsx}'],
  },
}));
