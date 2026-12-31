// MRT and LRT worked out on the phone from LTA's timetable: next trains, first
// and last trains, and trips. Pure functions; times are seconds into the
// service day, which runs past midnight (25:10 is ten past one that night).
import { serviceDate, serviceDay } from './busLogic.js'
import { metresBetween } from './format.js'

export const LINES = {
  NS: { name: 'North South Line', colour: '#d42e12', lta: 'NSL' },
  EW: { name: 'East West Line', colour: '#00823a', lta: 'EWL' },
  CG: { name: 'Changi Airport branch', colour: '#00823a', lta: 'CGL' },
  NE: { name: 'North East Line', colour: '#9900aa', lta: 'NEL' },
  CC: { name: 'Circle Line', colour: '#fa9e0d', dark: true, lta: 'CCL' },
  CE: { name: 'Circle Line', colour: '#fa9e0d', dark: true, lta: 'CEL' },
  DT: { name: 'Downtown Line', colour: '#005ec4', lta: 'DTL' },
  TE: { name: 'Thomson-East Coast Line', colour: '#8a4f1f', lta: 'TEL' },
  BP: { name: 'Bukit Panjang LRT', colour: '#5b6a62', lta: 'BPL' },
  SK: { name: 'Sengkang LRT', colour: '#5b6a62', lta: 'SLRT' },
  PG: { name: 'Punggol LRT', colour: '#5b6a62', lta: 'PLRT' },
}
const LETTERS = { SE: 'SK', SW: 'SK', ST: 'SK', PE: 'PG', PW: 'PG', PT: 'PG' }
// "EW13" -> "EW", "SW4" -> "SK"
export const lineOf = (code) => LETTERS[code.slice(0, 2)] ?? code.slice(0, 2)

const plain = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '')

// The server's packed timetable, ready for use.
export function toNetwork({ stations, services, patterns }) {
  const list = stations.map(([codes, name, lat, lng], i) => ({ i, codes: codes.split('/').sort((a, b) => a.localeCompare(b, 'en', { numeric: true })), name, lat, lng, text: plain(name) }))
  return {
    stations: list,
    byCode: new Map(list.flatMap((s) => s.codes.map((c) => [c, s]))),
    services,
    patterns: patterns.map(([line, head, stops, profiles, byService]) => ({
      line,
      head,
      stops,
      // Seconds after the start: when a train arrives at and leaves each stop.
      profiles: profiles.map((p) => {
        const arrive = []
        const leave = []
        for (let k = 0, at = 0; k < stops.length; k++) {
          arrive.push((at += p[2 * k]))
          leave.push((at += p[2 * k + 1]))
        }
        return { arrive, leave }
      }),
      byService: byService.map(([service, gaps, runs]) => {
        let at = 0
        const trips = []
        for (let r = 0, n = 0; r < runs.length; r += 2) for (let c = 0; c < runs[r + 1]; c++) trips.push([(at += gaps[n++]), runs[r]])
        return { service, trips }
      }),
    })),
  }
}

export function stationsNear(stations, point, limit = 3, metres = 2500) {
  return stations
    .map((s) => ({ ...s, distanceM: metresBetween(point, s) }))
    .filter((s) => s.distanceM <= metres)
    .sort((a, b) => a.distanceM - b.distanceM)
    .slice(0, limit)
}

// By name ("one north", "amk" is not a name) or code ("ew13").
export function searchStations(stations, query, limit = 8) {
  const q = plain(query.replace(/\b(mrt|lrt|station)\b/gi, ''))
  if (!q) return []
  const rank = (s) => (s.codes.some((c) => c.toLowerCase() === q) ? 0 : s.text.startsWith(q) ? 1 : (q.length > 2 && s.text.includes(q)) || s.codes.some((c) => c.toLowerCase().startsWith(q)) ? 2 : 9)
  return stations
    .map((s) => [rank(s), s])
    .filter(([r]) => r < 9)
    .sort((a, b) => a[0] - b[0] || a[1].name.localeCompare(b[1].name))
    .slice(0, limit)
    .map(([, s]) => s)
}

// ---- Which trains run ----
const DAY_MS = 86_400_000
// Today's trains; `offset` 1: tomorrow's, with the clock counted from its midnight.
export function railDay(net, nowMs, offset = 0) {
  const date = serviceDate(nowMs + offset * DAY_MS)
  const midnight = Date.parse(`${date}T00:00:00+08:00`)
  const { index } = serviceDay(midnight + DAY_MS / 2)
  const weekday = index === 2 ? 0 : new Date(`${date}T00:00:00Z`).getUTCDay()
  const day = date.replace(/-/g, '')
  const runs = new Set()
  net.services.forEach(([days, start, end, special], i) => {
    if (special[day] ? special[day] === 1 : days[weekday] === '1' && day >= start && day <= end) runs.add(i)
  })
  const trips = net.patterns.map((p) => {
    const parts = p.byService.filter((b) => runs.has(b.service))
    return parts.length === 1 ? parts[0].trips : parts.flatMap((b) => b.trips).sort((a, b) => a[0] - b[0])
  })
  return { trips, midnight, now: (nowMs - midnight) / 1000 }
}

