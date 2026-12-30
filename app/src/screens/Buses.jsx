import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { fetchNearby, transport } from '../api.js'
import { distanceText, metresBetween, spotTitle } from '../format.js'
import { useGeo } from '../geo.jsx'
import Icon from '../components/Icon.jsx'
import { useI18n } from '../i18n/index.jsx'
import SpotBadge from '../components/SpotBadge.jsx'
import { awayFromStops, bestSpot, loadNeeds, loadShelteredChoice, toSpots } from '../spots.js'
import { load, save, KEYS } from '../storage.js'

const POLL_MS = 30_000
const TICK_MS = 10_000 // how often the minutes are recounted
const MAX_OPEN = 5 // the server answers for up to 5 stops at once
const MAX_SAVED = 10
const SLOW_MS = 3000
const GONE_MS = 30_000 // a bus stays listed this long after its time

// Not set up on the server, or a server from before this screen existed.
const notReady = (err) => err.body?.code === 'not_configured' || err.status === 404

function readSaved() {
  try {
    const list = JSON.parse(load(KEYS.busStops) ?? '[]')
    return Array.isArray(list) ? list : []
  } catch {
    return []
  }
}

// Live times for the open stops, asked for again every 30 s while the app is
// on screen. A failed update keeps the last times, which count down and drop off.
function useArrivals(codes) {
  const [byStop, setByStop] = useState({}) // code -> services
  const [failed, setFailed] = useState(null) // null | 'failed' | 'notReady'
  const [offsetMs, setOffsetMs] = useState(0) // server clock minus phone clock
  const [, tick] = useState(0)
  const key = codes.join(',')

  useEffect(() => {
    if (!key) return
    let cancelled = false
    const update = () => {
      if (document.visibilityState === 'hidden') return
      transport
        .arrivals(key.split(','))
        .then(({ now, arrivals }) => {
          if (cancelled) return
          setOffsetMs(new Date(now).getTime() - Date.now())
          setByStop((prev) => ({ ...prev, ...Object.fromEntries(Object.entries(arrivals).filter(([, v]) => v)) }))
          setFailed(Object.values(arrivals).some((v) => !v) ? 'failed' : null)
        })
        .catch((err) => !cancelled && setFailed(notReady(err) ? 'notReady' : 'failed'))
    }
    update()
    const poll = setInterval(update, POLL_MS)
    const ticker = setInterval(() => tick((n) => n + 1), TICK_MS)
    document.addEventListener('visibilitychange', update)
    return () => {
      cancelled = true
      clearInterval(poll)
      clearInterval(ticker)
      document.removeEventListener('visibilitychange', update)
    }
  }, [key])

  return { byStop, failed, nowMs: Date.now() + offsetMs }
}

// How full: one to three filled bars, a colour and a word.
const LOADS = {
  SEA: { bars: 1, colour: 'text-go dark:text-go-dark' },
  SDA: { bars: 2, colour: 'text-maybe dark:text-maybe-dark' },
  LSD: { bars: 3, colour: 'text-stop dark:text-stop-dark' },
}
function Load({ load }) {
  const { t } = useI18n()
  const { bars, colour } = LOADS[load]
  return (
    <span className={`flex items-center gap-1.5 text-sm font-bold ${colour}`}>
      <span className="flex items-end gap-0.5" aria-hidden="true">
        {[1, 2, 3].map((n) => (
          <span key={n} className={`w-1 rounded-full bg-current ${n > bars ? 'opacity-25' : ''}`} style={{ height: 4 + n * 3 }} />
        ))}
      </span>
      {t(`bus.load.${load}`)}
    </span>
  )
}

function Services({ services, nowMs }) {
  const { t } = useI18n()
  const minutes = (bus) => Math.floor((new Date(bus.at).getTime() - nowMs) / 60_000)
  const label = (bus) => (minutes(bus) < 1 ? t('bus.now') : `${bus.live ? '' : '~'}${t('common.min', { n: minutes(bus) })}`)
  const coming = services
    .map((s) => ({ ...s, buses: s.buses.filter((b) => new Date(b.at).getTime() > nowMs - GONE_MS) }))
    .filter((s) => s.buses.length)

  if (!coming.length) return <p className="muted px-4 pb-4 text-sm font-semibold">{t('bus.none')}</p>
  return (
    <ul className="px-4">
      {coming.map(({ no, buses: [next, ...later] }) => (
        <li key={no} className="flex items-center gap-3 border-t border-stone-100 py-2.5 dark:border-stone-800">
          <span className="flex h-11 w-[4.25rem] shrink-0 items-center justify-center rounded-2xl bg-go text-lg font-black tabular-nums text-white dark:bg-go-deep dark:text-go-dark">{no}</span>
          <span className="min-w-0 flex-1">
            {LOADS[next.load] && <Load load={next.load} />}
            {later.length > 0 && <span className="muted block text-sm font-semibold tabular-nums">{later.map(label).join(' · ')}</span>}
          </span>
          <span className={`shrink-0 text-right text-xl font-black tabular-nums ${minutes(next) < 2 ? 'text-go dark:text-go-dark' : ''}`}>{label(next)}</span>
        </li>
      ))}
    </ul>
  )
}

