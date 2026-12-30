import { useEffect, useState } from 'react'
import { transport } from './api.js'
import { nextPollMs } from './busLogic.js'

const TICK_MS = 5_000 // how often the minutes are recounted
const FRESH_MS = 10_000 // coming back to the app sooner than this doesn't ask again

// Not set up on the server, or a server from before this screen existed.
export const notReady = (err) => err.body?.code === 'not_configured' || err.status === 404

// Live times for some stops while the app is on screen. A failed update keeps
// the last times, which count down and drop off; `ageS` says how old they are.
export function useArrivals(codes) {
  const [byStop, setByStop] = useState({}) // code -> { services, atMs } (server's clock)
  const [failed, setFailed] = useState(null) // null | 'failed' | 'notReady'
  const [offsetMs, setOffsetMs] = useState(0) // server clock minus phone clock
  const [, tick] = useState(0)
  const key = [...new Set(codes)].sort().join(',')

  useEffect(() => {
    if (!key) return
    let cancelled = false
    let timer = null
    let failures = 0
    let last = 0
    let busy = false
    const update = async () => {
      clearTimeout(timer)
      if (busy || cancelled || document.visibilityState === 'hidden') return // carries on when shown again
      busy = true
      let services = []
      let nowMs = Date.now()
      try {
        const { now, arrivals, ages = {} } = await transport.arrivals(key.split(','))
        if (cancelled) return
        nowMs = new Date(now).getTime()
        last = Date.now()
        const got = Object.entries(arrivals).filter(([, v]) => v)
        services = got.flatMap(([, v]) => v)
        failures = got.length === Object.keys(arrivals).length ? 0 : failures + 1
        setOffsetMs(nowMs - Date.now())
        setByStop((prev) => ({ ...prev, ...Object.fromEntries(got.map(([code, v]) => [code, { services: v, atMs: nowMs - (ages[code] ?? 0) * 1000 }])) }))
        setFailed(failures ? 'failed' : null)
      } catch (err) {
        if (cancelled) return
        failures++
        setFailed(notReady(err) ? 'notReady' : 'failed')
      } finally {
        busy = false
      }
      timer = setTimeout(update, nextPollMs(services, nowMs, failures))
    }
    const wake = () => {
      if (document.visibilityState === 'hidden') return clearTimeout(timer)
      tick((n) => n + 1)
      const wait = FRESH_MS - (Date.now() - last)
      if (wait > 0) {
        clearTimeout(timer)
        timer = setTimeout(update, wait)
      } else update()
    }
    update()
    const ticker = setInterval(() => document.visibilityState !== 'hidden' && tick((n) => n + 1), TICK_MS)
    document.addEventListener('visibilitychange', wake)
    window.addEventListener('online', update)
    return () => {
      cancelled = true
      clearTimeout(timer)
      clearInterval(ticker)
      document.removeEventListener('visibilitychange', wake)
      window.removeEventListener('online', update)
    }
  }, [key])

  const nowMs = Date.now() + offsetMs
  const ages = codes.map((c) => byStop[c]).filter(Boolean).map((s) => nowMs - s.atMs)
  return { byStop, failed, nowMs, ageS: ages.length ? Math.max(0, Math.round(Math.max(...ages) / 1000)) : null }
}
