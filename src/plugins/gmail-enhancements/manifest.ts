import type { Userscript } from 'vite-plugin-monkey'
export function manifest(): Userscript {
  return {
    name: 'Gmail Enhancements',
    namespace: 'https://github.com/bricemciver/GreasemonekeyScripts',
    description:
      'Desktop-app style tweaks for Gmail, inspired by Meru: hide clutter, reverse conversations, show trimmed content, move attachments to the top, sender icons, and pop-out compose/reply. Toggle each from the userscript menu.',
    license: 'MIT',
    version: '0.1',
    match: 'https://mail.google.com/*',
    icon: 'https://www.google.com/s2/favicons?sz=64&domain=mail.google.com',
    grant: [
      'GM_addStyle',
      'GM_getValue',
      'GM_setValue',
      'GM_registerMenuCommand',
      'GM_unregisterMenuCommand',
      'window.close',
    ],
    'run-at': 'document-start',
    noframes: true,
    supportURL: 'https://github.com/bricemciver/GreasemonkeyScripts/issues',
  }
}
