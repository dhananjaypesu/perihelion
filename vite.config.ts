import { defineConfig } from 'vitest/config';

export default defineConfig({
  // relative base so the build works under github.io/<repo>/
  base: './',
  test: {
    include: ['tests/**/*.test.ts'],
  },
});
