import path from 'path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, '.'),
    },
  },
  test: {
    environment: 'jsdom',
    include: ['tests/**/*.test.ts', 'tests/**/*.test.tsx'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json-summary', 'html'],
      include: [
        'src/App.tsx',
        'src/app/**/*.ts',
        'src/hooks/**/*.ts',
        'src/services/**/*.ts',
        'src/lib/**/*.ts',
        'src/components/**/*.tsx',
      ],
      exclude: ['src/**/index.ts'],
      thresholds: {
        lines: 98,
        functions: 99,
        branches: 90,
        statements: 98,
      },
    },
  },
});