// The nearest legal place to a stop, looked up once per stop while the app is open.
const spotLookups = new Map() // stop code -> Promise<spot | null>
function nearestSpotTo(stop) {
  if (!spotLookups.has(stop.code)) {
    const stopsAround = transport.stops(stop).then((r) => r.stops) // no stop list, no suggestion
    const lookup = Promise.all([fetchNearby(stop), stopsAround]).then(([nearby, stops]) =>
      bestSpot(awayFromStops(toSpots(nearby), stops), { shelteredOnly: loadShelteredChoice() ?? Boolean(nearby.weather?.raining), needs: loadNeeds() }),
    )
    lookup.catch(() => spotLookups.delete(stop.code)) // try again next time
    spotLookups.set(stop.code, lookup)
  }
  return spotLookups.get(stop.code)
}

function StopSpot({ stop }) {
  const { t } = useI18n()
  const [spot, setSpot] = useState(null)
  useEffect(() => {
    let cancelled = false
    nearestSpotTo(stop).then(
      (s) => !cancelled && setSpot(s),
      () => {}, // an extra: leave it out
    )
    return () => {
      cancelled = true
    }
  }, [stop.code]) // a stop never moves; the object is new on every render

  return (
    <div className="mx-3 mb-3 mt-1 rounded-2xl bg-stone-100 p-3 text-sm dark:bg-stone-800">
      {spot && (
        <Link to="/spot" state={{ spot, from: { lat: stop.lat, lng: stop.lng } }} className="mb-2 flex items-center gap-3 active:opacity-70">
          <SpotBadge kind={spot.kind} className="h-9 w-9" />
          <span className="min-w-0 flex-1">
            <span className="muted block text-xs font-bold">{t('nearest.title')}</span>
            <span className="block truncate font-extrabold">{spotTitle(spot, t)}</span>
          </span>
          <span className="flex shrink-0 items-center gap-1 font-extrabold">
            <Icon name="walk" />
            {t('common.approxMin', { n: spot.walkMin })}
            <Icon name="next" className="h-4 w-4 text-stone-400" />
          </span>
        </Link>
      )}
      <p className="muted text-xs font-semibold">🚭 {t('bus.rule')}</p>
    </div>
  )
}

