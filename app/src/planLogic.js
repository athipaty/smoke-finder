// Trips from place to place, made exact with live bus times. Pure functions.
import { msLeft } from './busLogic.js'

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

export const samePlace = (a, b) => a?.name === b?.name && Math.abs(a.lat - b.lat) < 1e-4 && Math.abs(a.lng - b.lng) < 1e-4
// Places used before, the last one first.
export const remember = (places, place, max = 6) => [place, ...places.filter((p) => !samePlace(p, place))].slice(0, max)
