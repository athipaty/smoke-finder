// Buses screen: the parts without network or React, so they can be tested.
import { metresBetween } from './format.js'

// ---- Stops ----
// `rows`: [[code, name, road, lat, lng]]
export const toStops = (rows) => rows.map(([code, name, road, lat, lng]) => ({ code, name, road, lat, lng, text: fold(`${name} ${road}`) }))
const fold = (s) => ` ${s.toLowerCase().replace(/[^a-z0-9]+/g, ' ')} `

export function stopsNear(stops, point, metres = 500, limit = 10) {
  return stops
    .map((s) => ({ ...s, distanceM: Math.round(metresBetween(point, s)) }))
    .filter((s) => s.distanceM <= metres)
    .sort((a, b) => a.distanceM - b.distanceM)
    .slice(0, limit)
}

// LTA shortens names ("Opp Orchard Stn/ION"), so full words people type are tried short too.
const SHORT = { station: 'stn', block: 'blk', opposite: 'opp', before: 'bef', after: 'aft', interchange: 'int', terminal: 'ter', road: 'rd', street: 'st', avenue: 'ave', drive: 'dr', centre: 'ctr', center: 'ctr', school: 'sch', building: 'bldg', park: 'pk', crescent: 'cres', bukit: 'bt', jalan: 'jln', lorong: 'lor', upper: 'upp', north: 'nth', south: 'sth', garden: 'gdn', gardens: 'gdns', hospital: 'hosp', community: 'cc', saint: 'st' }

// Stops by code or by words in the name and road; the nearest first when the
// position is known, otherwise matches in the name before those in the road.
export function searchStops(stops, query, point, limit = 12) {
  const words = fold(query).trim().split(' ').filter(Boolean)
  if (!words.length) return []
  const code = words.length === 1 && /^\d{2,5}$/.test(words[0]) ? words[0] : null
  const has = (text, w) => text.includes(` ${w}`) || (SHORT[w] && text.includes(` ${SHORT[w]} `))
  return stops
    .filter((s) => (code && s.code.startsWith(code)) || words.every((w) => has(s.text, w)))
    .map((s) => {
      const name = fold(s.name)
      return { ...s, distanceM: point ? Math.round(metresBetween(point, s)) : null, rank: (code && s.code.startsWith(code)) || words.every((w) => has(name, w)) ? 0 : 1 }
    })
    .sort((a, b) => a.rank - b.rank || (a.distanceM ?? 0) - (b.distanceM ?? 0))
    .slice(0, limit)
}

// ---- Which bus goes there ----
const WALK_M_PER_MIN = 70
const MIN_PER_STOP = 2 // riding, roughly: only used to compare ways, never shown
export const walkMs = (metres) => (metres / WALK_M_PER_MIN) * 60_000

// For each bus number the best place to get on and off, counting the walk at both
// ends. `from`, `to`: stops with distanceM. -> [{ no, end, from, to, stops, cost }]
export function bestRides(buses, from, to) {
  const start = new Map(from.map((s) => [s.code, s]))
  const goal = new Map(to.map((s) => [s.code, s]))
  const best = new Map()
  for (const { no, end, on, off } of buses) {
    for (const [a, i] of on) {
      for (const [b, j] of off) {
        if (j <= i || !start.has(a) || !goal.has(b)) continue
        const cost = (start.get(a).distanceM + goal.get(b).distanceM) / WALK_M_PER_MIN + (j - i) * MIN_PER_STOP
        if (!best.has(no) || cost < best.get(no).cost) best.set(no, { no, end, from: start.get(a), to: goal.get(b), stops: j - i, cost })
      }
    }
  }
  return [...best.values()].sort((a, b) => a.cost - b.cost)
}

// Minutes until you'd be there, from the first bus you can still walk to; Infinity without one.
export function arriveIn(ride, buses, nowMs) {
  const bus = buses.find((b) => msLeft(b, nowMs) >= walkMs(ride.from.distanceM))
  return bus ? msLeft(bus, nowMs) / 60_000 + ride.stops * MIN_PER_STOP + ride.to.distanceM / WALK_M_PER_MIN : Infinity
}

