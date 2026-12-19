/**
 * Live-site userscript tests (opt-in).
 *
 * Loads each userscript on its real target site (see fixtures/test-cases.ts) and checks that it
 * runs without throwing. These depend on third-party sites that change, rate-limit or block bots,
 * so they only run when LIVE_SITE_TESTS=1 (the scheduled workflow run, or a manual run with
 * "include live-site tests" checked).
 *
 * Only errors whose stack points into the userscript fail a test: the sites' own scripts may throw.
 * `expectedSelectors` are reported as annotations rather than failures until they have been
 * checked against each site.
 */

import { test, expect } from '@playwright/test'
import { getCIRunnableTests, getTestCases } from '../fixtures/test-cases'
import {
  collectPageErrors,
  injectUserscript,
  listUserscripts,
  userscriptRan,
  userscriptSourceUrl,
} from '../helpers/userscript-loader'

const LIVE = process.env.LIVE_SITE_TESTS === '1'
const INCLUDE_AUTH = process.env.INCLUDE_AUTH_TESTS === '1'

const scripts = new Map(listUserscripts().map((s) => [s.name, s]))
const cases = INCLUDE_AUTH ? getTestCases({ blocksAutomation: false }) : getCIRunnableTests()

test.describe('live sites', () => {
  test.skip(!LIVE, 'Set LIVE_SITE_TESTS=1 to run tests against the real target sites')

  for (const testCase of cases) {
    test(testCase.name, async ({ page }, testInfo) => {
      const script = scripts.get(testCase.scriptName)
      test.skip(!script, `${testCase.scriptName} is not in dist/`)
      if (!script) return
      if (testCase.timeout) test.setTimeout(testCase.timeout)

      const errors = collectPageErrors(page, userscriptSourceUrl(script.name))
      await injectUserscript(page, script, { offline: false })

      const response = await page.goto(testCase.targetUrl, { waitUntil: 'domcontentloaded' })
      test.skip(!!response && response.status() >= 400, `${testCase.targetUrl} answered ${response?.status()}`)
      await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {})
      await page.waitForTimeout(3_000)

      expect(await userscriptRan(page), `${script.name} did not run on ${page.url()}`).toBe(true)

      for (const selector of testCase.expectedSelectors ?? []) {
        const found = (await page.locator(selector).count()) > 0
        testInfo.annotations.push({ type: found ? 'selector found' : 'selector missing', description: selector })
      }

      if (testCase.verify) {
        const result = await testCase.verify(page)
        expect(result.passed, result.message).toBe(true)
      }

      expect(errors, `Uncaught errors from ${script.name} on ${testCase.targetUrl}`).toEqual([])
    })
  }
})
