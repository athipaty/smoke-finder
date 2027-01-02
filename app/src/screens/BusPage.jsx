import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { transport } from '../api.js'
import { useArrivals } from '../arrivals.js'
import { useBusAlerts } from '../busAlerts.js'
import { busNumbers, clock, doubtful, serviceDay } from '../busLogic.js'
import { Away, Deck, Freshness, LOADS, Load, PinButton, coming, idleText, plainStop, timeLabel, usePins, useQuickPosition, useStops, busUrl } from '../components/busKit.jsx'
import Icon from '../components/Icon.jsx'
import { BusAccess } from '../components/Wheelchair.jsx'
import { useGeo } from '../geo.jsx'
import { useI18n } from '../i18n/index.jsx'

// Loaded when the map comes into view. Without signal the list still works.
function NoMap() {
  const { t } = useI18n()
  return <p className="card mt-2 p-4 font-semibold">{t('bus.mapFailed')}</p>
}
const loadMap = (pick) => lazy(() => import('../components/RouteMap.jsx').then((m) => ({ default: pick(m) }), () => ({ default: NoMap })))
const RouteMap = loadMap((m) => m.default)
const BigRouteMap = loadMap((m) => m.BigRouteMap)
const MapSpace = () => <div className="card mt-2 h-[60dvh] animate-pulse" />

const routes = new Map() // bus number -> directions, kept while the app is open
const ALERT_MINUTES = [3, 5, 10]

// The route, trying the ways a number can be written; `found` is LTA's way.
async function loadRoute(typed) {
  let error
  for (const no of busNumbers(typed)) {
    try {
      return { found: no, directions: (await transport.route(no)).directions }
    } catch (err) {
      if (err.body?.code !== 'unknown_bus') throw err
      error = err
    }
  }
  throw error
}

function useRoute(no, tries) {
  const [state, setState] = useState({ no: null, directions: null, error: null })
  useEffect(() => {
    if (!no) return
    if (routes.has(no)) return setState({ no, directions: routes.get(no), error: null })
    let cancelled = false
    setState({ no, directions: null, error: null })
    loadRoute(no).then(
      (r) => {
        routes.set(r.found, r.directions)
        if (!cancelled) setState({ no: r.found, directions: r.directions, error: null })
      },
      (err) => !cancelled && setState({ no, directions: null, error: err.body?.code === 'unknown_bus' ? 'unknown' : 'routeFailed' }),
    )
    return () => {
      cancelled = true
    }
  }, [no, tries])
  return state
}

