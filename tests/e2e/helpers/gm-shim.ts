/**
 * GM API shim for userscript testing.
 *
 * Userscripts call Tampermonkey/Greasemonkey APIs (GM_*, GM.*) that don't exist in a plain browser.
 * `gmShimSource()` returns browser-side JavaScript that defines those APIs on `window` so a built
 * userscript can run unmodified inside a Playwright page.
 *
 * Cross-origin requests (GM_xmlhttpRequest / GM.xmlHttpRequest) are not made with the page's
 * fetch, which CORS would block, but forwarded to Node through a function exposed on the page
 * (see `exposeGMRequest`), just as the extension makes them outside the page.
 */

import type { Page } from '@playwright/test'

export const GM_REQUEST_BINDING = '__gmRequest'

export interface GMRequest {
  url: string
  method?: string
  headers?: Record<string, string>
  data?: string
}

export interface GMRawResponse {
  status: number
  statusText: string
  responseHeaders: string
  responseText: string
  finalUrl: string
}

/**
 * Expose the Node-side request handler the shim's GM_xmlhttpRequest calls.
 *
 * @param offline When true every request answers 404 without touching the network, so tests
 *   are deterministic and don't depend on third-party sites.
 */
export async function exposeGMRequest(page: Page, offline: boolean): Promise<void> {
  await page.exposeFunction(GM_REQUEST_BINDING, async (req: GMRequest): Promise<GMRawResponse> => {
    if (offline) {
      return { status: 404, statusText: 'Not Found', responseHeaders: '', responseText: '', finalUrl: req.url }
    }
    try {
      const res = await page.context().request.fetch(req.url, {
        method: req.method ?? 'GET',
        headers: req.headers,
        data: req.data,
        failOnStatusCode: false,
        timeout: 15_000,
      })
      const headers = Object.entries(res.headers())
        .map(([k, v]) => `${k}: ${v}`)
        .join('\r\n')
      return {
        status: res.status(),
        statusText: res.statusText(),
        responseHeaders: headers,
        responseText: await res.text(),
        finalUrl: res.url(),
      }
    } catch (err) {
      return { status: 0, statusText: String(err), responseHeaders: '', responseText: '', finalUrl: req.url }
    }
  })
}

/**
 * Browser-side source defining the GM APIs. Kept as plain JavaScript in a string because it is
 * concatenated with the userscript into a single init script.
 */
export function gmShimSource(scriptName: string, version: string): string {
  return `
const __gmValues = new Map();
const __gmMenu = new Map();
let __gmMenuId = 0;

const __gmXhr = (details) => {
  const request = window.${GM_REQUEST_BINDING}({
    url: String(details.url),
    method: details.method,
    headers: details.headers,
    data: typeof details.data === 'string' ? details.data : undefined,
  }).then((raw) => {
    let response = raw.responseText;
    if (details.responseType === 'json') {
      try { response = JSON.parse(raw.responseText); } catch { response = null; }
    } else if (details.responseType === 'document') {
      response = new DOMParser().parseFromString(raw.responseText, 'text/html');
    }
    const result = { ...raw, readyState: 4, response, responseXML: null, context: details.context };
    if (raw.status === 0) {
      details.onerror && details.onerror(result);
    } else {
      details.onload && details.onload(result);
    }
    details.onloadend && details.onloadend(result);
    return result;
  });
  return request;
};

const GM_info = { script: { name: ${JSON.stringify(scriptName)}, version: ${JSON.stringify(version)} }, scriptHandler: 'playwright-shim', version: '0' };
const GM_xmlhttpRequest = (details) => {
  __gmXhr(details).catch(() => {});
  return { abort() {} };
};
const GM_getValue = (key, defaultValue) => (__gmValues.has(key) ? __gmValues.get(key) : defaultValue);
const GM_setValue = (key, value) => { __gmValues.set(key, value); };
const GM_deleteValue = (key) => { __gmValues.delete(key); };
const GM_listValues = () => [...__gmValues.keys()];
const GM_addStyle = (css) => {
  const style = document.createElement('style');
  style.textContent = css;
  const root = document.head || document.documentElement;
  if (root) {
    root.appendChild(style);
  } else {
    // At document-start there may be no root element yet; attach as soon as there is one
    new MutationObserver((_records, observer) => {
      const el = document.head || document.documentElement;
      if (el) { observer.disconnect(); el.appendChild(style); }
    }).observe(document, { childList: true, subtree: true });
  }
  return style;
};
const GM_registerMenuCommand = (caption, callback) => { const id = ++__gmMenuId; __gmMenu.set(id, { caption, callback }); return id; };
const GM_unregisterMenuCommand = (id) => { __gmMenu.delete(id); };
const GM_openInTab = () => ({ close() {} });
const GM_setClipboard = () => {};
const GM_notification = () => {};
const GM_cookie = {
  list: (_details, cb) => { cb && cb([], undefined); },
  set: (_details, cb) => { cb && cb(undefined); },
  delete: (_details, cb) => { cb && cb(undefined); },
};

const GM = {
  info: GM_info,
  xmlHttpRequest: (details) => __gmXhr(details),
  getValue: async (key, defaultValue) => GM_getValue(key, defaultValue),
  setValue: async (key, value) => GM_setValue(key, value),
  deleteValue: async (key) => GM_deleteValue(key),
  listValues: async () => GM_listValues(),
  addStyle: async (css) => GM_addStyle(css),
  registerMenuCommand: async (caption, callback) => GM_registerMenuCommand(caption, callback),
  unregisterMenuCommand: async (id) => GM_unregisterMenuCommand(id),
  openInTab: async (url) => GM_openInTab(url),
  setClipboard: async () => {},
  notification: async () => {},
  cookie: {
    list: async () => [],
    set: async () => {},
    delete: async () => {},
  },
};

const unsafeWindow = window;
`
}
