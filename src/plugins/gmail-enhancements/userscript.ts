// Gmail Enhancements
//
// Browser ports of the Gmail tweaks that the Meru desktop app (github.com/zoidsh/meru)
// injects into Gmail. Every feature is a toggle in the userscript manager's menu and
// is stored with GM_setValue.
//
// CSS features work by adding a `gme-<feature>` class to <html>, so turning them on
// or off takes effect immediately. DOM features run on every Gmail DOM change
// (batched into one pass per animation frame) and are written to be idempotent,
// because Gmail re-renders and recycles elements. The pop-out features are a
// capture-phase event listener that checks its toggle on every press.
//
// Gmail's obfuscated class names (.hq.gt, .amn, .T-I-KE, ...) are the same ones Meru
// relies on. If Gmail changes them, a feature silently does nothing rather than
// breaking the page.

import { loadClippedMessages } from './clipped-messages'
import { CLOSE_AFTER_SEND_CSS, cancelCloseAfterSend, closeComposeAfterSend } from './close-after-send'
import { clearTrustedDomains, getTrustedDomains, installLinkCheck, LINK_WARNING_CSS } from './link-warning'

type FeatureKey =
  | 'hideGmailLogo'
  | 'hideInboxFooter'
  | 'hidePromoBanner'
  | 'hideUpgradeButton'
  | 'hideOutOfOfficeBanner'
  | 'reverseConversation'
  | 'showTrimmedContent'
  | 'moveAttachmentsToTop'
  | 'showSenderIcons'
  | 'composeInNewWindow'
  | 'replyForwardInPopOut'
  | 'checkLinks'
  | 'loadClippedMessages'
  | 'closeComposeAfterSend'

interface Feature {
  key: FeatureKey
  label: string
  defaultEnabled: boolean
  /**
   * css: toggles a class on <html>. dom: runs on every mutation pass.
   * event: checked live by a capture-phase event listener.
   */
  kind: 'css' | 'dom' | 'event'
  /** DOM features that cannot be undone in place need a reload when turned off. */
  reloadOnDisable?: boolean
}

const FEATURES: Feature[] = [
  { key: 'hideGmailLogo', label: 'Hide Gmail logo', defaultEnabled: false, kind: 'css' },
  { key: 'hideInboxFooter', label: 'Hide inbox footer', defaultEnabled: true, kind: 'css' },
  { key: 'hidePromoBanner', label: 'Hide promotional banner', defaultEnabled: true, kind: 'css' },
  { key: 'hideUpgradeButton', label: 'Hide Upgrade button', defaultEnabled: true, kind: 'css' },
  { key: 'hideOutOfOfficeBanner', label: 'Hide out-of-office banner', defaultEnabled: false, kind: 'css' },
  { key: 'reverseConversation', label: 'Reverse conversation (newest first)', defaultEnabled: false, kind: 'css' },
  { key: 'showTrimmedContent', label: 'Always show trimmed content', defaultEnabled: false, kind: 'css' },
  {
    key: 'moveAttachmentsToTop',
    label: 'Move attachments to top',
    defaultEnabled: false,
    kind: 'dom',
    reloadOnDisable: true,
  },
  { key: 'showSenderIcons', label: 'Show sender icons', defaultEnabled: true, kind: 'dom' },
  {
    key: 'loadClippedMessages',
    label: 'Load clipped messages in full',
    defaultEnabled: true,
    kind: 'dom',
    reloadOnDisable: true,
  },
  {
    key: 'composeInNewWindow',
    label: 'Always compose in new window',
    defaultEnabled: false,
    kind: 'event',
  },
  {
    key: 'closeComposeAfterSend',
    label: 'Close compose window after sending',
    defaultEnabled: true,
    kind: 'dom',
  },
  {
    key: 'replyForwardInPopOut',
    label: 'Always reply/forward in pop-out',
    defaultEnabled: false,
    kind: 'event',
  },
  { key: 'checkLinks', label: 'Warn about suspicious links', defaultEnabled: true, kind: 'event' },
]

const CLASS_PREFIX = 'gme-'

const enabled = new Map<FeatureKey, boolean>(
  FEATURES.map((feature) => [feature.key, GM_getValue<boolean>(feature.key, feature.defaultEnabled)]),
)

const isEnabled = (key: FeatureKey): boolean => enabled.get(key) === true

// ---------------------------------------------------------------------------
// CSS features
// ---------------------------------------------------------------------------

