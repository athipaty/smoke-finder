// Where a wheelchair can go, as OpenStreetMap's volunteers say. What they
// don't say is not known: never guessed from a neighbour or another branch.
import { stationKey } from './exits.js'
import { wordsOf } from './shops.js'

export const YES = 1
export const PARTLY = 2
export const NO = 3
const metresBetween = (a, b) => Math.hypot((a.lat - b.lat) * 110_574, (a.lng - b.lng) * 111_290) // in Singapore
const VALUES = { yes: YES, designated: YES, limited: PARTLY, no: NO }

const SAME_M = 15 // the same shop: another branch can be across the road
const SAME_BIG_M = 250 // malls, hospitals, parks: one of each name, and its middle is drawn differently on every map
const EXIT_M = 100 // an exit of this number on both lists
const EXIT_NO_NUMBER_M = 15
const BIG = { amenity: /^(hospital|library|community_centre|theatre|university|college|bus_station|arts_centre)$/, leisure: /^(park|garden|nature_reserve|stadium|sports_centre)$/, tourism: /^(attraction|museum|zoo|theme_park|hotel|gallery|aquarium)$/, shop: /^mall$/ }

export const placeKey = (name) => wordsOf(name).join('')
const round = (x) => Number(x.toFixed(5))

// OpenStreetMap elements and our exits -> the file the app loads:
// { places: [[key, lat, lng, access, big]], toilets: [[lat, lng, name]], exits: { station: { exit: access } } }
// Two answers for one place: the worse one counts.
export function packAccess(elements, exits) {
  const places = new Map()
  const toilets = []
  const known = {}
  const all = Object.entries(exits).flatMap(([station, list]) => list.map(([code, lat, lng]) => ({ station, code, lat, lng, twice: list.filter((e) => e[0] === code).length > 1 })))
  for (const el of elements) {
    const t = el.tags ?? {}
    const at = el.center ?? el
    if (!at.lat) continue
    const p = { lat: at.lat, lng: at.lon }
    const access = VALUES[t.wheelchair]
    if (t.railway === 'subway_entrance') {
      if (!access) continue
      const code = String(t.ref ?? '').replace(/exit/i, '').trim().toUpperCase()
      const near = all
        .map((e) => ({ ...e, m: metresBetween(e, p) }))
        .filter((e) => (code ? e.code === code && e.m < EXIT_M : e.m < EXIT_NO_NUMBER_M))
        .sort((a, b) => a.m - b.m)[0]
      // Two exits with one letter (an MRT and an LRT station): which one is meant can't be shown.
      if (near && !near.twice) (known[near.station] ??= {})[near.code] = Math.max(access, known[near.station][near.code] ?? 0)
      continue
    }
    const name = (/[a-z0-9]/i.test(t.name ?? '') ? t.name : (t['name:en'] ?? '')).trim()
    const open = !/^(no|private)$/.test(t.access ?? '')
    if (t.amenity === 'toilets') {
      if ((access === YES || t['toilets:wheelchair'] === 'yes') && access !== NO && t['toilets:wheelchair'] !== 'no' && open) toilets.push([round(p.lat), round(p.lng), ''])
      continue
    }
    if (t['toilets:wheelchair'] === 'yes' && name && open) toilets.push([round(p.lat), round(p.lng), name])
    const key = placeKey(name)
    if (!access || !key || t.highway || t.public_transport) continue
    const big = Object.entries(BIG).some(([k, values]) => values.test(t[k] ?? ''))
    const id = `${key}/${round(p.lat)}/${round(p.lng)}`
    places.set(id, [key, round(p.lat), round(p.lng), Math.max(access, places.get(id)?.[3] ?? 0), big ? 1 : 0])
  }
  return { places: [...places.values()].sort((a, b) => (a[0] < b[0] ? -1 : 1)), toilets, exits: known }
}

// The places by name, to look them up quickly.
export function indexAccess(raw) {
  const byKey = new Map()
  for (const [key, lat, lng, access, big] of raw.places) {
    if (!byKey.has(key)) byKey.set(key, [])
    byKey.get(key).push({ lat, lng, access, big })
  }
  return { byKey, toilets: raw.toilets.map(([lat, lng, name]) => ({ lat, lng, name })), exits: raw.exits }
}

// YES, PARTLY, NO or null for a place { name, lat, lng }.
export function accessOf(data, place) {
  const same = (data?.byKey.get(placeKey(place.name)) ?? []).filter((p) => metresBetween(p, place) < (p.big ? SAME_BIG_M : SAME_M))
  return same.length ? Math.max(...same.map((p) => p.access)) : null
}
export const exitAccess = (data, station, code) => data?.exits[stationKey(station)]?.[code] ?? null
// The exits of a station a wheelchair can use, as far as known.
export const friendlyExits = (data, station) =>
  Object.entries(data?.exits[stationKey(station)] ?? {}).filter(([, a]) => a === YES).map(([code]) => code).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))

// Friendly places first, then partly, not known, and not friendly; otherwise the order stays.
const RANK = { [YES]: 0, [PARTLY]: 1, [NO]: 3 }
export const friendlyFirst = (list) => [...list].sort((a, b) => (RANK[a.access] ?? 2) - (RANK[b.access] ?? 2))