// The Circle Line runs round and round. LTA cuts each round in pieces, but the
// train just goes on: the next piece starts there at that very time.
const isLoop = (p) => /^(anti-?)?clockwise$/i.test(p.head)
const SAME_TRAIN_S = 60
function goesOn(net, day, p, at) {
  const here = p.stops[p.stops.length - 1]
  for (let n = 0; n < net.patterns.length; n++) {
    const q = net.patterns[n]
    if (q.stops[0] !== here || q.head !== p.head || q.line !== p.line) continue
    const trip = day.trips[n].find(([start]) => start >= at - SAME_TRAIN_S && start <= at + SAME_TRAIN_S)
    if (trip) return { p: q, trip }
  }
  return null
}
// Where a train goes, for someone getting on at stop k. On a loop: the next
// station. A line that ends where it began: there the sign on the train says more.
function goesTo(net, p, k) {
  if (isLoop(p)) return `${net.stations[p.stops[k + 1]].name} (loop)`
  const last = p.stops[p.stops.length - 1]
  return p.stops[0] === last ? p.head || net.stations[last].name : net.stations[last].name
}

// Trains leaving a station, one group per platform (line and next station):
// [{ line, next, towards, times: [{ at, to }] }], all of the day in order.
export function departures(net, day, station) {
  const groups = new Map()
  net.patterns.forEach((p, n) => {
    const trips = day.trips[n]
    if (!trips.length) return
    p.stops.forEach((s, k) => {
      if (s !== station || k === p.stops.length - 1) return
      const key = `${p.line}/${p.stops[k + 1]}`
      if (!groups.has(key)) groups.set(key, { line: p.line, next: p.stops[k + 1], times: [] })
      const to = goesTo(net, p, k)
      const { times } = groups.get(key)
      for (const [start, profile] of trips) times.push({ at: start + p.profiles[profile].leave[k], to })
    })
  })
  return [...groups.values()].map((g) => {
    g.times.sort((a, b) => a.at - b.at)
    const count = new Map()
    for (const { to } of g.times) count.set(to, (count.get(to) ?? 0) + 1)
    return { ...g, towards: [...count].sort((a, b) => b[1] - a[1])[0][0] }
  }).sort((a, b) => a.line.localeCompare(b.line) || a.towards.localeCompare(b.towards))
}

// The next trains of a group: { times, tomorrow }. After the last one: those of the next morning.
export function nextTrains(group, now, tomorrowGroup, limit = 3) {
  const times = group.times.filter((x) => x.at >= now).slice(0, limit)
  if (times.length || !tomorrowGroup) return { times, tomorrow: false }
  return { times: tomorrowGroup.times.slice(0, 1).map((x) => ({ ...x, at: x.at + 86_400 })), tomorrow: true }
}

// When trains leave `from` that stop at `to` without changing, at `after` or
// later: seconds into the day, empty after the last one. On that line, or on any
// when it has none. Null when that isn't known: no train does it at all, or only
// around the loop, where late trains may go on under another name.
export function trainsBetween(net, day, line, from, to, after, limit = 3) {
  const found = []
  net.patterns.forEach((p, n) => {
    const k = p.stops.indexOf(from)
    if (k < 0 || !day.trips[n].length) return
    const off = p.stops.indexOf(to, k + 1)
    const end = p.stops.length - 1
    if (off < 0 && !isLoop(p)) return
    for (const [start, profile] of day.trips[n]) {
      const { leave, arrive } = p.profiles[profile]
      const at = start + leave[k]
      if (off >= 0) found.push({ at, ride: arrive[off] - leave[k], whole: true, line: lineOf(p.line) })
      else if (k < end) {
        const next = goesOn(net, day, p, start + arrive[end])
        const stop = next ? next.p.stops.indexOf(to) : -1
        if (stop > 0) found.push({ at, ride: next.trip[0] + next.p.profiles[next.trip[1]].arrive[stop] - at, line: lineOf(p.line) })
      }
    }
  })
  if (!found.length) return null
  const own = found.filter((x) => x.line === line)
  const list = own.length ? own : found
  // Around a loop a train the other way gets there too, much later.
  const quickest = Math.min(...list.map((x) => x.ride))
  const right = list.filter((x) => x.ride <= quickest * 1.4 + 240)
  const times = [...new Set(right.filter((x) => x.at >= after).map((x) => x.at))].sort((a, b) => a - b).slice(0, limit)
  return times.length || right.every((x) => x.whole) ? times : null
}