const CSS = String.raw`
html.gme-hideGmailLogo header div:has(> div > a[href="#inbox"] > img) {
  display: none !important;
}

html.gme-hideInboxFooter [role="contentinfo"]:has(a[href="https://www.google.com/gmail/about/policy/"]) {
  display: none !important;
}

html.gme-hidePromoBanner [data-elevated-container-view-type="timely_bump"]:has([data-rp-onramp-container]) {
  display: none !important;
}

html.gme-hideUpgradeButton div[data-pep-id="global-pep-gmail"],
html.gme-hideUpgradeButton span:has(> div > div > div > div > div[data-action-behavior*="one.google.com/dynamic-plans"]) {
  display: none !important;
}

html.gme-hideOutOfOfficeBanner #\:7 {
  display: none !important;
}

/* Reverse conversation: flip the message list, then move the separators so the
   borders still sit between messages. */
html.gme-reverseConversation div[role="list"]:has(div[role="listitem"]) {
  display: flex;
  flex-direction: column-reverse;
}
html.gme-reverseConversation div[role="list"] div[role="listitem"]:nth-last-of-type(2) .Bk .G2 {
  border-top: 1px solid rgba(100, 121, 143, 0.12) !important;
}
html.gme-reverseConversation div[role="list"] div[role="listitem"]:last-of-type .Bk .G2 {
  border-top: none !important;
}
html.gme-reverseConversation div[role="list"] div[role="listitem"]:nth-of-type(2):not(:last-of-type) .Bk .G2 {
  border-bottom: 1px solid rgba(100, 121, 143, 0.12) !important;
}

/* Trimmed content: Gmail hides the quoted text with .adO .adL / .h5;
   .ajU / .ajV are its "•••" toggle. */
html.gme-showTrimmedContent .adO .adL,
html.gme-showTrimmedContent .adO .h5 {
  display: block !important;
}
html.gme-showTrimmedContent .adO .ajU,
html.gme-showTrimmedContent .adO .ajV {
  display: none !important;
}

.gme-sender-icons {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  min-width: 24px;
  margin-right: 8px;
}
.gme-sender-icons img {
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background-color: #fff;
}
.gme-sender-icons img + img {
  margin-left: -8px;
}
`

const applyCssClasses = (): void => {
  for (const feature of FEATURES) {
    if (feature.kind === 'css') {
      document.documentElement.classList.toggle(CLASS_PREFIX + feature.key, isEnabled(feature.key))
    }
  }
}

// ---------------------------------------------------------------------------
// DOM features
// ---------------------------------------------------------------------------

// --- Pop-out compose / reply -------------------------------------------------
//
// Gmail opens Compose in a pop-out window on Shift+click. Its buttons act on the
// press sequence (pointerdown/mousedown/mouseup), not only on `click`, so every
// trusted event of that sequence on a matching control is stopped before Gmail
// sees it (window capture listeners registered at document-start run first) and
// re-dispatched as an identical event with Shift held.
//
// Replies take two steps: Shift+click on Reply/Forward only opens Gmail's
// floating compose box, and Shift+click on that box's "Full screen (Shift for
// pop-out)" button then opens the window. Gmail ignores that second click until
// the box has finished initialising (~250ms; 70ms was too early), so it is
// retried until the box goes away. Chrome only allows the window while the real
// click's user activation lasts (about 5s), so retries stop well before that;
// a late attempt would make Gmail show a "popups blocked" alert.

interface PopOutTarget {
  key: FeatureKey
  selector: string
  /** Shift+click the floating compose box's pop-out button once it appears. */
  popOutFloatingBox?: boolean
}

const POP_OUT_TARGETS: PopOutTarget[] = [
  // The main "Compose" button in the left nav.
  { key: 'composeInNewWindow', selector: '.T-I.T-I-KE.L3' },
  // The "Reply" / "Reply all" / "Forward" links at the bottom of an open conversation.
  { key: 'replyForwardInPopOut', selector: ".amn > span[role='link']", popOutFloatingBox: true },
  // The reply arrow in a message's header (left of "More message options").
  { key: 'replyForwardInPopOut', selector: 'td.acX button.DILLkc', popOutFloatingBox: true },
]

/** "Full screen (Shift for pop-out)" in a floating compose box's title bar. */
const FLOATING_BOX_POP_OUT_SELECTOR = '.Hm .Hq'
const FLOATING_BOX_RETRY_MS = 250
const FLOATING_BOX_GIVE_UP_MS = 3000

const POINTER_SEQUENCE = ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click'] as const

