import { transport } from './api.js'
import { toStops } from './busLogic.js'

// Every bus stop in Singapore, kept on the phone: nearby stops and search then
// need no server at all, also without signal.
const CACHE = 'bus-stops-v1'
const KEY = '/bus-stops'
const FRESH_MS = 3 * 86_400_000

let list = null
let loading = null

async function readKept() {
  try {
    const hit = await (await caches.open(CACHE)).match(KEY)
    return hit ? { at: Number(hit.headers.get('x-at')), rows: await hit.json() } : null
  } catch {
    return null // no Cache Storage (private mode): fetched again next time
  }
}

async function fetchStops() {
  const rows = await transport.stopList()
  if (!Array.isArray(rows) || !rows.length) throw new Error('Empty bus stop list')
  list = toStops(rows)
  caches
    ?.open(CACHE)
    .then((c) => c.put(KEY, new Response(JSON.stringify(rows), { headers: { 'content-type': 'application/json', 'x-at': String(Date.now()) } })))
    .catch(() => {})
  return list
}

// The list, from the phone when it's there; an old one is renewed in the background.
export function loadStops() {
  if (list) return Promise.resolve(list)
  return (loading ??= readKept()
    .then((kept) => {
      if (!kept?.rows?.length) return fetchStops()
      list = toStops(kept.rows)
      if (Date.now() - kept.at > FRESH_MS) fetchStops().catch(() => {})
      return list
    })
    .finally(() => {
      loading = null
    }))
}