// One bus: when it comes to your stop, first and last bus, an alert, and its route.
export default function BusPage() {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const location = useLocation()
  const { t, lang } = useI18n()
  const no = params.get('no') ?? ''
  const code = params.get('stop')
  const [tries, setTries] = useState(0)
  const { no: found, directions, error } = useRoute(no, tries)
  useEffect(() => {
    if (directions && found !== no) setParams(code ? { no: found, stop: code } : { no: found }, { replace: true })
  }, [directions, found])
  const { stops, nameOf } = useStops()
  const pins = usePins()
  const { alerts, turnOn, turnOff } = useBusAlerts()
  const [picked, setPicked] = useState(null) // direction chosen by hand
  const [note, setNote] = useState({ busy: false, key: null })
  const { byStop, failed, nowMs, ageS } = useArrivals(code ? [code] : [])

  // The direction this stop is on; not by its last stop, where nobody gets on.
  const own = useMemo(() => {
    const at = (directions ?? []).findIndex((d) => d.slice(0, -1).some((s) => s.code === code))
    return at < 0 ? 0 : at
  }, [directions, code])
  const direction = directions?.[picked ?? own] ?? []
  const here = direction.find((s, i) => s.code === code && i < direction.length - 1) ?? directions?.[own]?.find((s) => s.code === code)
  const stop = stops?.find((s) => s.code === code) ?? (code && { code, name: here?.name ?? nameOf(code) ?? code })
  const times = code && byStop[code]
  const live = coming(times?.services, nowMs).find((s) => s.no === no)
  const known = times?.services.find((s) => s.no === no) ?? here
  const [next, ...later] = live?.buses ?? []
  const today = serviceDay(nowMs).index
  const alert = alerts.find((a) => a.stop === code && a.no === no)
  const pin = stop && { no, stop: plainStop(stop) }

  const { geo } = useGeo()
  const position = useQuickPosition(geo.coords)
  const [asList, setAsList] = useState(false)
  // The stops of this direction with their places, for the map.
  const line = useMemo(() => {
    const places = new Map((stops ?? []).map((s) => [s.code, s]))
    return direction.map((s) => places.get(s.code)).filter(Boolean)
  }, [stops, direction])
  const big = Boolean(location.state?.map) && line.length > 1 // in the history, so the phone's back button closes it
  const choose = (stopCode) => {
    setPicked(null)
    setNote({ busy: false, key: null })
    navigate(busUrl(no, stopCode), { replace: true })
    window.scrollTo({ top: 0 })
  }
  const mapBox = useRef(null)
  const [mapSeen, setMapSeen] = useState(false)
  useEffect(() => {
    if (mapSeen || !mapBox.current) return
    const watch = new IntersectionObserver(([e]) => e.isIntersecting && setMapSeen(true), { rootMargin: '200px' })
    watch.observe(mapBox.current)
    return () => watch.disconnect()
  }, [mapSeen, directions, asList])

  const mark = useRef(null)
  useEffect(() => {
    // Only the list moves, so the times at the top stay in view.
    const row = mark.current
    if (row?.parentElement) row.parentElement.scrollTop = row.offsetTop - 60 // the list is what offsetTop counts from
  }, [directions, own, picked, asList])

  const setAlert = async (minutes) => {
    setNote({ busy: true, key: null })
    try {
      if (alert?.minutes === minutes) await turnOff(alert)
      else await turnOn({ stop: code, stopName: stop.name, no, minutes, lang })
      setNote({ busy: false, key: null })
    } catch (err) {
      setNote({ busy: false, key: err.key ?? 'bus.alert.failed' })
    }
  }

  const to = direction[direction.length - 1]?.name
  return (
    <main className="screen">
      <div className="flex items-center gap-3">
        <button type="button" onClick={() => (location.key === 'default' ? navigate('/') : navigate(-1))} aria-label={t('common.back').replace('‹', '').trim()} className="btn-round shadow-card">
          <Icon name="back" className="h-6 w-6" strokeWidth={2.5} />
        </button>
        <h1 className="flex min-w-0 flex-1 items-center gap-3">
          <span className="flex h-12 min-w-[4rem] shrink-0 items-center justify-center rounded-2xl bg-go px-2 text-2xl font-black text-white dark:bg-go-deep dark:text-go-dark">
            <span className="sr-only">{t('bus.number', { no })}</span>
            <span aria-hidden="true">{no}</span>
          </span>
          {to && <span className="min-w-0 text-lg font-extrabold leading-tight">{t('bus.to', { place: to })}</span>}
        </h1>
        {pin && stop.lat != null && <PinButton no={no} name={stop.name} pinned={pins.has(pin)} onClick={() => pins.toggle(pin)} />}
      </div>

      {error && (
        <div className="mt-6">
          <p className="font-semibold" role="alert">
            {t(`bus.${error}`, { no })}
          </p>
          {error !== 'unknown' && (
            <button type="button" onClick={() => setTries((n) => n + 1)} className="btn-soft mt-3">
              <Icon name="refresh" />
              {t('near.refresh')}
            </button>
          )}
        </div>
      )}

      {stop && error !== 'unknown' && (
        <>
          <section className="card mt-4 p-4">
            <h2 className="flex items-start gap-2 font-extrabold leading-snug">
              <Icon name="pin" className="mt-0.5 h-5 w-5 text-go dark:text-go-dark" />
              {stop.name}
            </h2>
            {next ? (
              <>
                <p className={`mt-2 text-5xl font-black tabular-nums tracking-tight ${doubtful(next, nowMs) || !next.live ? 'text-maybe dark:text-maybe-dark' : 'text-go dark:text-go-dark'}`}>{timeLabel(next, nowMs, t)}</p>
                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                  {LOADS[next.load] && <Load load={next.load} />}
                  {next.m != null && <Away m={next.m} />}
                  <Deck bus={next} />
                  <BusAccess bus={next} />
                </div>
                {(doubtful(next, nowMs) || !next.live) && <p className="mt-1 text-sm font-semibold text-maybe dark:text-maybe-dark">{t(next.live ? 'bus.doubt' : 'bus.timetable')}</p>}
                {later.length > 0 && (
                  <ul className="mt-3 border-t border-stone-100 dark:border-stone-800">
                    {later.map((b) => (
                      <li key={b.at} className="flex flex-wrap items-center gap-x-3 border-b border-stone-100 py-2 dark:border-stone-800">
                        <span className={`min-w-[4.5rem] text-lg font-extrabold tabular-nums ${b.live ? '' : 'text-maybe dark:text-maybe-dark'}`}>{timeLabel(b, nowMs, t)}</span>
                        {LOADS[b.load] && <Load load={b.load} />}
                        <Deck bus={b} />
                        <BusAccess bus={b} />
                      </li>
                    ))}
                  </ul>
                )}
              </>
            ) : (
              <p className="muted mt-2 text-lg font-bold">{times ? idleText(known, nowMs, t, lang) : failed ? t(`bus.${failed}`) : t('bus.loading')}</p>
            )}
            {times && <Freshness ageS={ageS} failed={failed} />}

            {next && (
              <div className="mt-4 border-t border-stone-100 pt-4 dark:border-stone-800">
                <p className="flex items-center gap-2 font-extrabold">
                  <Icon name="bell" filled={Boolean(alert)} className="h-5 w-5 text-go dark:text-go-dark" />
                  {t('bus.alert')}
                </p>
                <div className="mt-2 grid grid-cols-3 gap-2" role="group" aria-label={t('bus.alert')}>
                  {ALERT_MINUTES.map((n) => (
                    <button key={n} type="button" disabled={note.busy} aria-pressed={alert?.minutes === n} onClick={() => setAlert(n)} className={`chip justify-center px-1 py-2.5 leading-tight disabled:opacity-50 ${alert?.minutes === n ? 'chip-on' : ''}`}>
                      {t('bus.alertBefore', { n })}
                    </button>
                  ))}
                </div>
                <p className={`mt-2 text-sm font-semibold ${note.key ? 'text-stop dark:text-stop-dark' : 'muted'}`} role="status">
                  {note.key
                    ? t(note.key)
                    : alert
                      ? t('bus.alertOn', { n: alert.minutes, time: new Date(alert.target).toLocaleTimeString(lang === 'th' ? 'th-TH' : `${lang}-SG`, { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Singapore' }) })
                      : t('bus.alertBody')}
                </p>
              </div>
            )}
          </section>

          {known?.first && (
            <section className="card mt-3 px-4 py-3">
              <table className="w-full text-sm tabular-nums">
                <thead>
                  <tr className="muted">
                    <td />
                    <th scope="col" className="py-1 text-right font-bold">{t('bus.first')}</th>
                    <th scope="col" className="py-1 pl-3 text-right font-bold">{t('bus.last')}</th>
                  </tr>
                </thead>
                <tbody>
                  {[0, 1, 2].map((d) => (
                    <tr key={d} className={d === today ? 'text-base font-extrabold text-go dark:text-go-dark' : 'font-semibold'}>
                      <th scope="row" className="py-1 text-left font-[inherit]">{t(`bus.day${d}`)}</th>
                      <td className="py-1 text-right">{known.first[d] ? clock(known.first[d], lang) : '–'}</td>
                      <td className="py-1 pl-3 text-right">{known.last[d] ? clock(known.last[d], lang) : '–'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}
        </>
      )}

      {directions && (
        <section className="mt-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="section">{t('bus.route')}</h2>
            <div className="flex rounded-full bg-white p-1 shadow-card dark:bg-stone-900" role="group" aria-label={t('bus.route')}>
              {[false, true].map((list) => (
                <button key={String(list)} type="button" aria-pressed={asList === list} onClick={() => setAsList(list)} className={`rounded-full px-4 py-2 text-sm font-extrabold ${asList === list ? 'bg-go text-white dark:bg-go-dark dark:text-stone-950' : ''}`}>
                  {t(list ? 'bus.list' : 'tab.map')}
                </button>
              ))}
            </div>
          </div>
          {!code && <p className="muted text-sm font-semibold">{t('bus.chooseStop')}</p>}
          {directions.length > 1 && (
            <div className="mt-2 flex gap-2" role="group">
              {directions.map((d, i) => (
                <button key={i} type="button" aria-pressed={(picked ?? own) === i} onClick={() => setPicked(i)} className={`chip min-w-0 shrink flex-1 justify-center rounded-2xl leading-tight ${(picked ?? own) === i ? 'chip-on' : 'bg-white dark:bg-stone-900'}`}>
                  {t('bus.to', { place: d[d.length - 1].name })}
                </button>
              ))}
            </div>
          )}
          {!asList && (
            <div ref={mapBox}>
              {mapSeen && line.length > 1 ? (
                <Suspense fallback={<MapSpace />}>
                  <RouteMap key={picked ?? own} no={no} stops={line} selected={code} position={position} onOpen={() => navigate(location.pathname + location.search, { state: { map: true } })} />
                </Suspense>
              ) : (
                <MapSpace />
              )}
            </div>
          )}
          {asList && <ol className="card relative mt-2 max-h-[60dvh] overflow-y-auto py-2">
            {direction.map((s, i) => {
              const on = s.code === code
              return (
                <li key={`${s.code}/${i}`} ref={on ? mark : null}>
                  <button
                    type="button"
                    onClick={() => choose(s.code)}
                    aria-current={on ? 'true' : undefined}
                    className={`relative flex w-full items-center gap-3 py-2.5 pl-4 pr-3 text-left active:opacity-70 ${on ? 'bg-go-tint dark:bg-go-deep' : ''}`}
                  >
                    {/* The line joining the stops. */}
                    <span className={`absolute left-[1.4rem] w-1 bg-go/30 dark:bg-go-dark/30 ${i === 0 ? 'top-1/2' : 'top-0'} ${i === direction.length - 1 ? 'bottom-1/2' : 'bottom-0'}`} aria-hidden="true" />
                    <span className={`relative h-4 w-4 shrink-0 rounded-full border-[3px] border-go dark:border-go-dark ${on ? 'bg-go dark:bg-go-dark' : 'bg-white dark:bg-stone-900'}`} aria-hidden="true" />
                    <span className={`min-w-0 flex-1 truncate ${on ? 'font-black text-go dark:text-go-dark' : 'font-semibold'}`}>{s.name}</span>
                    <span className="muted text-xs tabular-nums">{s.code}</span>
                  </button>
                </li>
              )
            })}
          </ol>}
        </section>
      )}
      {big && (
        <Suspense fallback={null}>
          <BigRouteMap no={no} to={to} stops={line} selected={code} times={{ byStop, nowMs }} position={position} onClose={() => navigate(-1)} onChoose={choose} />
        </Suspense>
      )}
    </main>
  )
}
