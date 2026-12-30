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

// ---- Times ----
export const msLeft = (bus, nowMs) => new Date(bus.at).getTime() - nowMs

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
