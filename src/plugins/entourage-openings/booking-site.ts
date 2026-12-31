// Talks to the booking site, an ASP.NET WebForms app: every click POSTs the whole form to
// /Booking and gets back replacement HTML plus new hidden state fields. Lookups replay
// those POSTs in the background:
//
//     service type → service → date lookup
//
// The server keeps the current type and service in the session, so requests must run one
// at a time and in that order. Nothing here presses "Request Appointment".

import { parseDelta, parseShownDate, parseSlot, toSiteDate } from './openings'
import type { LookupResult, Service, ServiceType, Slot } from './openings'

interface EndRequestArgs {
  get_error(): Error | null
  set_errorHandled(handled: boolean): void
}
type EndRequestHandler = (sender: unknown, args: EndRequestArgs) => void

interface PageRequestManager {
  add_endRequest(handler: EndRequestHandler): void
  remove_endRequest(handler: EndRequestHandler): void
}

declare global {
  interface Window {
    Sys?: { WebForms?: { PageRequestManager: { getInstance(): PageRequestManager } } }
    __doPostBack?: (target: string, argument: string) => void
  }
}

interface Step {
  /** Control that posts back through __doPostBack */
  target?: string
  /** Submit button, as [name, value] */
  button?: [name: string, value: string]
  fields?: Record<string, string>
}

interface PageState {
  doc: Document
  state: URLSearchParams
}

const POSTBACK_TIMEOUT_MS = 60_000

/** Form fields as they were on the Service Type screen; every lookup starts from here. */
let startState: URLSearchParams | null = null

const getForm = (): HTMLFormElement | null => document.querySelector<HTMLFormElement>('#form1')

const readForm = (form: HTMLFormElement): URLSearchParams => {
  const state = new URLSearchParams()
  for (const [name, value] of new FormData(form)) {
    if (typeof value === 'string') state.append(name, value)
  }
  return state
}

const isShown = (root: Document, id: string): boolean => {
  const panel = root.getElementById(id)
  return !!panel && panel.style.display !== 'none'
}

const readButtons = (root: Document, selector: string): Service[] =>
  [...root.querySelectorAll(selector)].map((button) => ({
    id: button.id,
    name: (button.textContent ?? '').trim().replace(/\s+/g, ' '),
  }))

const getRequestManager = (): PageRequestManager | undefined => window.Sys?.WebForms?.PageRequestManager.getInstance()

export const isBookingPage = (): boolean => getForm() !== null

/** Remember the form if the Service Type screen is showing. Returns whether lookups are possible. */
export const captureStart = (): boolean => {
  const form = getForm()
  if (form && isShown(document, 'selectServiceTypePanel')) startState = readForm(form)
  return startState !== null
}

/** Run `callback` whenever the site has swapped in a new screen. */
export const onScreenChange = (callback: () => void): void => {
  getRequestManager()?.add_endRequest(() => setTimeout(callback, 0))
}

const requireStart = (): URLSearchParams => {
  if (!startState) throw new Error('Go to the "Service Type" screen first.')
  return startState
}

const post = async (from: URLSearchParams, { target = '', button, fields = {} }: Step): Promise<PageState> => {
  const body = new URLSearchParams(from)
  body.set('ScriptManager1', `UpdatePanel1|${target || button?.[0]}`)
  body.set('__EVENTTARGET', target)
  body.set('__EVENTARGUMENT', '')
  body.set('__ASYNCPOST', 'true')
  for (const [name, value] of Object.entries(fields)) body.set(name, value)
  if (button) body.set(...button)

  const response = await fetch('/Booking', {
    method: 'POST',
    headers: { 'X-MicrosoftAjax': 'Delta=true', 'X-Requested-With': 'XMLHttpRequest' },
    body,
  })
  if (!response.ok) throw new Error(`The site returned an error (${response.status}).`)

  const parts = parseDelta(await response.text())
  const panel = parts.find((part) => part.type === 'updatePanel')
  if (!panel) throw new Error('Your session may have expired. Reload the page and look yourself up again.')

  const doc = new DOMParser().parseFromString(`<form>${panel.content}</form>`, 'text/html')
  const state = readForm(doc.forms[0])
  for (const part of parts) {
    if (part.type === 'hiddenField') state.set(part.id, part.content)
  }
  return { doc, state }
}

/** Every service, by type. Returns null if `isStopped()` turns true part-way. */
export const loadServiceTypes = async (
  onProgress: (typeName: string) => void,
  isStopped: () => boolean,
): Promise<ServiceType[] | null> => {
  const types: ServiceType[] = []
  for (const type of readButtons(document, '#typeButtonDiv button')) {
    if (isStopped()) return null
    onProgress(type.name)
    const { doc } = await post(requireStart(), { target: type.id })
    types.push({ ...type, services: readButtons(doc, '#buttonDiv button') })
  }
  return types
}

