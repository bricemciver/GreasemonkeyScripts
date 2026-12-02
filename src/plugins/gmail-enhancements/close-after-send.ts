// Close the compose window after sending.
//
// A pop-out compose window (Shift+click on Compose, or "Always compose in new
// window") stays open after Send, showing Gmail's "Message sent  Undo  View
// message" notice. Meru hides that window at once, offers Undo from the main
// window, and closes it 30 seconds later. A userscript can't hide a window, and
// closing it during the Undo period would take the Undo link with it, so this
// waits for Gmail to withdraw Undo and then closes the window. A bar at the top
// says so and offers "Close now" and "Keep open".
//
// Undo is never broken: clicking it (or Gmail restoring the draft by any other
// route, such as its "z" shortcut) cancels the close.

const SENT_NOTICE_SELECTOR = '.vh:has(#link_undo):has(#link_vsm)'
const UNDO_SELECTOR = '#link_undo'
// The compose body; visible again once a send is undone.
const EDITOR_SELECTOR = 'div[contenteditable="true"][role="textbox"]'
const BAR_ID = 'gme-close-after-send'
const POLL_MS = 250
// Gmail's longest Undo period is 30 seconds.
const MAX_WAIT_MS = 31_000

export const CLOSE_AFTER_SEND_CSS = `
#${BAR_ID} {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  z-index: 2147483647;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 8px 16px;
  background: #e8f0fe;
  color: #1f1f1f;
  font: 14px/1.4 "Google Sans", Roboto, Arial, sans-serif;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.2);
}
#${BAR_ID} span {
  flex: 1;
}
#${BAR_ID} button {
  padding: 4px 14px;
  border: 1px solid #0b57d0;
  border-radius: 999px;
  background: transparent;
  color: #0b57d0;
  font: inherit;
  font-weight: 500;
  cursor: pointer;
}
#${BAR_ID} button.gme-cas-primary {
  background: #0b57d0;
  color: #fff;
}
`

const handledNotices = new WeakSet<Element>()
let cancelPending: (() => void) | null = null

/** Gmail's pop-out compose window, or the full-page compose a mailto: link opens. */
const isComposeWindow = (): boolean =>
  location.pathname.includes('/popout') || new URLSearchParams(location.search).get('view') === 'cm'

const isVisible = (selector: string): boolean =>
  [...document.querySelectorAll(selector)].some((element) => element.checkVisibility())

const closeWindow = (bar: HTMLElement): void => {
  window.close()
  // Browsers only let a page close a window a script opened. Gmail opens its
  // pop-outs that way, but a compose tab opened from a mailto: link stays.
  const text = bar.querySelector('span')
  if (text) {
    text.textContent = 'Message sent. You can close this window.'
  }
  for (const button of bar.querySelectorAll('button')) {
    button.remove()
  }
}

const watchSentMessage = (notice: Element): void => {
  const startedAt = Date.now()

  const closeNow = document.createElement('button')
  closeNow.type = 'button'
  closeNow.className = 'gme-cas-primary'
  closeNow.textContent = 'Close now'
  const keepOpen = document.createElement('button')
  keepOpen.type = 'button'
  keepOpen.textContent = 'Keep open'
  const text = document.createElement('span')
  text.textContent = 'Message sent. This window closes when Undo is no longer available.'

  const bar = document.createElement('div')
  bar.id = BAR_ID
  bar.setAttribute('role', 'status')
  bar.append(text, keepOpen, closeNow)
  document.getElementById(BAR_ID)?.remove()
  document.body.append(bar)

  const onClick = (event: MouseEvent): void => {
    if (event.target instanceof Element && event.target.closest(UNDO_SELECTOR)) {
      cancel()
    }
  }

  const stop = (): void => {
    clearInterval(timer)
    document.removeEventListener('click', onClick, true)
    cancelPending = null
  }

  const cancel = (): void => {
    stop()
    bar.remove()
  }

  const timer = setInterval(() => {
    if (isVisible(EDITOR_SELECTOR)) {
      // The draft is back: the send was undone.
      cancel()
    } else if (!isVisible(UNDO_SELECTOR) || Date.now() - startedAt > MAX_WAIT_MS) {
      stop()
      closeWindow(bar)
    }
  }, POLL_MS)

  document.addEventListener('click', onClick, true)
  keepOpen.addEventListener('click', () => {
    handledNotices.add(notice)
    cancel()
  })
  closeNow.addEventListener('click', () => {
    stop()
    closeWindow(bar)
  })
  cancelPending = cancel
}

export const closeComposeAfterSend = (): void => {
  if (cancelPending || !isComposeWindow()) {
    return
  }
  const notice = document.querySelector(SENT_NOTICE_SELECTOR)
  if (
    !notice ||
    handledNotices.has(notice) ||
    !notice.querySelector(UNDO_SELECTOR)?.checkVisibility() ||
    isVisible(EDITOR_SELECTOR)
  ) {
    return
  }
  watchSentMessage(notice)
}

/** Stops a pending close, for when the feature is turned off. */
export const cancelCloseAfterSend = (): void => {
  cancelPending?.()
}
