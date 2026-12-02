// Click interception and warning dialog for the targeted link check
// (analysis lives in link-check.ts).
//
// Only links inside a message body (.a3s) are checked, and only when the analysis
// finds something. Clean links are never touched, so there is nothing to click
// through on ordinary mail. The dialog is built with DOM calls (no innerHTML), as
// Gmail enforces Trusted Types.

import { analyzeLink, type LinkAnalysis, type LinkWarning } from './link-check'

const TRUSTED_DOMAINS_KEY = 'linkCheckTrustedDomains'
const MESSAGE_BODY_SELECTOR = '.a3s'
const DIALOG_ID = 'gme-link-warning'

export const getTrustedDomains = (): string[] => GM_getValue<string[]>(TRUSTED_DOMAINS_KEY, [])

const trustDomain = (domain: string): void => {
  const trusted = getTrustedDomains()
  if (!trusted.includes(domain)) {
    GM_setValue(TRUSTED_DOMAINS_KEY, [...trusted, domain])
  }
}

export const clearTrustedDomains = (): void => {
  GM_setValue(TRUSTED_DOMAINS_KEY, [])
}

const describeWarning = (warning: LinkWarning, analysis: LinkAnalysis): string => {
  switch (warning.kind) {
    case 'textMismatch':
      return `The link text shows ${warning.shownDomain}, but the link goes to ${analysis.domain}.`
    case 'punycode':
      return 'The address uses international characters, which can imitate ordinary letters (e.g. a Cyrillic "а" in place of "a").'
    case 'ipAddress':
      return 'The link goes to a bare IP address instead of a named website.'
    case 'userinfo':
      return `The address starts with "${warning.shownPart}@", which hides the real site: ${analysis.url.hostname}.`
  }
}

export const LINK_WARNING_CSS = `
#${DIALOG_ID} {
  position: fixed;
  inset: 0;
  z-index: 2147483647;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(0, 0, 0, 0.45);
  font: 14px/1.45 "Google Sans", Roboto, Arial, sans-serif;
}
#${DIALOG_ID} .gme-lw-box {
  width: min(520px, calc(100vw - 32px));
  max-height: calc(100vh - 32px);
  overflow: auto;
  padding: 24px;
  border-radius: 16px;
  background: #fff;
  color: #1f1f1f;
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.3);
}
#${DIALOG_ID} h2 {
  margin: 0 0 12px;
  font-size: 20px;
  font-weight: 500;
  color: #b3261e;
}
#${DIALOG_ID} ul {
  margin: 0 0 16px;
  padding-left: 20px;
}
#${DIALOG_ID} li + li {
  margin-top: 6px;
}
#${DIALOG_ID} .gme-lw-label {
  margin: 0 0 4px;
  font-size: 12px;
  color: #5f6368;
}
#${DIALOG_ID} .gme-lw-url {
  margin: 0 0 16px;
  padding: 8px 10px;
  border-radius: 8px;
  background: #f1f3f4;
  font-family: "Roboto Mono", monospace;
  font-size: 13px;
  word-break: break-all;
}
#${DIALOG_ID} .gme-lw-url strong {
  color: #b3261e;
}
#${DIALOG_ID} label {
  display: flex;
  gap: 8px;
  align-items: center;
  margin-bottom: 20px;
  cursor: pointer;
}
#${DIALOG_ID} .gme-lw-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
#${DIALOG_ID} button {
  padding: 8px 18px;
  border: 1px solid #747775;
  border-radius: 999px;
  background: transparent;
  color: #0b57d0;
  font: inherit;
  font-weight: 500;
  cursor: pointer;
}
#${DIALOG_ID} button.gme-lw-primary {
  border-color: #0b57d0;
  background: #0b57d0;
  color: #fff;
}
`

const el = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> = {},
  children: (Node | string)[] = [],
): HTMLElementTagNameMap[K] => {
  const element = Object.assign(document.createElement(tag), props)
  element.append(...children)
  return element
}

/** The full URL with its host in bold, so the real destination stands out. */
const renderUrl = (url: URL): HTMLElement => {
  const href = url.href
  const hostStart = href.indexOf(url.host, url.protocol.length)
  if (hostStart < 0) {
    return el('div', { className: 'gme-lw-url' }, [href])
  }
  const hostEnd = hostStart + url.host.length
  return el('div', { className: 'gme-lw-url' }, [
    href.slice(0, hostStart),
    el('strong', {}, [url.host]),
    href.slice(hostEnd),
  ])
}

const showWarning = (analysis: LinkAnalysis, open: () => void, onTrust: () => void): void => {
  document.getElementById(DIALOG_ID)?.remove()

  const trustBox = el('input', { type: 'checkbox' })
  const cancel = el('button', { type: 'button', className: 'gme-lw-primary', textContent: 'Go back' })
  const proceed = el('button', { type: 'button', textContent: 'Open anyway' })

  const overlay = el('div', { id: DIALOG_ID }, [
    el('div', { className: 'gme-lw-box' }, [
      el('h2', { textContent: 'This link looks suspicious' }),
      el(
        'ul',
        {},
        analysis.warnings.map((warning) => el('li', { textContent: describeWarning(warning, analysis) })),
      ),
      el('p', { className: 'gme-lw-label', textContent: 'It actually goes to' }),
      renderUrl(analysis.url),
      el('label', {}, [trustBox, `Don't warn again for ${analysis.domain}`]),
      el('div', { className: 'gme-lw-actions' }, [proceed, cancel]),
    ]),
  ])
  overlay.setAttribute('role', 'alertdialog')
  overlay.setAttribute('aria-modal', 'true')

  const close = (): void => {
    overlay.remove()
    document.removeEventListener('keydown', onKeydown, true)
  }
  // Keep Gmail's keyboard shortcuts from acting behind the dialog.
  const onKeydown = (event: KeyboardEvent): void => {
    event.stopImmediatePropagation()
    if (event.key === 'Escape') {
      event.preventDefault()
      close()
    }
  }

  cancel.addEventListener('click', close)
  proceed.addEventListener('click', () => {
    if (trustBox.checked) {
      trustDomain(analysis.domain)
      onTrust()
    }
    close()
    open()
  })
  overlay.addEventListener('click', (event) => {
    if (event.target === overlay) {
      close()
    }
  })
  document.addEventListener('keydown', onKeydown, true)

  document.body.append(overlay)
  cancel.focus()
}

const onLinkActivate = (isEnabled: () => boolean, onTrust: () => void) => (event: MouseEvent) => {
  if (!event.isTrusted || !isEnabled() || (event.type === 'auxclick' && event.button !== 1)) {
    return
  }
  const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[href]') : null
  if (!link?.closest(MESSAGE_BODY_SELECTOR)) {
    return
  }

  const analysis = analyzeLink(link.href, link.textContent ?? '')
  if (!analysis || analysis.warnings.length === 0 || getTrustedDomains().includes(analysis.domain)) {
    return
  }

  event.preventDefault()
  event.stopImmediatePropagation()
  // The "Open anyway" click is a fresh user gesture, so the new tab isn't blocked.
  showWarning(analysis, () => window.open(analysis.url.href, '_blank', 'noopener,noreferrer'), onTrust)
}

/**
 * Check link clicks (including middle-clicks) in message bodies while `isEnabled()`
 * is true. `onTrust` runs after a domain is added to the trusted list.
 */
export const installLinkCheck = (isEnabled: () => boolean, onTrust: () => void): void => {
  const handler = onLinkActivate(isEnabled, onTrust)
  window.addEventListener('click', handler, true)
  window.addEventListener('auxclick', handler, true)
}
