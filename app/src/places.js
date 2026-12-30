import { useEffect, useState } from 'react'
import { searchPlaces } from './api.js'
import { remember } from './planLogic.js'
import { load, save, KEYS } from './storage.js'

const WAIT_MS = 350 // after the last letter, before the server is asked
export const MIN_LETTERS = 3

// Places by name, address or postcode, from the server: { list, waiting, failed }
export function usePlaces(text) {
  const [found, setFound] = useState({ q: '', list: [], failed: false })
  const ask = text.length >= MIN_LETTERS
  useEffect(() => {
    if (!ask) return
    let cancelled = false
    const timer = setTimeout(
      () =>
        searchPlaces(text).then(
          (r) => !cancelled && setFound({ q: text, list: r.results.map((p) => ({ name: p.name, detail: p.address, lat: p.lat, lng: p.lng })), failed: false }),
          () => !cancelled && setFound({ q: text, list: [], failed: true }),
        ),
      WAIT_MS,
    )
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [text, ask])
  // While the next answer is on its way the last one stays, so the list doesn't jump.
  return { list: ask ? found.list : [], waiting: ask && found.q !== text, failed: found.failed }
}

// The places someone went to before, on this phone only.
export function recentPlaces() {
  try {
    const list = JSON.parse(load(KEYS.places) ?? '[]')
    return Array.isArray(list) ? list.filter((p) => p?.name && p.lat && p.lng) : []
  } catch {
    return []
  }
}
export function rememberPlace(place) {
  const next = remember(recentPlaces(), place)
  save(KEYS.places, JSON.stringify(next))
  return next
}