// ---- Trips ----
const CHANGE_S = 180 // from one platform to the other
const MAX_RIDES = 4
const CHANGE_COST_S = 240 // a change is worth this much more time on the train

// The first trip of a pattern leaving stop k at `at` or later.
function catchTrip(p, trips, k, at) {
  let lo = 0
  let hi = trips.length
  const longest = p.longest ?? (p.longest = p.stops.map((_, i) => Math.max(...p.profiles.map((x) => x.leave[i]))))
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (trips[mid][0] + longest[k] < at) lo = mid + 1
    else hi = mid
  }
  let best = null
  for (let i = lo; i < trips.length && i < lo + 12; i++) {
    const leaves = trips[i][0] + p.profiles[trips[i][1]].leave[k]
    if (leaves >= at && (!best || leaves < best.leaves)) best = { trip: trips[i], leaves }
  }
  return best
}

// Trips from one station to another leaving at `at` or later, best first:
// [{ rides: [{ line, to, from, off, stops, leave, arrive }], leave, arrive }].
// Round by round (one more train each time), keeping the earliest arrival.
export function planTrip(net, day, from, to, at) {
  if (from === to) return []
  const soonest = new Map([[from, at]])
  let reached = new Map([[from, { at, back: null }]])
  const found = []
  for (let round = 0; round < MAX_RIDES && reached.size; round++) {
    const next = new Map()
    net.patterns.forEach((p, n) => {
      const trips = day.trips[n]
      if (!trips.length) return
      let ride = null
      p.stops.forEach((s, k) => {
        if (ride) {
          const arrive = ride.trip[0] + p.profiles[ride.trip[1]].arrive[k]
          if (arrive < (soonest.get(s) ?? Infinity) && arrive < (soonest.get(to) ?? Infinity) && s !== from) {
            soonest.set(s, arrive)
            next.set(s, { at: arrive, back: { ...ride, p, off: k, arrive } })
          }
        }
        const here = reached.get(s)
        if (!here || k === p.stops.length - 1) return
        const stays = k === 0 && here.back && isLoop(p) && here.back.p.head === p.head && here.back.off === here.back.p.stops.length - 1
        const ready = here.at + (stays ? -SAME_TRAIN_S : round ? CHANGE_S : 0)
        const aboard = ride && ride.trip[0] + p.profiles[ride.trip[1]].leave[k]
        if (ride && aboard <= ready) return
        const got = catchTrip(p, trips, k, ready)
        if (got && (!ride || got.leaves < aboard)) ride = { trip: got.trip, on: k, leave: got.leaves, before: here.back }
      })
    })
    const end = next.get(to)
    if (end) found.push(end)
    reached = next
  }
  return found
    .map((end) => {
      const rides = []
      for (let b = end.back; b; b = b.before) {
        const ride = { line: b.p.line, to: goesTo(net, b.p, b.on), from: b.p.stops[b.on], off: b.p.stops[b.off], stops: b.p.stops.slice(b.on, b.off + 1), leave: b.leave, arrive: b.arrive }
        const next = rides[0]
        const same = next && isLoop(b.p) && next.loop === b.p.head && next.from === ride.off && next.leave - ride.arrive < CHANGE_S
        if (same) rides[0] = { ...ride, off: next.off, stops: [...ride.stops, ...next.stops.slice(1)], arrive: next.arrive, loop: next.loop }
        else rides.unshift(isLoop(b.p) ? { ...ride, loop: b.p.head } : ride)
      }
      return { rides, leave: rides[0].leave, arrive: end.at }
    })
    .sort((a, b) => a.arrive + a.rides.length * CHANGE_COST_S - (b.arrive + b.rides.length * CHANGE_COST_S))
    .slice(0, 2)
}

// ---- What LTA reports now ----
const LEVELS = ['l', 'm', 'h']
// The most crowded of a station's lines, or null when unknown.
export function crowdOf(station, crowd) {
  const levels = station.codes.map((c) => LEVELS.indexOf(crowd?.[c])).filter((n) => n >= 0)
  return levels.length ? LEVELS[Math.max(...levels)] : null
}
export const liftsAt = (station, lifts) => (lifts ?? []).filter(([code]) => code.split(/[^A-Z0-9]+/).some((c) => station.codes.includes(c))).map(([, where]) => where)
// Whether a line is among those LTA reports as disrupted ("NSL", "EWL").
export const disrupted = (line, trains) => !!trains?.disrupted && trains.lines.some((l) => l === LINES[line]?.lta || l === line)

// Seconds into the service day -> "0615", as clock() in busLogic.js wants it.
export const hhmm = (s) => `${String(Math.floor(s / 3600) % 24).padStart(2, '0')}${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}`
