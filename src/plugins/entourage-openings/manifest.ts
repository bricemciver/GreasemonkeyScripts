import type { MonkeyUserScript } from 'vite-plugin-monkey'
export function manifest(): MonkeyUserScript {
  return {
    name: 'Entourage Openings by Day',
    namespace: 'https://github.com/bricemciver/GreasemonkeyScripts',
    description:
      'Pick a date on the Entourage Institute of Beauty booking site and see every service with an opening, by time',
    license: 'MIT',
    version: '1.1.0',
    match: 'https://entouragebeauty.secbooking.guestvision.net/*',
    icon: 'https://www.google.com/s2/favicons?sz=64&domain=entouragebeauty.secbooking.guestvision.net',
    // The script calls the page's own ASP.NET functions, so it has to run in the page context
    grant: 'none',
    'run-at': 'document-idle',
    noframes: true,
    supportURL: 'https://github.com/bricemciver/GreasemonkeyScripts/issues',
  }
}