const findPopOutTarget = (target: EventTarget | null): PopOutTarget | null => {
  if (!(target instanceof Element)) {
    return null
  }
  return POP_OUT_TARGETS.find(({ key, selector }) => isEnabled(key) && target.closest(selector)) ?? null
}

const cloneWithShift = (event: MouseEvent): MouseEvent => {
  const init: PointerEventInit = {
    bubbles: event.bubbles,
    cancelable: event.cancelable,
    composed: event.composed,
    view: event.view,
    detail: event.detail,
    screenX: event.screenX,
    screenY: event.screenY,
    clientX: event.clientX,
    clientY: event.clientY,
    ctrlKey: event.ctrlKey,
    altKey: event.altKey,
    metaKey: event.metaKey,
    shiftKey: true,
    button: event.button,
    buttons: event.buttons,
    relatedTarget: event.relatedTarget,
  }
  if (event instanceof PointerEvent) {
    return new PointerEvent(event.type, {
      ...init,
      pointerId: event.pointerId,
      pointerType: event.pointerType,
      isPrimary: event.isPrimary,
      width: event.width,
      height: event.height,
      pressure: event.pressure,
    })
  }
  return new MouseEvent(event.type, init)
}

const shiftClick = (element: Element): void => {
  const { left, top, width, height } = element.getBoundingClientRect()
  const init: PointerEventInit = {
    bubbles: true,
    cancelable: true,
    composed: true,
    view: window,
    shiftKey: true,
    button: 0,
    clientX: left + width / 2,
    clientY: top + height / 2,
  }
  const pointer = { pointerType: 'mouse', isPrimary: true }
  element.dispatchEvent(new PointerEvent('pointerdown', { ...init, ...pointer, buttons: 1 }))
  element.dispatchEvent(new MouseEvent('mousedown', { ...init, buttons: 1 }))
  element.dispatchEvent(new PointerEvent('pointerup', { ...init, ...pointer }))
  element.dispatchEvent(new MouseEvent('mouseup', init))
  element.dispatchEvent(new MouseEvent('click', init))
}

/** Pop out the floating compose box that is not in `existing`, once Gmail lets us. */
const popOutNewFloatingBox = (existing: Set<Element>): void => {
  const startedAt = performance.now()
  let popOutButton: Element | undefined
  const timer = setInterval(() => {
    if (popOutButton && !popOutButton.isConnected) {
      // The box left the page: it is now in its own window.
      clearInterval(timer)
      return
    }
    if (performance.now() - startedAt > FLOATING_BOX_GIVE_UP_MS) {
      clearInterval(timer)
      return
    }
    popOutButton ??= [...document.querySelectorAll(FLOATING_BOX_POP_OUT_SELECTOR)].find((b) => !existing.has(b))
    if (popOutButton) {
      shiftClick(popOutButton)
    }
  }, FLOATING_BOX_RETRY_MS)
}

const onPointerSequence = (event: Event): void => {
  const mouseEvent = event as MouseEvent
  // Synthetic events (including our own re-dispatch) and real Shift+clicks pass through.
  if (!event.isTrusted || mouseEvent.shiftKey || mouseEvent.button !== 0) {
    return
  }
  const target = findPopOutTarget(event.target)
  if (!target) {
    return
  }
  event.stopImmediatePropagation()
  const existingBoxes =
    target.popOutFloatingBox && event.type === 'click'
      ? new Set(document.querySelectorAll(FLOATING_BOX_POP_OUT_SELECTOR))
      : null
  event.target?.dispatchEvent(cloneWithShift(mouseEvent))
  if (existingBoxes) {
    popOutNewFloatingBox(existingBoxes)
  }
}

for (const type of POINTER_SEQUENCE) {
  window.addEventListener(type, onPointerSequence, true)
}

// --- Move attachments to top ---------------------------------------------------

const moveAttachmentsToTop = (): void => {
  const attachmentsSelector = '.hq.gt'
  for (const message of document.querySelectorAll<HTMLElement>(`div:has(> ${attachmentsSelector})`)) {
    const attachments = message.querySelector<HTMLElement>(`:scope > ${attachmentsSelector}`)
    if (!attachments || message.firstElementChild === attachments) {
      continue
    }
    // Gmail's own horizontal rule class, so the divider matches its styling.
    const divider = document.createElement('div')
    divider.className = 'hp'
    divider.style.marginTop = '16px'
    attachments.append(divider)
    message.prepend(attachments)
  }
}

// --- Sender icons --------------------------------------------------------------
//
// Gmail recycles message-list rows: the <tr> survives while its cells are
// re-rendered (returning from a message, new mail arriving, paging), so a row
// can't be marked as done. Every pass instead compares the icons in each sender
// cell with the cell's current senders and rebuilds them when they differ.

