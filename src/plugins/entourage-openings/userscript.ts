import {
  captureStart,
  isBookingPage,
  loadServiceTypes,
  lookUpOpenings,
  onScreenChange,
  openInPage,
} from './booking-site'
import { addDays, groupByTime, matchingServices, toIsoDate } from './openings'
import type { CheckedService, LookupResult, Service, ServiceType, Slot, TimeGroup } from './openings'
import { PANEL_CSS, PANEL_HTML } from './panel-markup'

const TICKED_KEY = 'entourage-openings-ticked'
/** The site takes bookings this far ahead */
const DAYS_OUT = 42
/** Measured average, for the time estimate */
const SECONDS_PER_LOOKUP = 4.7
const PAUSE_BETWEEN_LOOKUPS_MS = 150

const el = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> = {},
  children: (Node | string)[] = [],
): HTMLElementTagNameMap[K] => {
  const element = Object.assign(document.createElement(tag), props)
  element.append(...children)
  return element
}

const errorMessage = (error: unknown): string => (error instanceof Error ? error.message : String(error))

const readTicked = (): Set<string> => {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(TICKED_KEY) ?? '[]')
    return new Set(Array.isArray(saved) ? saved : [])
  } catch {
    return new Set()
  }
}

const init = (): void => {
  const host = document.createElement('div')
  const root = host.attachShadow({ mode: 'open' })
  root.innerHTML = `<style>${PANEL_CSS}</style>${PANEL_HTML}`
  document.body.append(host)

  const get = <T extends HTMLElement = HTMLElement>(id: string): T => root.getElementById(id) as T
  const launch = get<HTMLButtonElement>('launch')
  const panel = get('panel')
  const dateInput = get<HTMLInputElement>('date')
  const prevButton = get<HTMLButtonElement>('prev')
  const nextButton = get<HTMLButtonElement>('next')
  const goButton = get<HTMLButtonElement>('go')
  const stopButton = get<HTMLButtonElement>('stop')
  const findInput = get<HTMLInputElement>('find')
  const allButton = get<HTMLButtonElement>('all')
  const noneButton = get<HTMLButtonElement>('none')
  const servicesBox = get('services')
  const statusLine = get('status')

  let serviceTypes: ServiceType[] = []
  const ticked = readTicked()
  /** Results by date and service, kept until the page is reloaded */
  const results = new Map<string, LookupResult>()

  let running: Promise<void> | null = null
  let stopRequested = false
  let opening = false

  // ── Helpers ──────────────────────────────────────────────────────────────

  const resultKey = (isoDate: string, service: Service): string => `${isoDate}|${service.id}`

  const tickedServices = (): { type: ServiceType; service: Service }[] =>
    serviceTypes.flatMap((type) =>
      type.services.filter((service) => ticked.has(service.id)).map((service) => ({ type, service })),
    )

  const unchecked = (isoDate: string) =>
    tickedServices().filter(({ service }) => !results.has(resultKey(isoDate, service)))

  const setStatus = (message: string, isError = false): void => {
    statusLine.textContent = message
    statusLine.className = isError ? 'bad' : ''
  }

  const setBusy = (busy: boolean): void => {
    goButton.hidden = busy
    stopButton.hidden = !busy
    for (const control of [dateInput, prevButton, nextButton]) control.disabled = busy
  }

  /** Run a job that talks to the site. Only one may run at a time. */
  const runJob = async (job: () => Promise<void>): Promise<void> => {
    if (running) return
    stopRequested = false
    setBusy(true)
    running = job().catch((error: unknown) => setStatus(errorMessage(error), true))
    await running
    running = null
    setBusy(false)
  }

  const stopJob = async (): Promise<void> => {
    stopRequested = true
    await running
  }

  // ── Service list ─────────────────────────────────────────────────────────

  let openTypes = new Set<string>() // types opened by hand, restored when the filter is cleared
  let wasFiltered = false

  const renderCount = (): void => {
    const count = tickedServices().length
    const todo = unchecked(dateInput.value).length
    const seconds = Math.ceil((todo * SECONDS_PER_LOOKUP) / 10) * 10
    const duration = seconds < 60 ? `${seconds} sec` : `${Math.round(seconds / 60)} min`
    const work = todo ? `${todo} to look up, about ${duration}.` : 'All checked for this date.'
    get('count').textContent = count ? `${count} ticked. ${work}` : 'Nothing ticked yet.'
    goButton.disabled = count === 0
  }

  const setTicked = (services: Service[], on: boolean): void => {
    for (const { id } of services) {
      if (on) ticked.add(id)
      else ticked.delete(id)
    }
    localStorage.setItem(TICKED_KEY, JSON.stringify([...ticked]))
    renderServices()
    renderOpenings()
  }

  const renderType = (type: ServiceType, shown: Service[], filtered: boolean): HTMLElement => {
    const tickedCount = shown.filter((service) => ticked.has(service.id)).length
    const typeBox = el('input', {
      type: 'checkbox',
      checked: tickedCount === shown.length,
      indeterminate: tickedCount > 0 && tickedCount < shown.length,
      onclick: (event) => event.stopPropagation(), // don't open or close the type as well
      onchange: () => setTicked(shown, typeBox.checked),
      ariaLabel: `${filtered ? 'All shown in' : 'All'} ${type.name}`,
    })
    typeBox.dataset.key = type.id

    const labels = shown.map((service) => {
      const box = el('input', {
        type: 'checkbox',
        checked: ticked.has(service.id),
        onchange: () => setTicked([service], box.checked),
      })
      box.dataset.key = service.id
      return el('label', {}, [box, service.name])
    })

    const details = el('details', { open: filtered || openTypes.has(type.id) }, [
      el('summary', {}, [typeBox, `${type.name} (${tickedCount}/${shown.length})`]),
      ...labels,
    ])
    details.dataset.type = type.id
    return details
  }

  const renderServices = (): void => {
    if (!serviceTypes.length) return
    const filtered = findInput.value.trim() !== ''
    if (!wasFiltered) {
      const open = [...servicesBox.querySelectorAll<HTMLElement>('details[open]')]
      openTypes = new Set(open.map((details) => details.dataset.type ?? ''))
    }
    wasFiltered = filtered
    const focusedKey = root.activeElement instanceof HTMLElement ? root.activeElement.dataset.key : undefined

    const visible = serviceTypes
      .map((type) => ({ type, shown: matchingServices(type, findInput.value) }))
      .filter(({ shown }) => shown.length > 0)
    servicesBox.replaceChildren(...visible.map(({ type, shown }) => renderType(type, shown, filtered)))
    if (!visible.length) servicesBox.append(el('p', { className: 'note', textContent: 'No services match.' }))
    if (focusedKey) servicesBox.querySelector<HTMLElement>(`[data-key="${focusedKey}"]`)?.focus()

    allButton.textContent = filtered ? 'Tick shown' : 'Tick all'
    noneButton.textContent = filtered ? 'Untick shown' : 'Untick all'
    renderCount()
  }

  // ── Openings ─────────────────────────────────────────────────────────────

  const renderOpening = (type: ServiceType, service: Service, slots: Slot[], isoDate: string): HTMLElement => {
    const stylists = slots.map((slot) => slot.who).filter(Boolean)
    return el('button', {
      type: 'button',
      textContent: service.name,
      title: stylists.join(', '),
      onclick: () => void chooseOpening(type, service, isoDate, slots[0]),
    })
  }

  const renderTimeRow = ({ time, types }: TimeGroup, isoDate: string): HTMLElement => {
    const groups = types.map(({ type, services }) =>
      el('div', { className: 'group' }, [
        el('span', { textContent: type.name }),
        ...services.map(({ service, slots }) => renderOpening(type, service, slots, isoDate)),
      ]),
    )
    return el('div', { className: 'row' }, [el('div', { className: 'time', textContent: time }), el('div', {}, groups)])
  }

  const renderOpenings = (): void => {
    const isoDate = dateInput.value
    const wanted = tickedServices()
    const checked: CheckedService[] = []
    const failed: string[] = []
    for (const { type, service } of wanted) {
      const result = results.get(resultKey(isoDate, service))
      if (!result) continue
      if ('error' in result) failed.push(`${service.name} (${result.error})`)
      else checked.push({ type, service, slots: result.slots })
    }

    const rows: HTMLElement[] = groupByTime(checked).map((group) => renderTimeRow(group, isoDate))
    if (!rows.length && checked.length) {
      const done = checked.length + failed.length === wanted.length
      const message = done ? 'No online openings on this date for the ticked services.' : 'No openings found so far.'
      rows.push(el('p', { textContent: message }))
    }
    if (failed.length) {
      rows.push(el('p', { className: 'note', textContent: `Could not check: ${failed.join('; ')}` }))
    }
    get('list').replaceChildren(...rows)
    renderCount()
  }

  const findOpenings = async (): Promise<void> => {
    const isoDate = dateInput.value
    if (!isoDate || isoDate < dateInput.min || isoDate > dateInput.max) {
      throw new Error(`Pick a date within the next ${DAYS_OUT} days.`)
    }
    const started = Date.now()
    let done = 0
    // Ticks can change during a scan, so work out what's left each time round
    for (let todo = unchecked(isoDate); todo.length && !stopRequested; todo = unchecked(isoDate)) {
      const [{ type, service }] = todo
      const minutesLeft = Math.max(1, Math.round((((Date.now() - started) / (done || 1)) * todo.length) / 60_000))
      const estimate = done ? ` About ${minutesLeft} min left.` : ''
      setStatus(`Checking ${service.name} (${todo.length} to go).${estimate}`)
      results.set(resultKey(isoDate, service), await lookUpOpenings(type, service, isoDate, done === 0))
      done++
      renderOpenings()
      await new Promise((resolve) => setTimeout(resolve, PAUSE_BETWEEN_LOOKUPS_MS))
    }

    const total = tickedServices().length
    const left = unchecked(isoDate).length
    setStatus(
      left
        ? `Stopped after ${total - left} of ${total} services. "Find openings" carries on from here.`
        : `Checked ${total} services. Click one to open it on the booking page.`,
    )
  }

  const chooseOpening = async (type: ServiceType, service: Service, isoDate: string, slot: Slot): Promise<void> => {
    if (opening) return
    opening = true
    try {
      const message = `Opening ${service.name} at ${slot.time}. This takes about 10 seconds.`
      setStatus(message)
      await stopJob()
      setStatus(message)
      await openInPage(type, service, isoDate, slot)
      panel.hidden = true
    } catch (error) {
      results.delete(resultKey(isoDate, service))
      renderOpenings()
      setStatus(errorMessage(error), true)
    } finally {
      opening = false
      updateLaunch()
    }
  }

  // ── Opening and closing the panel ────────────────────────────────────────

  /** The first use needs the Service Type screen; after that the button shows on every screen. */
  const updateLaunch = (): void => {
    launch.hidden = !panel.hidden || !captureStart()
  }

  const openPanel = async (): Promise<void> => {
    captureStart()
    panel.hidden = false
    updateLaunch()
    if (serviceTypes.length) return
    await runJob(async () => {
      const loaded = await loadServiceTypes(
        (name) => setStatus(`Loading services: ${name}`),
        () => stopRequested,
      )
      if (!loaded) {
        setStatus('Stopped. Close and reopen to load the services.')
        return
      }
      serviceTypes = loaded
      renderServices()
      setStatus('Tick the services you want, then press "Find openings".')
    })
  }

  const closePanel = async (): Promise<void> => {
    if (opening) return
    setStatus('Finishing the current lookup.')
    await stopJob()
    setStatus('')
    panel.hidden = true
    updateLaunch()
  }

  const moveDate = (days: number): void => {
    if (!dateInput.value) return
    const isoDate = addDays(dateInput.value, days)
    if (isoDate < dateInput.min || isoDate > dateInput.max) return
    dateInput.value = isoDate
    renderOpenings()
  }

  const shownServices = (): Service[] => serviceTypes.flatMap((type) => matchingServices(type, findInput.value))

  const today = toIsoDate(new Date())
  dateInput.min = today
  dateInput.max = addDays(today, DAYS_OUT)
  dateInput.value = addDays(today, 1)

  launch.addEventListener('click', () => void openPanel())
  get('close').addEventListener('click', () => void closePanel())
  prevButton.addEventListener('click', () => moveDate(-1))
  nextButton.addEventListener('click', () => moveDate(1))
  dateInput.addEventListener('change', renderOpenings)
  goButton.addEventListener('click', () => void runJob(findOpenings))
  stopButton.addEventListener('click', () => {
    stopRequested = true
    setStatus('Stopping after the current lookup.')
  })
  findInput.addEventListener('input', renderServices)
  allButton.addEventListener('click', () => setTicked(shownServices(), true))
  noneButton.addEventListener('click', () => setTicked(shownServices(), false))

  onScreenChange(updateLaunch)
  updateLaunch()
}

if (isBookingPage()) init()
