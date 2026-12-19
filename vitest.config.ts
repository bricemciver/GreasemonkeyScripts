import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    // Unit tests live next to the plugins; tests/e2e holds Playwright specs that vitest must not run
    include: ['src/**/*.test.ts'],
  },
})