const SENDER_ICONS_CLASS = 'gme-sender-icons'

const faviconUrl = (domain: string, size: number): string =>
  `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=${size}`

const addSenderIcons = (): void => {
  for (const senderCell of document.querySelectorAll<HTMLTableCellElement>("tr[id] > td:has(span[email*='@'])")) {
    const domains = new Set<string>()
    for (const sender of senderCell.querySelectorAll("span[email*='@']")) {
      const domain = sender.getAttribute('email')?.split('@')[1]?.toLowerCase()
      if (domain) {
        domains.add(domain)
      }
    }
    const domainsKey = [...domains].join(' ')

    const existing = senderCell.querySelector<HTMLElement>(`:scope > .${SENDER_ICONS_CLASS}`)
    if (existing?.dataset.domains === domainsKey) {
      continue
    }
    existing?.remove()
    if (domains.size === 0) {
      continue
    }

    const container = document.createElement('div')
    container.className = SENDER_ICONS_CLASS
    container.dataset.domains = domainsKey
    for (const domain of domains) {
      const img = document.createElement('img')
      img.src = faviconUrl(domain, 32)
      img.alt = ''
      img.title = domain
      container.append(img)
    }
    senderCell.append(container)
  }
}

const removeSenderIcons = (): void => {
  for (const container of document.querySelectorAll(`.${SENDER_ICONS_CLASS}`)) {
    container.remove()
  }
}

const DOM_FEATURES: Partial<Record<FeatureKey, () => void>> = {
  moveAttachmentsToTop,
  showSenderIcons: addSenderIcons,
  loadClippedMessages,
  closeComposeAfterSend,
}

const runDomFeatures = (): void => {
  for (const [key, run] of Object.entries(DOM_FEATURES) as [FeatureKey, () => void][]) {
    if (!isEnabled(key)) {
      continue
    }
    try {
      run()
    } catch (error) {
      console.error(`[Gmail Enhancements] ${key} failed:`, error)
    }
  }
}

let scheduled = false
const scheduleDomFeatures = (): void => {
  if (scheduled) {
    return
  }
  scheduled = true
  requestAnimationFrame(() => {
    scheduled = false
    runDomFeatures()
  })
}

// ---------------------------------------------------------------------------
// Menu
// ---------------------------------------------------------------------------

let menuIds: (string | number)[] = []

// Re-registers every item so the ✅/⬜ state stays current. Unregistering first
// keeps managers that don't support updating an item by `id` (e.g. Violentmonkey)
// from showing duplicates.
const registerMenu = (): void => {
  for (const id of menuIds) {
    GM_unregisterMenuCommand(id)
  }
  menuIds = FEATURES.map((feature) =>
    GM_registerMenuCommand(`${isEnabled(feature.key) ? '✅' : '⬜'} ${feature.label}`, () => toggleFeature(feature), {
      id: feature.key,
      autoClose: false,
    }),
  )
  menuIds.push(
    GM_registerMenuCommand(
      `🗑️ Forget link-check trusted domains (${getTrustedDomains().length})`,
      () => {
        clearTrustedDomains()
        registerMenu()
      },
      { id: 'clearTrustedDomains', autoClose: false },
    ),
  )
}

const toggleFeature = (feature: Feature): void => {
  const next = !isEnabled(feature.key)
  enabled.set(feature.key, next)
  GM_setValue(feature.key, next)

  if (feature.kind === 'css') {
    applyCssClasses()
  } else if (feature.kind === 'dom' && next) {
    runDomFeatures()
  } else if (feature.key === 'showSenderIcons') {
    removeSenderIcons()
  } else if (feature.key === 'closeComposeAfterSend') {
    cancelCloseAfterSend()
  } else if (feature.reloadOnDisable) {
    // Moved attachments and loaded clipped messages can't be put back in place.
    location.reload()
    return
  }

  registerMenu()
}

// ---------------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------------

GM_addStyle(CSS + LINK_WARNING_CSS + CLOSE_AFTER_SEND_CSS)
applyCssClasses()
registerMenu()
installLinkCheck(() => isEnabled('checkLinks'), registerMenu)

const start = (): void => {
  new MutationObserver(scheduleDomFeatures).observe(document.body, { childList: true, subtree: true })
  runDomFeatures()
}

if (document.body) {
  start()
} else {
  document.addEventListener('DOMContentLoaded', start, { once: true })
}
