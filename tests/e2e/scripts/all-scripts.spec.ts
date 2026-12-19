/**
 * Offline userscript tests.
 *
 * For every built userscript in dist/ this checks that:
 * 1. Its metadata block is valid (name, version, at least one @match).
 * 2. It runs without uncaught errors on a stub page served at a URL matching its first @match.
 *
 * All network traffic is intercepted (the stub page is the only thing served, every other request
 * gets a 404 and GM_xmlhttpRequest answers 404), so these tests are deterministic and safe to run
 * on every push.
 */

import { test, expect } from '@playwright/test'
import {
  collectPageErrors,
  injectUserscript,
  listUserscripts,
  urlForMatchPattern,
  userscriptRan,
} from '../helpers/userscript-loader'

const STUB_PAGE = `<!DOCTYPE html>
<html>
  <head><title>Userscript test page</title></head>
  <body>
    <header><nav><ul><li><a href="/">Home</a></li></ul></nav></header>
    <main id="content"><h1>Userscript test page</h1><p>Test content</p></main>
  </body>
</html>`

const scripts = listUserscripts()

test('dist/ contains built userscripts', () => {
  expect(scripts.length, 'Run `pnpm run build` before the e2e tests').toBeGreaterThan(0)
})

for (const script of scripts) {
  test.describe(script.name, () => {
    test('has valid metadata', () => {
      expect(script.metadata.name).toBeTruthy()
      expect(script.metadata.version).toMatch(/^\d+\.\d+\.\d+/)
      expect(script.metadata.match.length).toBeGreaterThan(0)
    })

    test('runs without errors on a matching page', async ({ page }) => {
      const url = urlForMatchPattern(script.metadata.match[0])

      await page.route('**/*', (route) => {
        const request = route.request()
        if (request.isNavigationRequest() && request.frame() === page.mainFrame()) {
          return route.fulfill({ status: 200, contentType: 'text/html', body: STUB_PAGE })
        }
        return route.fulfill({ status: 404, body: '' })
      })

      const errors = collectPageErrors(page)
      await injectUserscript(page, script, { offline: true })

      await page.goto(url, { waitUntil: 'load' })
      // Let timers, observers and (stubbed) requests settle
      await page.waitForTimeout(1_500)

      expect(await userscriptRan(page), `${script.name} did not run on ${url}`).toBe(true)
      expect(errors, `Uncaught errors from ${script.name} on ${url}`).toEqual([])
    })
  })
}
