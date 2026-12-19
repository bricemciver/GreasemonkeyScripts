// Targeted link check: pure analysis of a link in an email, with no DOM access, so
// it can be unit tested.
//
// Unlike a blocklist (uBlock Origin's malware lists cover known-bad domains), this
// only looks at what the email itself gives away:
// - the link's visible text names one site while the link goes to another;
// - the destination uses punycode (international characters that can imitate
//   Latin letters, e.g. a Cyrillic "а");
// - the destination is a bare IP address;
// - the URL hides its real host behind "user@" (https://paypal.com@evil.example).

export type LinkWarning =
  | { kind: 'textMismatch'; shownDomain: string }
  | { kind: 'punycode' }
  | { kind: 'ipAddress' }
  | { kind: 'userinfo'; shownPart: string }

export interface LinkAnalysis {
  url: URL
  /** eTLD+1-ish domain of the destination, used for the trust list. */
  domain: string
  warnings: LinkWarning[]
}

// Two-label public suffixes common enough to matter. Not a full Public Suffix List:
// a miss only means two sites under the same such suffix are treated as one domain.
const MULTI_LABEL_SUFFIXES = new Set([
  'co.uk',
  'org.uk',
  'ac.uk',
  'gov.uk',
  'ltd.uk',
  'me.uk',
  'com.au',
  'net.au',
  'org.au',
  'edu.au',
  'gov.au',
  'co.nz',
  'org.nz',
  'co.jp',
  'ne.jp',
  'or.jp',
  'com.br',
  'com.mx',
  'co.in',
  'co.za',
  'com.cn',
  'com.tr',
  'com.sg',
  'co.kr',
  'com.ar',
  'co.il',
  'com.hk',
  'com.tw',
])

const IPV4 = /^\d{1,3}(?:\.\d{1,3}){3}$/

const isIpAddress = (hostname: string): boolean => IPV4.test(hostname) || hostname.startsWith('[')

/** Registrable domain (approximately eTLD+1), lower-cased, without a trailing dot. */
export const registrableDomain = (hostname: string): string => {
  const host = hostname.toLowerCase().replace(/\.$/, '')
  if (isIpAddress(host)) {
    return host
  }
  const labels = host.split('.')
  if (labels.length <= 2) {
    return host
  }
  const lastTwo = labels.slice(-2).join('.')
  return MULTI_LABEL_SUFFIXES.has(lastTwo) ? labels.slice(-3).join('.') : lastTwo
}

/**
 * Gmail points message links at the real URL and keeps its redirect in
 * data-saferedirecturl, but a link can also be a google.com/url?q=... wrapper
 * itself (e.g. after forwarding). Unwrap that so the real destination is checked.
 */
export const unwrapGoogleRedirect = (url: URL): URL => {
  const isGoogle = /(^|\.)google\.[a-z.]+$/.test(url.hostname)
  if (isGoogle && url.pathname === '/url') {
    const target = url.searchParams.get('q') ?? url.searchParams.get('url')
    if (target) {
      try {
        const inner = new URL(target)
        if (inner.protocol === 'http:' || inner.protocol === 'https:') {
          return inner
        }
      } catch {
        // Not a URL: keep the wrapper.
      }
    }
  }
  return url
}

// A visible text "looks like a link" when it is a single token that parses as a
// host with an alphabetic TLD, optionally with a scheme and path. Plain words
// ("Click here", "Unsubscribe") and e-mail addresses never qualify.
const URL_LIKE_TEXT = /^(?:https?:\/\/)?(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}(?::\d+)?(?:[/?#]\S*)?$/i

// A bare "name.ext" is far more often an attachment or file name ("invoice.pdf",
// "photos.zip") than a site, even where the extension is also a TLD.
const FILE_EXTENSIONS = new Set([
  'pdf',
  'doc',
  'docx',
  'xls',
  'xlsx',
  'ppt',
  'pptx',
  'txt',
  'csv',
  'rtf',
  'odt',
  'ods',
  'png',
  'jpg',
  'jpeg',
  'gif',
  'heic',
  'webp',
  'svg',
  'mp3',
  'mp4',
  'mov',
  'wav',
  'zip',
  'rar',
  'gz',
  'ics',
  'html',
  'htm',
  'json',
  'xml',
])

const looksLikeFileName = (token: string): boolean => {
  const match = /^[^./:]+\.([a-z0-9]+)$/i.exec(token)
  return match !== null && FILE_EXTENSIONS.has(match[1].toLowerCase())
}

const LEADING_PUNCTUATION = `<([{"'“‘`
const TRAILING_PUNCTUATION = `>)]}"'”’.,;:!`

/** Strips brackets, quotes and sentence punctuation wrapped around a token, without a backtracking regex. */
const stripWrappingPunctuation = (token: string): string => {
  let start = 0
  let end = token.length
  while (start < end && LEADING_PUNCTUATION.includes(token[start])) start++
  while (end > start && TRAILING_PUNCTUATION.includes(token[end - 1])) end--
  return token.slice(start, end)
}

/** The host a link's visible text claims to go to, or null when the text isn't a URL. */
export const hostShownInText = (text: string): string | null => {
  const token = stripWrappingPunctuation(text.trim()).trim()
  if (!token || /\s/.test(token) || token.includes('@') || !URL_LIKE_TEXT.test(token) || looksLikeFileName(token)) {
    return null
  }
  try {
    return new URL(/^https?:\/\//i.test(token) ? token : `http://${token}`).hostname
  } catch {
    return null
  }
}

/** Analyse a link; returns null for anything that isn't an http(s) URL. */
export const analyzeLink = (href: string, text: string): LinkAnalysis | null => {
  let url: URL
  try {
    url = unwrapGoogleRedirect(new URL(href))
  } catch {
    return null
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return null
  }

  const domain = registrableDomain(url.hostname)
  const warnings: LinkWarning[] = []

  const shownHost = hostShownInText(text)
  if (shownHost) {
    const shownDomain = registrableDomain(shownHost)
    if (shownDomain !== domain) {
      warnings.push({ kind: 'textMismatch', shownDomain })
    }
  }

  if (url.hostname.split('.').some((label) => label.startsWith('xn--'))) {
    warnings.push({ kind: 'punycode' })
  }

  if (isIpAddress(url.hostname)) {
    warnings.push({ kind: 'ipAddress' })
  }

  if (url.username || url.password) {
    warnings.push({ kind: 'userinfo', shownPart: decodeURIComponent(url.username) })
  }

  return { url, domain, warnings }
}