function StopCard({ stop, open, onToggle, saved, onSave, services, failed, nowMs }) {
  const { t } = useI18n()
  return (
    <li className="card overflow-hidden">
      <div className="flex items-center">
        <button type="button" onClick={onToggle} aria-expanded={open} className="flex min-w-0 flex-1 items-center gap-3 py-3.5 pl-4 text-left active:opacity-70">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300">
            <Icon name="bus" className="h-6 w-6" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-extrabold leading-snug">{stop.name}</span>
            <span className="muted block text-sm font-semibold leading-snug">
              {stop.distanceM != null && `${distanceText(stop.distanceM)} · `}
              {stop.road} · {stop.code}
            </span>
          </span>
          <Icon name="down" className={`h-5 w-5 text-stone-400 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
        <button
          type="button"
          onClick={onSave}
          aria-pressed={saved}
          aria-label={t('bus.saveStop', { name: stop.name })}
          className={`flex h-14 w-14 shrink-0 items-center justify-center ${saved ? 'text-maybe dark:text-maybe-dark' : 'text-stone-500 dark:text-stone-400'}`}
        >
          <Icon name="star" filled={saved} className="h-6 w-6" />
        </button>
      </div>
      {open && (
        <>
          {services ? (
            <Services services={services} nowMs={nowMs} />
          ) : (
            !failed && (
              <p className="muted px-4 pb-4 text-sm font-semibold" role="status">
                {t('bus.loading')}
              </p>
            )
          )}
          {failed && (
            <p className="px-4 py-3 text-sm font-semibold text-stop dark:text-stop-dark" role="status">
              {t(`bus.${failed}`)}
            </p>
          )}
          <StopSpot stop={stop} />
        </>
      )}
    </li>
  )
}

export default function Buses() {
  const { geo, locate } = useGeo()
  const { t } = useI18n()
  const [near, setNear] = useState({ status: 'idle', stops: [], radiusM: 0 })
  const [slow, setSlow] = useState(false)
  const [saved, setSaved] = useState(readSaved)
  const [trains, setTrains] = useState(null)
  const [chosen, setChosen] = useState(null) // open stop codes; null = the first stop

  useEffect(() => {
    if (geo.status === 'idle') locate()
  }, [geo.status, locate])

  useEffect(() => {
    if (!geo.coords) return
    let cancelled = false
    setNear((n) => ({ ...n, status: 'loading' }))
    setSlow(false)
    const timer = setTimeout(() => setSlow(true), SLOW_MS)
    transport
      .stops(geo.coords)
      .then(({ stops, searchRadiusM }) => !cancelled && setNear({ status: 'done', stops, radiusM: searchRadiusM }))
      .catch((err) => !cancelled && setNear({ status: notReady(err) ? 'notReady' : 'failed', stops: [], radiusM: 0 }))
      .finally(() => clearTimeout(timer))
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [geo.coords, geo.at])

  useEffect(() => {
    let cancelled = false
    transport.trains().then(
      (r) => !cancelled && setTrains(r),
      () => {}, // unknown: say nothing rather than "all normal"
    )
    return () => {
      cancelled = true
    }
  }, [geo.at])

  const isSaved = (stop) => saved.some((s) => s.code === stop.code)
  const toggleSaved = useCallback(({ code, name, road, lat, lng }) => {
    setSaved((prev) => {
      const next = prev.some((s) => s.code === code) ? prev.filter((s) => s.code !== code) : [{ code, name, road, lat, lng }, ...prev].slice(0, MAX_SAVED)
      save(KEYS.busStops, JSON.stringify(next))
      return next
    })
  }, [])

  const savedStops = saved
    .map((s) => ({ ...s, distanceM: geo.coords ? Math.round(metresBetween(geo.coords, s)) : null }))
    .sort((a, b) => (a.distanceM ?? 0) - (b.distanceM ?? 0))
  const nearStops = near.stops.filter((s) => !isSaved(s))
  const all = [...savedStops, ...nearStops]

  // Opens the first stop by itself, once the list is settled.
  const settled = near.status !== 'loading' && geo.status !== 'locating'
  const open = chosen ?? (settled && all.length ? [all[0].code] : [])
  const shown = open.filter((code) => all.some((s) => s.code === code))
  const toggle = (code) => setChosen(open.includes(code) ? open.filter((c) => c !== code) : [...open, code].slice(-MAX_OPEN))
  const { byStop, failed, nowMs } = useArrivals(shown)

  const busy = geo.status === 'locating' || near.status === 'loading'
  const list = (stops) => (
    <ul className="mt-2 space-y-3">
      {stops.map((s) => (
        <StopCard
          key={s.code}
          stop={s}
          open={open.includes(s.code)}
          onToggle={() => toggle(s.code)}
          saved={isSaved(s)}
          onSave={() => {
            setChosen(open) // saving moves the card; keep the same ones open
            toggleSaved(s)
          }}
          services={byStop[s.code]}
          failed={failed}
          nowMs={nowMs}
        />
      ))}
    </ul>
  )
  const heading = 'section mt-5'

  return (
    <main className="screen">
      <div className="flex items-center justify-between gap-3">
        <h1 className="title">{t('bus.title')}</h1>
        {geo.coords && (
          <button type="button" onClick={locate} disabled={busy} aria-label={t('near.refresh')} className="btn-round shadow-card">
            <Icon name="refresh" className={`h-5 w-5 ${busy ? 'animate-spin' : ''}`} />
          </button>
        )}
      </div>

      {trains?.disrupted && (
        <section className="mt-3 rounded-3xl bg-stop-tint px-4 py-3 text-sm text-stop dark:bg-stop-deep dark:text-stop-dark" role="status">
          <p className="font-semibold">
            ⚠️ {t('bus.trains')}
            {trains.lines.length > 0 && `: ${trains.lines.join(', ')}`}
          </p>
          {trains.messages.map((m) => (
            <p key={m} className="mt-1" lang="en">
              {m}
            </p>
          ))}
        </section>
      )}

      {savedStops.length > 0 && (
        <section>
          <h2 className={heading}>{t('bus.saved')}</h2>
          {list(savedStops)}
        </section>
      )}

      {busy && (
        <p className="mt-5 text-stone-500 dark:text-stone-400" role="status">
          {geo.status === 'locating' ? t('common.locating') : slow ? t('check.slow') : t('near.loading')}
        </p>
      )}
      {!busy && !geo.coords && (
        <div className="mt-8 text-center">
          <p className="text-stone-600 dark:text-stone-300">{geo.error ? t(`geo.${geo.error}`) : t('bus.needLocation')}</p>
          <button type="button" onClick={locate} className="btn-main mx-auto mt-4">
            {t('common.useLocation')}
          </button>
        </div>
      )}
      {!busy && geo.coords && (
        <>
          {geo.error && <p className="mt-3 text-sm text-stop dark:text-stop-dark">{t(`geo.${geo.error}`)}</p>}
          {near.status === 'notReady' && <p className="mt-5 text-stone-600 dark:text-stone-300">{t('bus.notReady')}</p>}
          {near.status === 'failed' && (
            <p className="mt-5 text-stop dark:text-stop-dark" role="alert">
              {t('bus.stopsFailed')}
            </p>
          )}
          {near.status === 'done' && near.stops.length === 0 && <p className="mt-5 text-stone-600 dark:text-stone-300">{t('bus.noneNearby', { m: near.radiusM })}</p>}
        </>
      )}
      {nearStops.length > 0 && (
        <section className={busy ? 'opacity-60' : ''}>
          <h2 className={heading}>{t('bus.nearby')}</h2>
          {list(nearStops)}
        </section>
      )}

      {all.length > 0 && <p className="mt-4 text-xs text-stone-500 dark:text-stone-400">{t('bus.source')}</p>}
    </main>
  )
}
