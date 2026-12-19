// Load clipped messages in full.
//
// Gmail clips a message body over about 102 KB on the server: the rest never
// reaches the page, and a "[Message clipped] View entire message" link opens the
// message's print view (?view=lg&permmsgid=...) in a new tab. That view carries the
// whole body, already sanitized by Gmail with images proxied like the inline view,
// so this fetches it and puts the full body in place of the clipped one.
//
// Gmail enforces Trusted Types, which makes DOMParser and innerHTML throw without a
// policy. XMLHttpRequest with responseType "document" parses HTML without either,
// and importNode/replaceChildren only move nodes, so no policy is needed.
//
// Images follow the inline message: Gmail holds back external images until you
// allow them, and the print view does the same unless it is loaded through its
// "Display images below" link (an extra `ser` parameter). If the clipped part is
// already showing images, that link is followed so the rest shows them too.

const CLIPPED_LINK_SELECTOR = '.a3s .iX > a[href*="view=lg"]'
const LOADING_TEXT = 'Loading the full message…'

// Gmail's server sanitizes the print view as it does the inline one; this keeps
// anything that could run code or restyle Gmail out of the page should that change.
const REMOVED_ELEMENTS =
  'script, style, iframe, frame, object, embed, applet, form, base, meta, link, noscript, template'
const URL_ATTRIBUTES = new Set(['href', 'src', 'action', 'formaction', 'xlink:href', 'background', 'poster'])
const ALLOWED_PROTOCOLS = new Set(['http:', 'https:', 'mailto:'])

const CACHE_SIZE = 5
const cache = new Map<string, Promise<Element>>()
const handledLinks = new WeakSet<HTMLAnchorElement>()

const fullMessageUrl = (href: string): URL | null => {
  const url = new URL(href, location.href)
  if (url.origin !== location.origin || url.searchParams.get('view') !== 'lg' || !url.searchParams.get('permmsgid')) {
    return null
  }
  return url
}

const loadDocument = (url: string): Promise<Document> =>
  new Promise((resolve, reject) => {
    const request = new XMLHttpRequest()
    request.open('GET', url)
    request.responseType = 'document'
    request.onload = () => {
      // Signed out, Gmail redirects to a sign-in page that answers 200.
      const sameOrigin = request.responseURL && new URL(request.responseURL).origin === location.origin
      if (request.status === 200 && sameOrigin && request.response instanceof Document) {
        resolve(request.response)
      } else {
        reject(new Error(`Loading the full message failed (status ${request.status})`))
      }
    }
    request.onerror = () => reject(new Error('Loading the full message failed (network error)'))
    request.send()
  })

const isAllowedUrl = (name: string, value: string): boolean => {
  let protocol: string
  try {
    protocol = new URL(value, location.href).protocol
  } catch {
    return false
  }
  return (
    ALLOWED_PROTOCOLS.has(protocol) || (name === 'src' && protocol === 'data:' && /^data:image\//i.test(value.trim()))
  )
}

const sanitize = (root: Element): void => {
  for (const element of root.querySelectorAll(REMOVED_ELEMENTS)) {
    element.remove()
  }
  for (const element of [root, ...root.querySelectorAll('*')]) {
    for (const name of element.getAttributeNames()) {
      const lower = name.toLowerCase()
      if (
        lower.startsWith('on') ||
        (URL_ATTRIBUTES.has(lower) && !isAllowedUrl(lower, element.getAttribute(name) ?? ''))
      ) {
        element.removeAttribute(name)
      }
    }
  }
  // A link without a target would replace Gmail itself.
  for (const link of root.querySelectorAll('a[href]')) {
    link.setAttribute('target', '_blank')
    link.setAttribute('rel', 'noopener noreferrer')
  }
}

/** The body is the last font[size=-1] of the last table.message in the print view. */
const extractBody = (doc: Document): Element => {
  const tables = doc.querySelectorAll('table.message')
  const fonts = tables[tables.length - 1]?.querySelectorAll('font[size="-1"]')
  const body = fonts?.[fonts.length - 1]
  if (!body) {
    throw new Error('The full message has no message body')
  }
  return body
}

const loadFullBody = (url: URL, withImages: boolean): Promise<Element> => {
  const key = `${url.searchParams.get('permmsgid')}|${withImages}`
  const cached = cache.get(key)
  if (cached) {
    return cached
  }

  const request = (async () => {
    let doc = await loadDocument(url.href)
    if (withImages) {
      // The "Display images below" link: the same URL plus `ser`.
      const showImages = doc.querySelector<HTMLAnchorElement>('a[href*="ser="]')
      const showImagesUrl = showImages && new URL(showImages.getAttribute('href') ?? '', url)
      if (showImagesUrl?.origin === location.origin) {
        doc = await loadDocument(showImagesUrl.href)
      }
    }
    const body = extractBody(doc)
    sanitize(body)
    return body
  })()

  request.catch(() => {
    if (cache.get(key) === request) {
      cache.delete(key)
    }
  })
  cache.set(key, request)
  if (cache.size > CACHE_SIZE) {
    const [oldest] = cache.keys()
    cache.delete(oldest)
  }
  return request
}

/** True when the inline (clipped) body is showing external images rather than holding them back. */
const inlineImagesShown = (messageBody: Element): boolean =>
  [...messageBody.querySelectorAll('img')].some((img) => {
    const src = img.getAttribute('src')
    if (!src || src.startsWith('data:')) {
      return false
    }
    try {
      const hostname = new URL(src, location.href).hostname.toLowerCase()
      return hostname !== 'ssl.gstatic.com' && !hostname.endsWith('.ssl.gstatic.com')
    } catch {
      return true
    }
  })

const loadClippedMessage = async (link: HTMLAnchorElement, url: URL): Promise<void> => {
  const clippedBody = link.closest('.iX')?.parentElement
  const messageBody = link.closest('.a3s')
  if (!clippedBody || !messageBody) {
    return
  }

  const originalText = link.textContent
  link.textContent = LOADING_TEXT
  try {
    const body = await loadFullBody(url, inlineImagesShown(messageBody))
    if (link.isConnected) {
      clippedBody.replaceChildren(...document.importNode(body, true).childNodes)
    }
  } catch (error) {
    // Leave Gmail's own link in place, so the message can still be opened in full.
    link.textContent = originalText
    throw error
  }
}

export const loadClippedMessages = (): void => {
  for (const link of document.querySelectorAll<HTMLAnchorElement>(CLIPPED_LINK_SELECTOR)) {
    if (handledLinks.has(link)) {
      continue
    }
    handledLinks.add(link)
    const url = fullMessageUrl(link.href)
    if (url) {
      loadClippedMessage(link, url).catch((error) => {
        console.error('[Gmail Enhancements] Loading a clipped message failed:', error)
      })
    }
  }
}
