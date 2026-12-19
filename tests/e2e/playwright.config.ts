/**
 * Playwright configuration for the userscript browser tests.
 *
 * Run from the repository root with `pnpm run test:e2e` (after `pnpm run build`).
 * Reports are written to e2e-results/ at the repository root.
 */

import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig, devices } from '@playwright/test'

const results = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../e2e-results')

export default defineConfig({
  testDir: './scripts',
  outputDir: path.join(results, 'artifacts'),
  timeout: 60_000,
  expect: {
    timeout: 10_000,
  },
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: [
    ['list'],
    ['html', { open: 'never', outputFolder: path.join(results, 'html') }],
    ['json', { outputFile: path.join(results, 'results.json') }],
    ['junit', { outputFile: path.join(results, 'results.xml') }],
  ],
  use: {
    headless: true,
    // Userscripts are injected as init scripts; don't let page CSPs block them
    bypassCSP: true,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    viewport: { width: 1920, height: 1080 },
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
})
