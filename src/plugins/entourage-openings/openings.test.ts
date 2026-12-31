import { describe, expect, it } from 'vitest'
import {
  addDays,
  groupByTime,
  matchingServices,
  minutesOfDay,
  parseDelta,
  parseShownDate,
  parseSlot,
  toSiteDate,
  type ServiceType,
  type Slot,
} from './openings'

const nails: ServiceType = {
  id: 'T1',
  name: 'Nail Services',
  services: [
    { id: 'S1', name: 'GEL PEDICURE' },
    { id: 'S2', name: 'SPA MANICURE' },
  ],
}
const hair: ServiceType = { id: 'T2', name: 'Haircut / Trim', services: [{ id: 'S3', name: 'BANG TRIM' }] }

const slot = (text: string): Slot => {
  const parsed = parseSlot(text)
  if (!parsed) throw new Error(`Not a slot: ${text}`)
  return parsed
}

describe('parseDelta', () => {
  it('reads each part, including content that contains the separator', () => {
    expect(parseDelta('1|#||4|7|updatePanel|Panel1|a|b|c|d|3|hiddenField|__VIEWSTATE|xyz|')).toEqual([
      { type: '#', id: '', content: '4' },
      { type: 'updatePanel', id: 'Panel1', content: 'a|b|c|d' },
      { type: 'hiddenField', id: '__VIEWSTATE', content: 'xyz' },
    ])
  })

  it('returns nothing for an ordinary HTML page', () => {
    expect(parseDelta('<!DOCTYPE html><html></html>')).toEqual([])
    expect(parseDelta('<p>a|b|c|d</p>')).toEqual([])
  })
})

describe('dates', () => {
  it('formats a date for the site', () => {
    expect(toSiteDate('2027-01-07')).toBe('January 07, 2027')
  })

  it('reads the date the site shows', () => {
    expect(parseShownDate('Thursday Jan 07, 2027')).toBe('2027-01-07')
    expect(parseShownDate('')).toBeNull()
  })

  it('crosses month and year ends', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28')
  })
})

describe('parseSlot', () => {
  it('splits the time from the stylist', () => {
    expect(parseSlot(' 6:00 PM with Hayden G ')).toEqual({
      text: '6:00 PM with Hayden G',
      time: '6:00 PM',
      who: 'Hayden G',
    })
    expect(parseSlot('9:30 AM')?.who).toBe('')
  })

  it('collapses extra whitespace', () => {
    expect(parseSlot('6:00 PM  with\n Hayden G')?.text).toBe('6:00 PM with Hayden G')
  })

  it('ignores other options', () => {
    expect(parseSlot('No times available')).toBeNull()
  })
})

describe('minutesOfDay', () => {
  it.each([
    ['12:00 AM', 0],
    ['9:30 AM', 570],
    ['12:30 PM', 750],
    ['6:00 PM', 1080],
  ])('reads %s', (time, minutes) => {
    expect(minutesOfDay(time)).toBe(minutes)
  })
})

describe('matchingServices', () => {
  const names = (query: string) => matchingServices(nails, query).map((service) => service.name)

  it('matches service and type names, ignoring case', () => {
    expect(names('pedi')).toEqual(['GEL PEDICURE'])
    expect(names('nail')).toEqual(['GEL PEDICURE', 'SPA MANICURE'])
  })

  it('needs every word to match', () => {
    expect(names('nail spa')).toEqual(['SPA MANICURE'])
    expect(names('gel spa')).toEqual([])
  })

  it('matches everything when empty', () => {
    expect(names('  ')).toHaveLength(2)
  })
})

describe('groupByTime', () => {
  it('sorts by time and lists each service once per time', () => {
    const groups = groupByTime([
      {
        type: nails,
        service: nails.services[0],
        slots: ['6:00 PM with A', '6:00 PM with B', '10:00 AM with A'].map(slot),
      },
      { type: hair, service: hair.services[0], slots: ['6:00 PM with C'].map(slot) },
    ])

    expect(groups.map((group) => group.time)).toEqual(['10:00 AM', '6:00 PM'])
    expect(groups[1].types.map((entry) => entry.type.name)).toEqual(['Nail Services', 'Haircut / Trim'])
    expect(groups[1].types[0].services).toHaveLength(1)
    expect(groups[1].types[0].services[0].slots.map((s) => s.who)).toEqual(['A', 'B'])
  })
})
