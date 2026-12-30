import { useEffect, useMemo, useState } from 'react'
import { transport } from '../api.js'
import { notReady, useArrivals } from '../arrivals.js'
import { doubtful, msLeft, searchStops, stopsNear } from '../busLogic.js'
import { loadStops } from '../busStops.js'
import Icon from '../components/Icon.jsx'
import { distanceText, metresBetween } from '../format.js'
import { useGeo } from '../geo.jsx'
import { useI18n } from '../i18n/index.jsx'
import { load, save, KEYS } from '../storage.js'

const MAX_OPEN = 5 // the server answers for up to 15 stops at once: these and the pins
const MAX_PINS = 10
const MAX_SAVED = 30
const RADIUS_M = 500
const SLOW_MS = 3000
const GONE_MS = 30_000 // a bus stays listed this long after its time
const OLD_S = 75 // from here on the age of the times is a warning

function readList(key) {
  try {
    const list = JSON.parse(load(key) ?? '[]')
    return Array.isArray(list) ? list : []
  } catch {
    return []
  }
}

// A list kept on the phone; `toggle` adds an item in front or takes it out.
function useKept(key, idOf, max) {
  const [items, setItems] = useState(() => readList(key))
  const has = (item) => items.some((x) => idOf(x) === idOf(item))
  const toggle = (item) => {
    const next = has(item) ? items.filter((x) => idOf(x) !== idOf(item)) : [item, ...items].slice(0, max)
    setItems(next)
    save(key, JSON.stringify(next))
  }
  return { items, has, toggle }
}
const stopId = (s) => s.code
const pinId = (p) => `${p.stop.code}/${p.no}`
const plainStop = ({ code, name, road, lat, lng }) => ({ code, name, road, lat, lng })

