import { useEffect, useState } from 'react'
import { decodePolyline } from '../../src/polyline.js'

// The way each bus takes along the roads, one small file per bus, made by
// scripts/build-bus-lines.js: { "55509>55209": "encoded line" }, stop to stop.
const kept = new Map() // bus number -> promise of its legs, while the app is open

const loadLines = (no) => {
  if (!kept.has(no)) {
    const legs = fetch(`/lines/${encodeURIComponent(no.toUpperCase())}.json`).then((r) => (r.ok ? r.json() : {}))
    kept.set(no, legs.catch(() => (kept.delete(no), {}))) // a bus without a file: straight lines
  }
  return kept.get(no)
}

export function useBusLines(no) {
  const [state, setState] = useState({ no: null, legs: {} })
  useEffect(() => {
    let cancelled = false
    loadLines(no).then((legs) => !cancelled && setState({ no, legs }))
    return () => {
      cancelled = true
    }
  }, [no])
  return state.no === no ? state.legs : {}
}

const point = (s) => [s.lat, s.lng]
// The line through these stops, and whether some of it is only straight from stop to stop.
export function lineThrough(stops, legs) {
  let straight = false
  const line = stops.slice(1).flatMap((s, i) => {
    const leg = legs[`${stops[i].code}>${s.code}`]
    if (!leg) straight = true
    return leg ? decodePolyline(leg) : [point(stops[i]), point(s)]
  })
  return { line: line.length ? line : stops.map(point), straight }
}
