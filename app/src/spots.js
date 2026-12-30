// The list of legal places near a point, shared by Nearby, the suggestion on
// the Check screen and the Buses screen.
import { featureText, hoursText, metresBetween, walkMinutes } from './format.js'
import { load, save, KEYS } from './storage.js'

export const ROUTED = 5 // the nearest spots get real walking times (F2), the rest an estimate
export const spotKey = (s) => `${s.lat.toFixed(6)},${s.lng.toFixed(6)}`

// Feature filters. A spot passes if it's known to have the feature; NEA areas
// (equipment unknown, and in Orchard the only legal places) always pass.
export const NEEDS = [
  { key: 'hasAshtray', label: 'add.f.ashtray' },
  { key: 'hasSeating', label: 'add.f.seats' },
]
export const meetsNeeds = (s, needs) => s.kind === 'dsa' || needs.every((key) => s[key] === true)
export function loadNeeds() {
  try {
    const saved = JSON.parse(load(KEYS.needs) ?? '[]')
    return NEEDS.map((n) => n.key).filter((key) => saved.includes(key))
  } catch {
    return []
  }
}

// Real walking times replace the estimate, and the list is sorted by them.
export function withRoutes(spots, routes) {
  if (!routes) return spots
  return spots
    .map((s) => {
      const r = routes[spotKey(s)]
      return r ? { ...s, walkMin: r.minutes, routeM: r.metres, routed: true } : s
    })
    .sort((a, b) => a.walkMin - b.walkMin || a.distanceM - b.distanceM)
}

function communityStatus(s, t) {
  if (s.approximate) return t('status.approx')
  if (s.stale) return t('status.stale')
  return s.status === 'verified' ? t('status.verified') : t('status.unverified')
}

export function subtitle(s, t) {
  if (s.kind === 'open') return t('spot.openSubtitle')
  const busy = s.busyNow > 0 ? t('busy.short', { n: s.busyNow }) : null
  if (s.kind === 'dsa') return [busy, t('spot.neaArea'), s.description].filter(Boolean).join(' · ')
  return [busy, communityStatus(s, t), featureText(s, t), hoursText(s, t)].filter(Boolean).join(' · ')
}

// All three kinds in one list, nearest first. Open areas are by definition
// uncovered (anything under a roof is amber), so they count as unsheltered.
export function toSpots(nearby) {
  const open = nearby.open.map((s, i) => ({ ...s, kind: 'open', id: `open-${i}`, sheltered: false }))
  const dsas = nearby.dsas.map((d) => ({ ...d, kind: 'dsa', id: `dsa-${d.neaId}`, sheltered: null })) // shelter unknown
  const community = (nearby.community ?? []).map((c) => ({ ...c, kind: 'community' }))
  return [...open, ...dsas, ...community].sort((a, b) => a.distanceM - b.distanceM)
}

// Last good Nearby results, kept on the phone for when there's no signal.
const MAX_SAVED_DAYS = 7
export function saveNearby(nearby) {
  save(KEYS.lastNearby, JSON.stringify({ at: Date.now(), nearby: { ...nearby, weather: null } }))
}
export function savedNearby(you) {
  try {
    const { at, nearby } = JSON.parse(load(KEYS.lastNearby))
    if (Date.now() - at > MAX_SAVED_DAYS * 86_400_000) return null
    // Distances were from where the user was then; work them out again.
    // Who was there then says nothing about now, so drop the busy counts.
    const fromYou = (s) => {
      const distanceM = Math.round(metresBetween(you, s))
      return { ...s, distanceM, walkMin: walkMinutes(distanceM), busyNow: 0 }
    }
    return {
      at,
      nearby: { ...nearby, open: nearby.open.map(fromYou), dsas: nearby.dsas.map(fromYou), community: (nearby.community ?? []).map(fromYou) },
    }
  } catch {
    return null
  }
}

// The filters chosen on Nearby. In rain, hide only spots known to be uncovered.
// NEA areas (shelter unknown) stay: in Orchard they're the only legal places at all.
export const matchesFilters = (s, { shelteredOnly, needs }) => (!shelteredOnly || s.sheltered !== false) && meetsNeeds(s, needs)

// null = follow the weather; true/false = the user's own choice
export function loadShelteredChoice() {
  const saved = load(KEYS.shelteredOnly)
  return saved === null ? null : saved === '1'
}

// The one spot to suggest from a list sorted nearest first. The user's filters
// count, unless nothing passes them. Community spots that may be out of date or
// only roughly placed are left to the Nearby list, where people can compare.
export function bestSpot(spots, filters) {
  const sound = spots.filter((s) => !s.stale && !s.approximate)
  return sound.find((s) => matchesFilters(s, filters)) ?? sound[0] ?? null
}

// Smoking is banned at bus stops and within 5 m of them, and the map data misses
// some stops. LTA's list has them all, as one point each, so allow for the
// length of the shelter too. `stops` are the ones nearest the point that the
// spots' distances are measured from; null (couldn't be loaded) changes nothing.
const STOP_CLEAR_M = 20
const STOPS_LIMIT = 10 // the server lists at most this many; beyond the last, we don't know
export function awayFromStops(spots, stops) {
  if (!stops) return spots
  const knownM = stops.length < STOPS_LIMIT ? Infinity : stops[stops.length - 1].distanceM - STOP_CLEAR_M
  return spots.filter((s) => s.kind !== 'open' || (s.distanceM <= knownM && stops.every((b) => metresBetween(s, b) > STOP_CLEAR_M)))
}