// LTA writes express buses both ways ("14e", "951E") and other letters big ("2A"):
// what to try, in order, for a number as someone typed it.
export function busNumbers(typed) {
  const big = typed.toUpperCase()
  return [...new Set([typed, big, big.replace(/E$/, 'e')])]
}

// ---- Times ----
export const msLeft = (bus, nowMs) => new Date(bus.at).getTime() - nowMs

// When a service's next bus comes; numbers with nothing coming go last. The time
// itself, not the minutes left, so rows only move when the times really change.
export const nextAt = (service) => (service?.buses?.length ? new Date(service.buses[0].at).getTime() : Infinity)
export const soonestFirst = (services) => [...services].sort((a, b) => (nextAt(a) === nextAt(b) ? 0 : nextAt(a) - nextAt(b)))

// Asks often only when a bus is close, and less and less while it fails. A
// little chance in it keeps many phones from asking at the same moment.
export function nextPollMs(services, nowMs, failures = 0, random = Math.random()) {
  const spread = 0.9 + random * 0.2
  if (failures) return Math.min(120_000, 15_000 * 2 ** (failures - 1)) * spread
  const soonest = Math.min(...services.flatMap((s) => s.buses.map((b) => msLeft(b, nowMs))).filter((ms) => ms > -30_000))
  return (soonest < 6 * 60_000 ? 20_000 : soonest < 15 * 60_000 ? 40_000 : 60_000) * spread
}

// A live time the bus can't make from where it is: over 80 km/h in a straight line.
const MAX_M_PER_MIN = 1350
export const doubtful = (bus, nowMs) => bus.live && bus.m > 1000 && bus.m / Math.max(1, msLeft(bus, nowMs) / 60_000) > MAX_M_PER_MIN

// ---- First and last buses ----
// Singapore's public holidays (buses run on Sunday times). Fixed dates every
// year; the others are listed per year: add 2028's when MOM announces them.
const FIXED_HOLIDAYS = ['01-01', '05-01', '08-09', '12-25']
const HOLIDAYS = ['2027-02-06', '2027-02-07', '2027-02-08', '2027-03-10', '2027-03-26', '2027-05-16', '2027-05-17', '2027-05-20', '2027-10-28']

const minutesOf = (t) => {
  const m = Number(t.slice(0, 2)) * 60 + Number(t.slice(2))
  return m < 240 ? m + 1440 : m // 00:15 belongs to the evening before
}

export const serviceDate = (nowMs) => new Date(nowMs + 4 * 3_600_000).toISOString().slice(0, 10)

// Which timetable applies (0 weekdays, 1 Saturday, 2 Sunday and holidays) and
// the minutes into that day. A service day runs from 4 am to 4 am.
export function serviceDay(nowMs) {
  const d = new Date(nowMs + 4 * 3_600_000) // Singapore time, 4 hours back
  const date = serviceDate(nowMs)
  const holiday = FIXED_HOLIDAYS.includes(date.slice(5)) || HOLIDAYS.includes(date)
  return { index: holiday || d.getUTCDay() === 0 ? 2 : d.getUTCDay() === 6 ? 1 : 0, minutes: d.getUTCHours() * 60 + d.getUTCMinutes() + 240 }
}

// { first, last, minsToLast, ended, notStarted } today, or null when it doesn't run.
export function serviceToday({ first, last }, nowMs) {
  const { index, minutes } = serviceDay(nowMs)
  const from = first?.[index]
  const to = last?.[index]
  if (!from || !to) return null
  const minsToLast = minutesOf(to) - minutes
  return { first: from, last: to, minsToLast, ended: minsToLast < 0, notStarted: minutes < minutesOf(from) }
}

// "2345" -> "11:45 pm"
export const clock = (t, lang = 'en') =>
  new Date(Date.UTC(2026, 0, 1, Number(t.slice(0, 2)) % 24, Number(t.slice(2)))).toLocaleTimeString(lang === 'th' ? 'th-TH' : `${lang}-SG`, { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' })