// A rough position straight away (a recent one, or from the network) while the
// exact GPS fix is still on its way. Only for finding stops.
function useQuickPosition(exact) {
  const [quick, setQuick] = useState(null)
  useEffect(() => {
    if (exact || !load(KEYS.locationAllowed)) return
    navigator.geolocation?.getCurrentPosition(
      (pos) => pos.coords.accuracy < 1000 && setQuick({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => {}, // the exact fix reports what's wrong
      { enableHighAccuracy: false, timeout: 5000, maximumAge: 120_000 },
    )
  }, [])
  return exact ?? quick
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

const coming = (services, nowMs) =>
  (services ?? []).map((s) => ({ ...s, buses: s.buses.filter((b) => msLeft(b, nowMs) > -GONE_MS) })).filter((s) => s.buses.length)

// One bus number at one stop. `place`: the line under it (where it goes, or the stop).
function BusRow({ no, buses = [], place, nowMs, pinned, onPin, pinLabel, status }) {
  const { t } = useI18n()
  const [next, ...later] = buses
  const minutes = (bus) => Math.floor(msLeft(bus, nowMs) / 60_000)
  const label = (bus) => (minutes(bus) < 1 ? t('bus.now') : `${bus.live ? '' : '~'}${t('common.min', { n: minutes(bus) })}`)
  const doubt = next && doubtful(next, nowMs)
  return (
    <li className="flex items-center gap-2.5 border-t border-stone-100 py-2 pl-3 first:border-t-0 dark:border-stone-800">
      <span className="flex h-11 w-[3.75rem] shrink-0 items-center justify-center rounded-xl bg-go text-lg font-black tabular-nums text-white dark:bg-go-deep dark:text-go-dark">{no}</span>
      <span className="min-w-0 flex-1">
        {(place || next?.dd) && (
          <span className="flex items-center gap-1.5 leading-snug">
            <span className="truncate font-bold">{place}</span>
            {next?.dd && <DoubleDecker />}
          </span>
        )}
        {next ? (
          <>
            <span className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
              {LOADS[next.load] && <Load load={next.load} />}
              {/* Where the bus really is: the best proof that it's coming. */}
              {next.m != null && !doubt && (
                <span role="img" aria-label={t('bus.away', { d: distanceText(next.m) })} title={t('bus.away', { d: distanceText(next.m) })} className="muted flex items-center gap-1 whitespace-nowrap text-sm font-semibold">
                  <Icon name="pin" className="h-3.5 w-3.5" />
                  {distanceText(next.m)}
                </span>
              )}
            </span>
            {(doubt || !next.live) && <span className="block text-sm font-semibold leading-snug text-maybe dark:text-maybe-dark">{t(doubt ? 'bus.doubt' : 'bus.timetable')}</span>}
          </>
        ) : (
          <span className="muted block text-sm font-semibold">{status}</span>
        )}
      </span>
      {next && (
        <span className="shrink-0 text-right tabular-nums">
          <span className={`block text-xl font-black leading-tight ${doubt || !next.live ? 'text-maybe dark:text-maybe-dark' : minutes(next) < 2 ? 'text-go dark:text-go-dark' : ''}`}>{label(next)}</span>
          {later.length > 0 && <span className="muted block text-sm font-semibold">{later.map((b) => (minutes(b) < 1 ? label(b) : `${b.live ? '' : '~'}${minutes(b)}`)).join(', ')}</span>}
        </span>
      )}
      <button
        type="button"
        onClick={onPin}
        aria-pressed={pinned}
        aria-label={pinLabel}
        className={`-ml-2 flex h-11 w-11 shrink-0 items-center justify-center ${pinned ? 'text-go dark:text-go-dark' : 'text-stone-500 dark:text-stone-400'}`}
      >
        <Icon name="pushpin" filled={pinned} />
      </button>
    </li>
  )
}

function DoubleDecker() {
  const { t } = useI18n()
  return (
    <svg viewBox="0 0 20 20" className="muted h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.700" strokeLinejoin="round" role="img" aria-label={t('bus.double')}>
      <title>{t('bus.double')}</title>
      <path d="M4 16.500V3.500h12v13zM4 10h12M4 6.800h12M6.500 16.500V18m7-1.500V18" />
    </svg>
  )
}

function StopCard({ stop, open, onToggle, saved, onSave, times, failed, nowMs, nameOf, pins, onPin }) {
  const { t } = useI18n()
  const services = coming(times?.services, nowMs)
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
      {open &&
        (times ? (
          services.length ? (
            <ul className="border-t border-stone-100 dark:border-stone-800">
              {services.map((s, i) => {
                const pin = { no: s.no, stop: plainStop(stop) }
                const to = nameOf(s.to)
                return (
                  <BusRow
                    key={`${s.no}/${s.to}/${i}`}
                    no={s.no}
                    buses={s.buses}
                    place={to && t('bus.to', { place: to })}
                    nowMs={nowMs}
                    pinned={pins.has(pin)}
                    onPin={() => onPin(pin)}
                    pinLabel={t('bus.pin', { no: s.no, name: stop.name })}
                  />
                )
              })}
            </ul>
          ) : (
            <p className="muted px-4 pb-4 text-sm font-semibold">{t('bus.none')}</p>
          )
        ) : failed ? (
          <p className="px-4 pb-4 text-sm font-semibold text-stop dark:text-stop-dark">{t(`bus.${failed}`)}</p>
        ) : (
          <div className="px-4 pb-4" role="status">
            <span className="sr-only">{t('bus.loading')}</span>
            {[0, 1, 2].map((i) => (
              <span key={i} className="mt-2 block h-12 animate-pulse rounded-2xl bg-stone-100 dark:bg-stone-800" aria-hidden="true" />
            ))}
          </div>
        ))}
    </li>
  )
}

// How old the times on screen are, so nobody has to guess whether it refreshed.
function Freshness({ ageS, failed }) {
  const { t } = useI18n()
  if (failed === 'notReady') return null
  const old = ageS != null && ageS >= OLD_S
  if (!old && !failed && ageS == null) return null
  const text = [failed && t(`bus.${failed}`), old ? t('bus.old', { n: Math.floor(ageS / 60) || 1 }) : !failed && (ageS < 5 ? t('bus.updatedNow') : t('bus.updated', { n: ageS }))]
  return (
    <p className={`mt-3 flex items-center gap-2 text-sm font-semibold ${old || failed ? 'text-maybe dark:text-maybe-dark' : 'muted'}`}>
      <span className={`h-2 w-2 shrink-0 rounded-full bg-current ${old || failed ? '' : 'text-go motion-safe:animate-pulse dark:text-go-dark'}`} aria-hidden="true" />
      {text.filter(Boolean).join(' ')}
    </p>
  )
}

export default function Buses() {
  const { geo, locate } = useGeo()
  const { t } = useI18n()
  const position = useQuickPosition(geo.coords)
  const [stops, setStops] = useState(null) // every stop, once it's on the phone
  const [near, setNear] = useState({ status: 'idle', stops: [], radiusM: RADIUS_M }) // from the server, until then
  const [slow, setSlow] = useState(false)
  const [query, setQuery] = useState('')
  const saved = useKept(KEYS.busStops, stopId, MAX_SAVED)
  const pins = useKept(KEYS.busPins, pinId, MAX_PINS)
  const [trains, setTrains] = useState(null)
  const [chosen, setChosen] = useState(null) // open stop codes; null = the nearest stop

  useEffect(() => {
    if (geo.status === 'idle') locate()
  }, [geo.status, locate])

  useEffect(() => {
    let cancelled = false
    loadStops().then(
      (list) => !cancelled && setStops(list),
      () => {}, // the server finds the nearby stops then
    )
    return () => {
      cancelled = true
    }
  }, [geo.at])

  // First visit, or no list: ask the server for just the stops around here.
  useEffect(() => {
    if (stops || !position) return
    let cancelled = false
    setNear((n) => ({ ...n, status: 'loading' }))
    setSlow(false)
    const timer = setTimeout(() => setSlow(true), SLOW_MS)
    transport
      .stops(position)
      .then(({ stops: found, searchRadiusM }) => !cancelled && setNear({ status: 'done', stops: found, radiusM: searchRadiusM }))
      .catch((err) => !cancelled && setNear({ status: notReady(err) ? 'notReady' : 'failed', stops: [], radiusM: RADIUS_M }))
      .finally(() => clearTimeout(timer))
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [stops, position, geo.at])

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

  const byCode = useMemo(() => new Map((stops ?? []).map((s) => [s.code, s])), [stops])
  const around = useMemo(() => (stops && position ? stopsNear(stops, position, RADIUS_M) : near.stops), [stops, position, near.stops])
  const found = useMemo(() => (stops && query.trim() ? searchStops(stops, query, position) : null), [stops, query, position])
  const nearStatus = stops && position ? 'done' : near.status

  const withDistance = (s) => ({ ...s, distanceM: position ? Math.round(metresBetween(position, s)) : null })
  const byDistance = (a, b) => (a.distanceM ?? 0) - (b.distanceM ?? 0)
  const savedStops = saved.items.map(withDistance).sort(byDistance)
  const nearStops = around.filter((s) => !saved.has(s))
  const myBuses = pins.items.map((p) => ({ ...p, distanceM: withDistance(p.stop).distanceM })).sort(byDistance)
  const all = found ?? [...savedStops, ...nearStops]

  // Opens the nearest stop by itself, once the list is settled.
  const settled = nearStatus !== 'loading' && (position || geo.status !== 'locating')
  const nearest = [...all].sort(byDistance)[0]
  const open = chosen ?? (settled && nearest && !found ? [nearest.code] : [])
  const shown = open.filter((code) => all.some((s) => s.code === code))
  const toggle = (code) => setChosen(open.includes(code) ? open.filter((c) => c !== code) : [...open, code].slice(-MAX_OPEN))
  const { byStop, failed, nowMs, ageS } = useArrivals([...(found ? [] : myBuses.map((p) => p.stop.code)), ...shown])

  const busy = !position && (geo.status === 'locating' || geo.status === 'idle') ? true : nearStatus === 'loading'
  const list = (items) => (
    <ul className="mt-2 space-y-3">
      {items.map((s) => (
        <StopCard
          key={s.code}
          stop={s}
          open={open.includes(s.code)}
          onToggle={() => toggle(s.code)}
          saved={saved.has(s)}
          onSave={() => {
            setChosen(open) // saving moves the card; keep the same ones open
            saved.toggle(plainStop(s))
          }}
          times={byStop[s.code]}
          failed={failed}
          nowMs={nowMs}
          nameOf={(code) => byCode.get(code)?.name}
          pins={pins}
          onPin={(pin) => {
            setChosen(open)
            pins.toggle(pin)
          }}
        />
      ))}
    </ul>
  )
  const heading = 'section mt-5'

  return (
    <main className="screen">
      <div className="flex items-center justify-between gap-3">
        <h1 className="title">{t('bus.title')}</h1>
        {position && (
          <button type="button" onClick={locate} disabled={geo.status === 'locating'} aria-label={t('near.refresh')} className="btn-round shadow-card">
            <Icon name="locate" className={`h-5 w-5 ${geo.status === 'locating' ? 'animate-pulse' : ''}`} />
          </button>
        )}
      </div>

      {stops && (
        <div className="relative mt-3">
          <Icon name="search" className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-go dark:text-go-dark" />
          <input
            type="text"
            enterKeyHint="search"
            autoComplete="off"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setChosen(null)
            }}
            placeholder={t('bus.search')}
            aria-label={t('bus.search')}
            className="h-12 w-full rounded-full bg-white pl-12 pr-12 text-base font-semibold shadow-card outline-none focus-visible:outline-none focus:ring-2 focus:ring-go dark:bg-stone-900 dark:focus:ring-go-dark"
          />
          {query && (
            <button type="button" onClick={() => { setQuery(''); setChosen(null) }} aria-label={t('common.close')} className="muted absolute right-1 top-0 flex h-12 w-11 items-center justify-center">
              <Icon name="close" />
            </button>
          )}
        </div>
      )}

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

      <Freshness ageS={ageS} failed={failed} />

      {found ? (
        found.length ? (
          list(found)
        ) : (
          <p className="muted mt-5 font-semibold">{t('bus.noResult')}</p>
        )
      ) : (
        <>
          {myBuses.length > 0 && (
            <section>
              <h2 className={heading}>{t('bus.mine')}</h2>
              <ul className="card mt-2 overflow-hidden">
                {myBuses.map((p) => {
                  const times = byStop[p.stop.code]
                  const service = coming(times?.services, nowMs).find((s) => s.no === p.no)
                  return (
                    <BusRow
                      key={pinId(p)}
                      no={p.no}
                      buses={service?.buses}
                      place={p.stop.name}
                      nowMs={nowMs}
                      pinned
                      onPin={() => pins.toggle(p)}
                      pinLabel={t('bus.pin', { no: p.no, name: p.stop.name })}
                      status={times ? t('bus.none') : failed ? '' : t('bus.loading')}
                    />
                  )
                })}
              </ul>
            </section>
          )}

          {savedStops.length > 0 && (
            <section>
              <h2 className={heading}>{t('bus.saved')}</h2>
              {list(savedStops)}
            </section>
          )}

          {busy && (
            <p className="muted mt-5 font-semibold" role="status">
              {!position ? t('common.locating') : slow ? t('check.slow') : t('near.loading')}
            </p>
          )}
          {!busy && !position && (
            <div className="mt-8 text-center">
              <p className="text-stone-600 dark:text-stone-300">{geo.error ? t(`geo.${geo.error}`) : t('bus.needLocation')}</p>
              <button type="button" onClick={locate} className="btn-main mx-auto mt-4">
                {t('common.useLocation')}
              </button>
            </div>
          )}
          {!busy && position && (
            <>
              {geo.error && <p className="mt-3 text-sm text-stop dark:text-stop-dark">{t(`geo.${geo.error}`)}</p>}
              {nearStatus === 'notReady' && <p className="mt-5 text-stone-600 dark:text-stone-300">{t('bus.notReady')}</p>}
              {nearStatus === 'failed' && (
                <p className="mt-5 text-stop dark:text-stop-dark" role="alert">
                  {t('bus.stopsFailed')}
                </p>
              )}
              {nearStatus === 'done' && around.length === 0 && <p className="mt-5 text-stone-600 dark:text-stone-300">{t('bus.noneNearby', { m: near.radiusM })}</p>}
            </>
          )}
    {nearStops.length > 0 && (
            <section>
              <h2 className={heading}>{t('bus.nearby')}</h2>
              {list(nearStops)}
            </section>
          )}
        </>
      )}

      {all.length > 0 && (
        <div className="muted mt-4 space-y-1 text-xs">
          {!pins.items.length && <p className="text-sm font-semibold">{t('bus.pinHint')}</p>}
          <p>{t('bus.source')}</p>
        </div>
      )}
    </main>
  )
}
