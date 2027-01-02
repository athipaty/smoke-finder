import { useEffect, useMemo, useState } from 'react'
import { accessOf, friendlyFirst } from '../../src/access.js'
import { asOnMap, filesOf, searchShops, wordsOf } from '../../src/shops.js'
import { searchPlaces } from './api.js'
import { metresBetween } from './format.js'
import { useI18n } from './i18n/index.jsx'
import { remember } from './planLogic.js'
import { load, save, KEYS } from './storage.js'

const WAIT_MS = 350 // after the last letter, before the server is asked
export const MIN_LETTERS = 3
const AMONG = 30 // the nearest shops, to find friendly ones in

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

// Shops and other places by name, found on the phone in small files
// (scripts/build-shops.js) by the first two letters: { list, waiting }
const files = new Map() // two letters -> its shops, or the promise of them
function shopFile(f) {
  if (!files.has(f))
    files.set(
      f,
      fetch(`/shops/${f}.json`)
        .then((res) => (res.ok && res.headers.get('content-type')?.includes('json') ? res.json() : []))
        .then(
          (list) => (files.set(f, list), list),
          () => (files.delete(f), []), // no signal: tried again at the next letter
        ),
    )
  return files.get(f)
}
// `access`: what is known for wheelchairs; then the friendly ones of the nearest come first.
export function useShops(typed, position, access = null) {
  const { t } = useI18n()
  const text = asOnMap(typed)
  const need = filesOf(text).slice(0, 4).join()
  const [ready, setReady] = useState({ need: '', shops: [] })
  useEffect(() => {
    if (!need) return
    let cancelled = false
    Promise.all(need.split(',').map(shopFile)).then((lists) => {
      if (cancelled) return
      const all = new Map(lists.flat().map((s) => [s.join('|'), s])) // one shop is in the file of each of its words
      setReady({ need, shops: [...all.values()] })
    })
    return () => {
      cancelled = true
    }
  }, [need])
  const list = useMemo(() => {
    if (!need) return []
    const metresTo = position && ((p) => metresBetween(position, p))
    const found = access
      ? friendlyFirst(searchShops(ready.shops, text, metresTo, AMONG).map((s) => ({ ...s, access: accessOf(access, s) }))).slice(0, 6)
      : searchShops(ready.shops, text, metresTo)
    return found.map((s) => (s.detail.startsWith('~') ? { ...s, detail: t('plan.nearStop', { place: s.detail.slice(1) }) } : s))
  }, [ready, need, text, position, t, access])
  return { list, waiting: Boolean(need) && ready.need !== need }
}

// Shops and what the server found, without the same one twice. A chain: the
// nearest shops first; otherwise buildings and streets come first.
export function shopsAndPlaces(shops, places) {
  const key = (name) => wordsOf(name).join('')
  const rest = places.filter((p) => !shops.some((s) => key(p.name).startsWith(key(s.name)) && metresBetween(s, p) < 120))
  const chain = shops.length > 1 && key(shops[0].name) === key(shops[1].name)
  return chain || !rest.length ? [...shops, ...rest] : [...rest.slice(0, 2), ...shops, ...rest.slice(2)]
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

// Home and work, on this phone only: { name, detail, lat, lng }, or null.
export const OWN = ['home', 'work']
export const ownPlaceUrl = (which) => `/place?set=${which}`
export function ownPlace(which) {
  try {
    const p = JSON.parse(load(KEYS[which]) ?? 'null')
    return p?.name && p.lat && p.lng ? p : null
  } catch {
    return null
  }
}
export const setOwnPlace = (which, place) => save(KEYS[which], JSON.stringify(place))
