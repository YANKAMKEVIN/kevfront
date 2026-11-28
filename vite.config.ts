import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  build: { target: 'es2020', assetsInlineLimit: 0, chunkSizeWarningLimit: 600 },
  test: { include: process.env.SIM ? ['tools/**/*.test.ts'] : ['tests/**/*.test.ts'], environment: 'node',
    // Les simulations longues (campagne, IA contre IA) dépassent 5 s sur une machine chargée.
    testTimeout: 120_000,
  },
});
