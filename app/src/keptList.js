// A big list kept on the phone (Cache Storage), so it's there at once and
// without signal; an old one is renewed in the background.
const CACHE = 'bus-stops-v1'

export function keptList({ key, freshMs, get, ready }) {
  let list = null
  let loading = null

  async function readKept() {
    try {
      const hit = await (await caches.open(CACHE)).match(key)
      return hit ? { at: Number(hit.headers.get('x-at')), list: ready(await hit.json()) } : null
    } catch {
      return null // no Cache Storage (private mode), or not readable: fetched again
    }
  }
  async function renew() {
    const raw = await get()
    list = ready(raw)
    globalThis.caches
      ?.open(CACHE)
      .then((c) => c.put(key, new Response(JSON.stringify(raw), { headers: { 'content-type': 'application/json', 'x-at': String(Date.now()) } })))
      .catch(() => {})
    return list
  }
  return () => {
    if (list) return Promise.resolve(list)
    return (loading ??= readKept()
      .then((kept) => {
        if (!kept?.list) return renew()
        list = kept.list
        if (Date.now() - kept.at > freshMs) renew().catch(() => {})
        return list
      })
      .finally(() => {
        loading = null
      }))
  }
}
