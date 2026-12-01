import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['scripts/**/*.spec.ts', 'extensions/*/src/**/*.spec.ts'],
    environment: 'node',
  },
});
