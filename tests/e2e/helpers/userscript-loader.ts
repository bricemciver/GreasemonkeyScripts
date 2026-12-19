/**
 * Userscript loader.
 *
 * Reads built userscripts from dist/ and injects them into a Playwright page the way a userscript
 * manager would: only on URLs matching an @match pattern, only in the top frame, at the @run-at
 * phase, with the GM APIs from the shim in scope.
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Page } from '@playwright/test'
import { exposeGMRequest, gmShimSource } from './gm-shim'

export const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
export const DIST_DIR = path.join(REPO_ROOT, 'dist')

export interface UserscriptMetadata {
  name: string
  version: string
  description: string
  match: string[]
  grant: string[]
  runAt: string
}

export interface Userscript {
  /** File name without the .user.js extension */
  name: string
  path: string
  metadata: UserscriptMetadata
}

/** Source URL given to injected scripts, so their errors can be told apart from the page's own. */
export const userscriptSourceUrl = (name: string) => `userscript:///${name}.user.js`

/**
 * Parse the ==UserScript== header block.
 */
export function extractUserscriptMetadata(content: string): UserscriptMetadata {
  const header = /\/\/ ==UserScript==([\s\S]*?)\/\/ ==\/UserScript==/.exec(content)?.[1] ?? ''
  const values = (key: string) =>
    [...header.matchAll(new RegExp(String.raw`^//\s*@${key}\s+(.+?)\s*$`, 'gm'))].map((m) => m[1])

  return {
    name: values('name')[0] ?? '',
    version: values('version')[0] ?? '',
    description: values('description')[0] ?? '',
    match: values('match'),
    grant: values('grant'),
    runAt: values('run-at')[0] ?? 'document-idle',
  }
}

/**
 * List all built userscripts in dist/.
 */
export function listUserscripts(distDir: string = DIST_DIR): Userscript[] {
  if (!fs.existsSync(distDir)) {
    return []
  }
  return fs
    .readdirSync(distDir)
    .filter((file) => file.endsWith('.user.js'))
    .sort()
    .map((file) => {
      const scriptPath = path.join(distDir, file)
      return {
        name: file.replace(/\.user\.js$/, ''),
        path: scriptPath,
        metadata: extractUserscriptMetadata(fs.readFileSync(scriptPath, 'utf-8')),
      }
    })
}

/**
 * Convert an @match pattern to a regular expression source string.
 */
export function matchPatternToRegExp(pattern: string): string {
  const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, String.raw`\$&`)
  return '^' + escaped.replace(/^\*:\/\//, 'https?://').replace(/\*/g, '.*') + '$'
}

/**
 * Turn an @match pattern into a concrete URL it matches, e.g. `*://*.ebay.com/*` becomes
 * `https://www.ebay.com/`.
 */
export function urlForMatchPattern(pattern: string): string {
  const m = /^(\*|https?):\/\/([^/]+)(\/.*)?$/.exec(pattern)
  if (!m) {
    throw new Error(`Unsupported @match pattern: ${pattern}`)
  }
  const scheme = m[1] === '*' ? 'https' : m[1]
  const host = m[2].replace(/^\*\./, 'www.').replace(/^\*$/, 'example.com')
  const pathPart = (m[3] ?? '/').replace(/\*/g, '')
  return `${scheme}://${host}${pathPart}`
}

/**
 * Inject a userscript (and the GM shim) into every future navigation of `page`.
 *
 * Errors thrown while the script starts are re-thrown asynchronously so they surface as
 * Playwright `pageerror` events. `window.__userscriptRan` is set once the script has run.
 */
export async function injectUserscript(page: Page, script: Userscript, options: { offline: boolean }): Promise<void> {
  await exposeGMRequest(page, options.offline)

  const code = fs.readFileSync(script.path, 'utf-8')
  const matchers = script.metadata.match.map(matchPatternToRegExp)

  const content = `
(() => {
  if (window.top !== window) return;
  const matchers = ${JSON.stringify(matchers)}.map((source) => new RegExp(source));
  if (!matchers.some((re) => re.test(location.href))) return;

  ${gmShimSource(script.metadata.name, script.metadata.version)}

  const run = () => {
    try {
      (function () {
${code}
      })();
    } catch (error) {
      setTimeout(() => { throw error; });
    } finally {
      window.__userscriptRan = true;
    }
  };

  const runAt = ${JSON.stringify(script.metadata.runAt)};
  if (runAt === 'document-start' || runAt === 'document-body') {
    // Init scripts can run before <html> exists; userscript managers always have it in place
    if (document.documentElement) {
      run();
    } else {
      new MutationObserver((_records, observer) => {
        if (document.documentElement) { observer.disconnect(); run(); }
      }).observe(document, { childList: true });
    }
  } else if (runAt === 'document-end') {
    document.addEventListener('DOMContentLoaded', run, { once: true });
  } else {
    document.addEventListener('DOMContentLoaded', () => setTimeout(run, 0), { once: true });
  }
})();
//# sourceURL=${userscriptSourceUrl(script.name)}
`

  await page.addInitScript({ content })
}

/**
 * Collect uncaught errors and unhandled rejections from the page. Register before navigating.
 *
 * @param onlyFrom If given, keep only errors whose stack mentions this source URL (used on live
 *   sites, whose own scripts may throw).
 */
export function collectPageErrors(page: Page, onlyFrom?: string): string[] {
  const errors: string[] = []
  page.on('pageerror', (error) => {
    const text = error.stack || `${error.name}: ${error.message}`
    if (!onlyFrom || text.includes(onlyFrom)) {
      errors.push(text)
    }
  })
  return errors
}

/**
 * Whether the injected userscript has run in the page.
 */
export async function userscriptRan(page: Page): Promise<boolean> {
  return page.evaluate(() => (window as unknown as { __userscriptRan?: boolean }).__userscriptRan === true)
}
