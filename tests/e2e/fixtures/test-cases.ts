/**
 * Test Cases Fixtures
 *
 * Defines test cases for each userscript, including target URLs,
 * expected DOM selectors, and verification functions.
 */

import type { Page } from '@playwright/test'

export interface TestCase {
  /** Display name of the test */
  name: string
  /** Script name (matches the .user.js file name without extension) */
  scriptName: string
  /** Target URL to test the script on */
  targetUrl: string
  /** Optional: Alternative URLs if the main one is blocked/requires auth */
  alternativeUrls?: string[]
  /** Selectors that should be present after the script runs */
  expectedSelectors?: string[]
  /** Selectors that should NOT be present (hidden by script) */
  hiddenSelectors?: string[]
  /** Custom verification function */
  verify?: (page: Page) => Promise<{ passed: boolean; message: string }>
  /** Whether this test requires authentication (will be skipped in CI) */
  requiresAuth?: boolean
  /** Whether this site blocks automated access (may need special handling) */
  blocksAutomation?: boolean
  /** Timeout for this test in milliseconds */
  timeout?: number
}

/**
 * Test cases for all userscripts
 * Each test case defines what to verify for a specific script
 */
export const testCases: TestCase[] = [
  // ============================================================
  // AMAZON SCRIPTS
  // ============================================================

  {
    name: 'Amazon - Add to Goodreads Widget',
    scriptName: 'amazon-add-to-goodreads',
    targetUrl: 'https://www.amazon.com/dp/0345339681',
    expectedSelectors: ['a[href*="goodreads"]', '[id*="goodreads"]'],
    blocksAutomation: true,
  },

  {
    name: 'Amazon - Goodreads Metadata',
    scriptName: 'amazon-goodreads-meta',
    targetUrl: 'https://www.amazon.com/dp/0345339681',
    expectedSelectors: ['[data-testid="goodreads-rating"]', '[id*="goodreads"]', '.goodreads'],
    blocksAutomation: true,
  },

  {
    name: 'Amazon - Hide Sponsored',
    scriptName: 'amazon-hide-sponsored',
    targetUrl: 'https://www.amazon.com/s?k=laptop',
    hiddenSelectors: ['.s-sponsored-item', '[data-component-type="s-sponsored-result"]'],
    blocksAutomation: true,
  },

  {
    name: 'Amazon - CamelCamelCamel + Keepa Price Charts',
    scriptName: 'amazon-camelcamelcamel-keepa-price-charts',
    targetUrl: 'https://www.amazon.com/dp/B09V3KXJPB',
    expectedSelectors: ['#camelcamelcamel', '#keepa-price-history', '.price-chart'],
    blocksAutomation: true,
  },

  // ============================================================
  // EBAY SCRIPTS
  // ============================================================

  {
    name: 'eBay - Seller Hider',
    scriptName: 'ebay-seller-hider',
    targetUrl: 'https://www.ebay.com/sch/i.html?_nkw=laptop',
    expectedSelectors: ['.x-refine__group', '[data-testid="seller-filter"]'],
    blocksAutomation: false,
  },

  // ============================================================
  // WORD GAMES
  // ============================================================

  {
    name: 'Wordle - Mild Cheat',
    scriptName: 'wordle-mild-cheat',
    targetUrl: 'https://www.nytimes.com/games/wordle/index.html',
    expectedSelectors: ['[data-testid="wordle-cheat"]', '#wordle-cheat', '.wordle-helper'],
    blocksAutomation: false,
  },

  {
    name: 'Quordle - Mild Cheat',
    scriptName: 'quordle-mild-cheat',
    targetUrl: 'https://www.merriam-webster.com/games/quordle',
    expectedSelectors: ['[data-testid="quordle-cheat"]', '#quordle-cheat', '.quordle-helper'],
    blocksAutomation: false,
  },

  {
    name: 'Octordle - Mild Cheat',
    scriptName: 'octordle-mild-cheat',
    targetUrl: 'https://www.britannica.com/games/octordle',
    expectedSelectors: ['[data-testid="octordle-cheat"]', '#octordle-cheat', '.octordle-helper'],
    blocksAutomation: false,
  },

  // ============================================================
  // FACEBOOK SCRIPTS
  // ============================================================

  {
    name: 'Facebook Hide Marketplace Deals',
    scriptName: 'facebook-hide-marketplace-deals',
    targetUrl: 'https://www.facebook.com/marketplace/search?q=cars',
    expectedSelectors: ['[data-testid="marketplace-deal-filter"]'],
    requiresAuth: true,
    blocksAutomation: true,
  },

  // ============================================================
  // LICHESS
  // ============================================================

  {
    name: 'Lichess Opening Explorer',
    scriptName: 'lichess-opening-explorer',
    targetUrl: 'https://lichess.org/analysis',
    expectedSelectors: ['.explorer', '[data-testid="opening-explorer"]', '.opening-explorer'],
    blocksAutomation: false,
  },

  // ============================================================
  // MICROCENTER
  // ============================================================

  {
    name: 'Microcenter Sort by Stock',
    scriptName: 'microcenter-sort-by-stock',
    targetUrl: 'https://www.microcenter.com/search/search_results.aspx?N=4294967288&searchTerm=gpu',
    expectedSelectors: ['select option[value*="stock"]', 'select option:has-text("Stock")'],
    blocksAutomation: false,
  },

  // ============================================================
  // GUTENBERG
  // ============================================================

  {
    name: 'Gutenberg Send to Kindle',
    scriptName: 'gutenberg-send-to-kindle',
    targetUrl: 'https://www.gutenberg.org/ebooks/135',
    expectedSelectors: ['#send-to-kindle', 'button:has-text("Send to Kindle")'],
    blocksAutomation: false,
  },

  // ============================================================
  // THIS IS WHY I'M BROKE
  // ============================================================

  {
    name: 'ThisIsWhyImBroke Menu Fix',
    scriptName: 'thisiswhyimbroke-menu-fix',
    targetUrl: 'https://www.thisiswhyimbroke.com/',
    blocksAutomation: false,
  },

  // ============================================================
  // EQUIP-BID
  // ============================================================

  {
    name: 'Equip-Bid Keyboard Navigation',
    scriptName: 'equip-bid-keyboard-navigation',
    targetUrl: 'https://www.equip-bid.com/',
    blocksAutomation: false,
  },

  {
    name: 'Equip-Bid Auto Login',
    scriptName: 'equip-bid-auto-login',
    targetUrl: 'https://www.equip-bid.com/',
    requiresAuth: true,
    blocksAutomation: false,
  },

  // ============================================================
  // GMAIL
  // ============================================================

  {
    name: 'Gmail Enhancements',
    scriptName: 'gmail-enhancements',
    targetUrl: 'https://mail.google.com/mail/u/0/#inbox',
    expectedSelectors: ['html.gme-hideInboxFooter', '.gme-sender-icons'],
    requiresAuth: true,
    blocksAutomation: true,
  },

  // ============================================================
  // PASTEBIN TOOLS
  // ============================================================

  {
    name: 'Base64 Auto Decoder',
    scriptName: 'base64-auto-decoder',
    targetUrl: 'https://pastebin.com/raw/example',
    blocksAutomation: false,
  },

  // ============================================================
  // ANCESTRY
  // ============================================================

  {
    name: 'Ancestry Remove Paid Hints',
    scriptName: 'ancestry-remove-paid-hints',
    targetUrl: 'https://www.ancestry.com/hints/tree/',
    requiresAuth: true,
    blocksAutomation: true,
  },

  {
    name: 'Ancestry Premium Content Blocker',
    scriptName: 'ancestry-premium-content-blocker',
    targetUrl: 'https://www.ancestry.com/',
    requiresAuth: true,
    blocksAutomation: true,
  },

  // ============================================================
  // BREEZE
  // ============================================================

  {
    name: 'Breeze Sidebar Auto-size',
    scriptName: 'breeze-sidebar-autosize',
    targetUrl: 'https://app.breezechms.com/',
    requiresAuth: true,
    blocksAutomation: true,
  },
]

/**
 * Get all unique script names from test cases
 */
export function getScriptNames(): string[] {
  return [...new Set(testCases.map((tc) => tc.scriptName))]
}

/**
 * Get test cases filtered by criteria
 */
export function getTestCases(filter?: {
  scriptName?: string
  requiresAuth?: boolean
  blocksAutomation?: boolean
}): TestCase[] {
  let filtered = [...testCases]

  if (filter?.scriptName) {
    filtered = filtered.filter((tc) => tc.scriptName === filter.scriptName)
  }

  if (filter?.requiresAuth !== undefined) {
    filtered = filtered.filter((tc) => tc.requiresAuth === filter.requiresAuth)
  }

  if (filter?.blocksAutomation !== undefined) {
    filtered = filtered.filter((tc) => tc.blocksAutomation === filter.blocksAutomation)
  }

  return filtered
}

/**
 * Get test cases that can run in CI (no auth required, no automation blocking)
 */
export function getCIRunnableTests(): TestCase[] {
  return testCases.filter((tc) => !tc.requiresAuth && !tc.blocksAutomation)
}