/**
 * Openings for one service on one date, with any stylist.
 *
 * @param pickFirstAvailable Press "Select First Available" on the stylist screen. The server
 *   remembers it, so only the first lookup of a scan needs this extra (slow) request.
 */
export const lookUpOpenings = async (
  type: ServiceType,
  service: Service,
  isoDate: string,
  pickFirstAvailable: boolean,
): Promise<LookupResult> => {
  const typePage = await post(requireStart(), { target: type.id })
  if (!typePage.doc.getElementById(service.id)) {
    throw new Error('The service list changed. Reload the page and try again.')
  }
  let page = await post(typePage.state, { target: service.id })
  if (!isShown(page.doc, 'selectStylistPanel')) return { error: 'not bookable online' }
  if (pickFirstAvailable) {
    page = await post(page.state, { button: ['firstAvailableButton', 'Select First Available'] })
  }
  page = await post(page.state, { button: ['GetTimes', 'Lookup'], fields: { ServiceDate: toSiteDate(isoDate) } })

  // Guard against an answer for some other day
  if (parseShownDate(page.doc.getElementById('dateDetail')?.textContent ?? '') !== isoDate) {
    return { error: 'no answer for this date' }
  }
  const slots = [...page.doc.querySelectorAll('#TimeCombo option')]
    .map((option) => parseSlot(option.textContent ?? ''))
    .filter((slot): slot is Slot => slot !== null)
  return { slots }
}

/** Run an action that makes the real page post back, and wait for the new screen. */
const postBackInPage = (action: () => void): Promise<void> =>
  new Promise((resolve, reject) => {
    const manager = getRequestManager()
    if (!manager) {
      reject(new Error('The booking page did not load properly. Reload it and try again.'))
      return
    }
    const onEnd: EndRequestHandler = (_sender, args) => {
      clearTimeout(timer)
      manager.remove_endRequest(onEnd)
      const error = args.get_error()
      if (!error) {
        setTimeout(resolve, 50)
        return
      }
      args.set_errorHandled(true)
      console.error('[Entourage Openings]', error)
      reject(new Error('The site rejected that step. Reload the page, look yourself up again and retry.'))
    }
    const timer = setTimeout(() => {
      manager.remove_endRequest(onEnd)
      reject(new Error('The site took too long to answer.'))
    }, POSTBACK_TIMEOUT_MS)
    manager.add_endRequest(onEnd)
    action()
  })

// ASP.NET's __doPostBack inspects its calling functions, which can throw depending on how the
// caller was compiled. Called straight from a timer, it has none.
const doPostBack = (target: string) => (): void => {
  if (window.__doPostBack) setTimeout(window.__doPostBack, 0, target, '')
}

/**
 * Put the page's form back to its Service Type state, so a service can be opened from any
 * screen. Every field has to match: the server rejects a leftover time or stylist selection.
 */
const restoreStart = (): void => {
  const saved = requireStart()
  for (const field of getForm()?.elements ?? []) {
    if (field instanceof HTMLSelectElement) {
      field.selectedIndex = -1
    } else if (field instanceof HTMLInputElement && field.name) {
      if (field.type === 'checkbox' || field.type === 'radio') field.checked = saved.has(field.name)
      else if (!['submit', 'button', 'image', 'reset'].includes(field.type)) field.value = saved.get(field.name) ?? ''
    }
  }
}

/** Drive the real page to a service, date and time, ready for the user to request it. */
export const openInPage = async (type: ServiceType, service: Service, isoDate: string, slot: Slot): Promise<void> => {
  restoreStart()
  if (!document.getElementById(type.id)) {
    // __doPostBack only does a partial update for controls it can find inside the panel
    const stub = document.createElement('button')
    stub.type = 'button'
    stub.id = type.id
    stub.hidden = true
    document.getElementById('typeButtonDiv')?.append(stub)
  }
  await postBackInPage(doPostBack(type.id))
  if (!document.getElementById(service.id)) throw new Error('Could not open that service.')
  await postBackInPage(doPostBack(service.id))
  await postBackInPage(() => document.getElementById('firstAvailableButton')?.click())
  await postBackInPage(() => {
    const dateField = document.querySelector<HTMLInputElement>('#ServiceDate')
    if (dateField) dateField.value = toSiteDate(isoDate)
    document.getElementById('GetTimes')?.click()
  })

  const list = document.querySelector<HTMLSelectElement>('#TimeCombo')
  const option = [...(list?.options ?? [])].find((candidate) => candidate.text.trim() === slot.text)
  if (!list || !option) throw new Error('That time is no longer available.')
  option.selected = true
  list.dispatchEvent(new Event('change', { bubbles: true }))
  option.scrollIntoView({ block: 'center' })
}
