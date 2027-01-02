// Which station exit to use. No screen code, so the tests run without React.
import { stationKey } from '../../src/exits.js'
import { metresBetween } from './format.js'

const SAME_STATION_M = 1000

// The exits of a station: [{ code, lat, lng }], empty when not known.
export const exitsOf = (exits, station) =>
  (exits?.[stationKey(station?.name)] ?? []).map(([code, lat, lng]) => ({ code, lat, lng })).filter((e) => metresBetween(e, station) < SAME_STATION_M)

// The exit nearest to a place, or null. `friendly`: the codes of a station's exits to choose from, if it has any.
export function nearestExit(exits, station, place, friendly) {
  let best = null
  const all = exitsOf(exits, station)
  const good = friendly ? all.filter((e) => friendly(station.name).includes(e.code)) : []
  for (const e of good.length ? good : all) {
    const m = metresBetween(e, place)
    if (!best || m < best.m) best = { ...e, m }
  }
  return best
}

// For every leg of a trip: the exit to use on that walk, { way: 'in' | 'out', code, lat, lng },
// or null. Changing trains needs none.
export function tripExits(exits, trip, from, to, friendly) {
  return trip.legs.map((leg, i) => {
    if (leg.mode !== 'walk') return null
    const [before, after] = [trip.legs[i - 1], trip.legs[i + 1]]
    if ((before?.mode === 'rail') === (after?.mode === 'rail')) return null
    const out = before?.mode === 'rail'
    const exit = out ? nearestExit(exits, before.to, after?.from ?? to, friendly) : nearestExit(exits, after.from, before?.to ?? from, friendly)
    return exit && { ...exit, way: out ? 'out' : 'in', station: (out ? before.to : after.from).name }
  })
}
