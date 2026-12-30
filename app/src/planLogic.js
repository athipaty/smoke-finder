// Trips from place to place, made exact with live bus times. Pure functions.
import { msLeft } from './busLogic.js'
import { lineOf, trainsBetween } from './railLogic.js'

const BOARD_MARGIN_MS = 30_000 // to be at the stop a little before the bus
const SHOWN = 3

export const firstRide = (trip) => trip.legs.find((l) => l.mode !== 'walk')
// Changes from one bus or train to another.
export const changes = (trip) => Math.max(0, trip.legs.filter((l) => l.mode !== 'walk').length - 1)

// The trips with the wait for the first bus as it really is, the first to
// arrive on top: [{ ...trip, arrive, bus }]. `bus`: the one to catch, null when
// none is coming in time, undefined when that isn't known (yet).
export function liveTrips(trips, byStop, nowMs) {
  return trips
    .map((trip) => {
      const ride = firstRide(trip)
      const walkMs = ride ? trip.legs.slice(0, trip.legs.indexOf(ride)).reduce((sum, l) => sum + (l.end - l.start), 0) : 0
      const planned = { ...trip, walkMs, arrive: Math.max(trip.end, nowMs + (trip.end - trip.start)) }
      const times = ride?.mode === 'bus' && byStop[ride.from.code]
      if (!times) return planned
      const same = times.services.filter((s) => s.no.toUpperCase() === ride.no.toUpperCase())
      const buses = same.flatMap((s) => s.buses)
      if (!buses.length) return { ...planned, bus: null }
      const bus = buses.filter((b) => msLeft(b, nowMs) >= walkMs + (walkMs ? BOARD_MARGIN_MS : 0)).sort((a, b) => msLeft(a, nowMs) - msLeft(b, nowMs))[0]
      // The buses LTA names all leave too early: the next is one it doesn't show yet.
      if (!bus) return planned
      return { ...planned, bus, arrive: nowMs + msLeft(bus, nowMs) + (trip.end - ride.start) }
    })
    .sort((a, b) => (a.bus === null) - (b.bus === null) || a.arrive - b.arrive)
    .slice(0, SHOWN)
}

// The next buses or trains of each ride that you can still catch, by the time
// you get to its stop: one list of { at, live } per leg, null for a walk.
// `rail`: { net, day, midnight }, or null while the timetable isn't there.
export function nextRides(trip, byStop, rail, nowMs) {
  const late = trip.arrive - trip.end // how much later than planned everything is
  return trip.legs.map((leg, i) => {
    if (leg.mode === 'walk') return null
    const first = trip.legs.slice(0, i).every((l) => l.mode === 'walk')
    const ready = first ? nowMs + (trip.walkMs ?? 0) : trip.legs[i - 1].end + late
    if (leg.mode === 'bus') {
      const services = (byStop[leg.from.code]?.services ?? []).filter((s) => s.no.toUpperCase() === leg.no.toUpperCase())
      return services.flatMap((s) => s.buses).map((b) => ({ at: new Date(b.at).getTime(), live: b.live })).filter((b) => b.at >= ready).sort((a, b) => a.at - b.at).slice(0, 3)
    }
    const [from, to] = [leg.from, leg.to].map((p) => rail?.net.byCode.get(p.code))
    if (!from || !to) return []
    return trainsBetween(rail.net, rail.day, lineOf(leg.no), from.i, to.i, (ready - rail.midnight) / 1000).map((s) => ({ at: rail.midnight + s * 1000, live: false }))
  })
}

export const samePlace = (a, b) => a?.name === b?.name && Math.abs(a.lat - b.lat) < 1e-4 && Math.abs(a.lng - b.lng) < 1e-4
// Places used before, the last one first.
export const remember = (places, place, max = 6) => [place, ...places.filter((p) => !samePlace(p, place))].slice(0, max)

const letters = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
// Places with a word that starts with what was typed: at once, before the server answers.
export function suggest(places, typed, max = 3) {
  const q = letters(typed)
  if (!q) return []
  const at = (p) => ` ${letters(p.name)}`.indexOf(` ${q}`)
  return places.filter((p) => at(p) >= 0).sort((a, b) => at(a) - at(b)).slice(0, max)
}
// One place, once: the same spot under nearly the same name comes from several lists.
export function onlyOnce(places) {
  const kept = []
  for (const p of places) if (!kept.some((k) => letters(k.name) === letters(p.name) && Math.abs(k.lat - p.lat) < 0.003 && Math.abs(k.lng - p.lng) < 0.003)) kept.push(p)
  return kept
}
