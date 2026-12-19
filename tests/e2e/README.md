# Userscript Browser Tests

Playwright tests that run the built userscripts from `dist/` in Chromium, injected the way a
userscript manager would inject them.

## Test suites

| Suite      | File                          | Runs                                                                                     | Network                        |
| ---------- | ----------------------------- | ---------------------------------------------------------------------------------------- | ------------------------------ |
| Offline    | `scripts/all-scripts.spec.ts` | Always (push, PR, schedule, manual)                                                      | None: all requests are stubbed |
| Live sites | `scripts/live-sites.spec.ts`  | Only with `LIVE_SITE_TESTS=1` (weekly schedule, or manual run with _include live tests_) | Real target sites              |

**Offline**, for every `dist/*.user.js`:

1. The metadata block is valid (name, semver version, at least one `@match`).
2. The script runs without uncaught errors on a stub page served at a URL that matches its first
   `@match`. The page navigation is fulfilled with stub HTML, every other request gets a 404, and
   `GM_xmlhttpRequest` answers 404.

**Live sites**, for each case in `fixtures/test-cases.ts` that doesn't need authentication or get
blocked by the site (`INCLUDE_AUTH_TESTS=1` adds the authentication-required ones):

1. The script runs on the real page (that is, the page still matches its `@match`).
2. The script throws no uncaught errors. Errors from the site's own scripts are ignored.
3. The optional `verify` function passes.

`expectedSelectors` are recorded as test annotations (`selector found` / `selector missing`) and
don't fail the test. They haven't all been checked against the live sites yet.

## Running locally

From the repository root:

```bash
pnpm install
pnpm exec playwright install chromium   # first time only
pnpm run build                          # the tests use dist/

pnpm run test:e2e                       # offline suite
LIVE_SITE_TESTS=1 pnpm run test:e2e     # offline + live sites
pnpm run test:e2e --grep lichess        # one script
pnpm run test:e2e --headed              # watch it run
pnpm run test:e2e --ui                  # Playwright UI mode
```

Reports go to `e2e-results/` (git-ignored): `html/`, `results.json`, `results.xml`, plus
screenshots, videos and traces of failures in `artifacts/`.

## Structure

```
tests/e2e/
├── playwright.config.ts
├── helpers/
│   ├── gm-shim.ts             # GM_* / GM.* APIs for the page
│   └── userscript-loader.ts   # reads dist/, parses metadata, injects scripts
├── fixtures/
│   └── test-cases.ts          # live-site targets per script
└── scripts/
    ├── all-scripts.spec.ts    # offline suite
    └── live-sites.spec.ts     # live-site suite
```

## How injection works

`injectUserscript()` adds one Playwright init script that contains the GM shim and the userscript.
In the page it:

- runs only in the top frame, and only if `location.href` matches one of the script's `@match`
  patterns;
- honours `@run-at`: `document-start` runs once `<html>` exists, `document-end` on
  `DOMContentLoaded`, and `document-idle` (the default) just after it;
- re-throws errors raised while the script starts, so they reach Playwright as `pageerror`, and sets
  `window.__userscriptRan` once the script has run;
- tags the code with `//# sourceURL=userscript:///<name>.user.js`, so the live suite can tell the
  script's errors from the site's.

The page CSP is bypassed (`bypassCSP: true`) so that sites with strict CSPs can't block the injected
script.

### GM shim

`GM_xmlhttpRequest` / `GM.xmlHttpRequest` are routed to Node through `page.exposeFunction`, so they
aren't subject to CORS, just as they aren't in a real userscript manager. Values (`GM_getValue` and so
on) live in memory for the page's lifetime. Menu commands, notifications, clipboard and cookies are
no-ops. `unsafeWindow` is `window`.

If a script uses a GM API that the shim doesn't define, the offline test fails with a
`ReferenceError`. Add the API to `helpers/gm-shim.ts`.

## Adding a script

1. `pnpm run build`. The offline suite picks the new script up automatically.
2. Optionally add a live-site case to `fixtures/test-cases.ts` with a `targetUrl` the script
   matches, and set `requiresAuth` / `blocksAutomation` where they apply.

## GitHub Actions

`.github/workflows/userscript-tests.yml`:

- **push to main / pull requests** touching `src/`, `tests/`, dependencies or the workflow: offline
  suite.
- **weekly (Sunday 03:00 UTC)**: offline + live sites. On failure it opens (or updates) an issue
  labelled `userscript-tests`.
- **manual** (`workflow_dispatch`): choose a test-name regex, live tests and auth tests.

The results are uploaded as the `test-results-<run id>` artifact and summarised on the run page.

### Email reports (optional)

When these repository secrets are set, scheduled and manual runs email a summary. Without them the
step is skipped.

| Secret            | Description                         |
| ----------------- | ----------------------------------- |
| `SMTP_SERVER`     | SMTP host, e.g. `smtp.gmail.com`    |
| `SMTP_PORT`       | SMTP port, e.g. `587`               |
| `SMTP_USERNAME`   | SMTP user (also used as the sender) |
| `SMTP_PASSWORD`   | SMTP password or app password       |
| `EMAIL_RECIPIENT` | Where to send reports               |
