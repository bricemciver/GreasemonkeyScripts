// Pure logic: parsing the site's responses, dates, filtering and grouping. No DOM access.

export interface Service {
  id: string
  name: string
}

export interface ServiceType extends Service {
  services: Service[]
}

export interface Slot {
  /** The option's full text, e.g. "6:00 PM with Hayden G" */
  text: string
  time: string
  who: string
}

export type LookupResult = { slots: Slot[] } | { error: string }

export interface CheckedService {
  type: ServiceType
  service: Service
  slots: Slot[]
}

export interface TimeGroup {
  time: string
  types: { type: ServiceType; services: { service: Service; slots: Slot[] }[] }[]
}

export interface DeltaPart {
  type: string
  id: string
  content: string
}

/** Parse an ASP.NET partial-postback response: repeated `length|type|id|content|`. */
export const parseDelta = (text: string): DeltaPart[] => {
  const parts: DeltaPart[] = []
  let start = 0
  while (start < text.length) {
    const typeStart = text.indexOf('|', start) + 1
    const idStart = text.indexOf('|', typeStart) + 1
    const contentStart = text.indexOf('|', idStart) + 1
    if (!typeStart || !idStart || !contentStart) break
    const length = Number(text.slice(start, typeStart - 1))
    if (!Number.isInteger(length)) break
    parts.push({
      type: text.slice(typeStart, idStart - 1),
      id: text.slice(idStart, contentStart - 1),
      content: text.slice(contentStart, contentStart + length),
    })
    start = contentStart + length + 1
  }
  return parts
}

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]

/** Local date as yyyy-mm-dd, the format of `<input type="date">`. */
export const toIsoDate = (date: Date): string =>
  [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-')

export const addDays = (iso: string, days: number): string => {
  const [year, month, day] = iso.split('-').map(Number)
  return toIsoDate(new Date(year, month - 1, day + days))
}

/** 2027-01-07 → "January 07, 2027", the format the site's date field uses. */
export const toSiteDate = (iso: string): string => {
  const [year, month, day] = iso.split('-')
  return `${MONTHS[Number(month) - 1]} ${day}, ${year}`
}

/** "Thursday Jan 07, 2027" → 2027-01-07, or null if it isn't a date. */
export const parseShownDate = (text: string): string | null => {
  const date = new Date(text.trim().replace(/^\w+\s+/, ''))
  return Number.isNaN(date.getTime()) ? null : toIsoDate(date)
}

export const parseSlot = (optionText: string): Slot | null => {
  const text = optionText.trim().replace(/\s+/g, ' ')
  const match = /^(\d{1,2}:\d{2} ?[AP]M)(?: with (.*))?$/i.exec(text)
  return match ? { text, time: match[1], who: match[2] ?? '' } : null
}

export const minutesOfDay = (time: string): number => {
  const match = /^(\d+):(\d+)\s*([AP])M/i.exec(time)
  if (!match) return 0
  const afternoon = match[3].toUpperCase() === 'P' ? 12 : 0
  return ((Number(match[1]) % 12) + afternoon) * 60 + Number(match[2])
}

/** Services whose name, together with the type's name, contains every word of the query. */
export const matchingServices = (type: ServiceType, query: string): Service[] => {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  return type.services.filter((service) => {
    const name = `${type.name} ${service.name}`.toLowerCase()
    return words.every((word) => name.includes(word))
  })
}

/** Turn per-service results into a list by time, then by service type. */
export const groupByTime = (checked: CheckedService[]): TimeGroup[] => {
  const groups = new Map<string, TimeGroup>()
  for (const { type, service, slots } of checked) {
    for (const slot of slots) {
      let group = groups.get(slot.time)
      if (!group) {
        group = { time: slot.time, types: [] }
        groups.set(slot.time, group)
      }
      let byType = group.types.find((entry) => entry.type === type)
      if (!byType) {
        byType = { type, services: [] }
        group.types.push(byType)
      }
      let byService = byType.services.find((entry) => entry.service === service)
      if (!byService) {
        byService = { service, slots: [] }
        byType.services.push(byService)
      }
      byService.slots.push(slot)
    }
  }
  return [...groups.values()].sort((a, b) => minutesOfDay(a.time) - minutesOfDay(b.time))
}
