import { describe, expect, it } from 'vitest'
import { analyzeLink, hostShownInText, registrableDomain, unwrapGoogleRedirect } from './link-check'

const kinds = (href: string, text: string) => analyzeLink(href, text)?.warnings.map((w) => w.kind)

describe('registrableDomain', () => {
  it('keeps the last two labels', () => {
    expect(registrableDomain('mail.Example.com')).toBe('example.com')
    expect(registrableDomain('example.com.')).toBe('example.com')
  })

  it('keeps three labels under a known two-label suffix', () => {
    expect(registrableDomain('www.bbc.co.uk')).toBe('bbc.co.uk')
  })

  it('leaves IP addresses alone', () => {
    expect(registrableDomain('192.168.1.10')).toBe('192.168.1.10')
  })
})

describe('hostShownInText', () => {
  it.each([
    ['paypal.com', 'paypal.com'],
    ['https://www.PayPal.com/signin', 'www.paypal.com'],
    ['(example.org).', 'example.org'],
    ['www.bbc.co.uk/news', 'www.bbc.co.uk'],
  ])('reads %s as %s', (text, host) => {
    expect(hostShownInText(text)).toBe(host)
  })

  it.each(['Click here', 'Unsubscribe', 'support@paypal.com', 'version 1.2.3', 'invoice.pdf', 'photos.zip', ''])(
    'ignores %j',
    (text) => {
      expect(hostShownInText(text)).toBeNull()
    },
  )
})

describe('unwrapGoogleRedirect', () => {
  it('unwraps google.com/url?q=', () => {
    const url = unwrapGoogleRedirect(new URL('https://www.google.com/url?q=https://evil.example/x&sa=D'))
    expect(url.href).toBe('https://evil.example/x')
  })

  it('leaves other Google URLs alone', () => {
    const url = unwrapGoogleRedirect(new URL('https://docs.google.com/document/d/abc'))
    expect(url.hostname).toBe('docs.google.com')
  })

  it('ignores a non-http target', () => {
    const url = unwrapGoogleRedirect(new URL('https://www.google.com/url?q=javascript:alert(1)'))
    expect(url.hostname).toBe('www.google.com')
  })
})

describe('analyzeLink', () => {
  it('passes ordinary links', () => {
    expect(kinds('https://example.com/a', 'Read more')).toEqual([])
    expect(kinds('https://www.example.com/a', 'example.com')).toEqual([])
    expect(kinds('https://click.e.amazon.com/x', 'amazon.com')).toEqual([])
  })

  it('flags text that names a different site', () => {
    const analysis = analyzeLink('https://paypa1-secure.xyz/login', 'www.paypal.com')
    expect(analysis?.warnings).toEqual([{ kind: 'textMismatch', shownDomain: 'paypal.com' }])
    expect(analysis?.domain).toBe('paypa1-secure.xyz')
  })

  it('checks the real destination behind a Google redirect', () => {
    expect(kinds('https://www.google.com/url?q=https://evil.example/', 'paypal.com')).toEqual(['textMismatch'])
  })

  it('flags punycode hosts', () => {
    // "pаypal.com" with a Cyrillic а
    expect(kinds('https://xn--pypal-4ve.com/', 'Sign in')).toEqual(['punycode'])
  })

  it('flags IP-address hosts', () => {
    expect(kinds('http://203.0.113.5/login', 'Sign in')).toEqual(['ipAddress'])
  })

  it('flags user@host tricks', () => {
    const analysis = analyzeLink('https://paypal.com@evil.example/', 'Sign in')
    expect(analysis?.warnings).toEqual([{ kind: 'userinfo', shownPart: 'paypal.com' }])
    expect(analysis?.domain).toBe('evil.example')
  })

  it('ignores non-web links', () => {
    expect(analyzeLink('mailto:a@example.com', 'example.com')).toBeNull()
    expect(analyzeLink('not a url', 'x')).toBeNull()
  })
})
