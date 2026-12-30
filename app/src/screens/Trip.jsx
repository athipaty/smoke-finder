import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { clock } from '../busLogic.js'
import { Screen, useQuickPosition } from '../components/busKit.jsx'
import { Badge, Codes, Crowd, RailWait, StationInput, TrainStatus, stationUrl, tripUrl, useRail, useRailStatus } from '../components/railKit.jsx'
import Icon from '../components/Icon.jsx'
import { distanceText, walkMinutes } from '../format.js'
import { useGeo } from '../geo.jsx'
import { useI18n } from '../i18n/index.jsx'
import { crowdOf, disrupted, hhmm, planTrip, searchStations, stationsNear } from '../railLogic.js'

const DAY_S = 86_400

// The latest you can leave and still get there tonight.
function lastTrip(net, day, from, to) {
  let early = 4 * 3600
  let late = 28 * 3600
  if (!planTrip(net, day, from, to, early).length) return null
  while (late - early > 30) {
    const mid = (early + late) / 2
    if (planTrip(net, day, from, to, mid).length) early = mid
    else late = mid
  }
  return Math.min(...planTrip(net, day, from, to, early).map((r) => r.leave))
}

// From one station to another: which line, which way, where to get off, how long.
export default function Trip() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const { geo } = useGeo()
  const { t, lang } = useI18n()
  const position = useQuickPosition(geo.coords)
  const rail = useRail()
  const status = useRailStatus()
  const [editing, setEditing] = useState(null) // 'from' | 'to'
  const [query, setQuery] = useState('')
  const { net, days, now } = rail

  const to = net?.byCode.get(params.get('to'))
  const near = useMemo(() => (net && position ? stationsNear(net.stations, position, 4) : []), [net, position])
  const from = net?.byCode.get(params.get('from')) ?? near[0]
  const atStart = near.find((s) => s.i === from?.i)
  const walk = atStart ? walkMinutes(atStart.distanceM) : 0

  // Worked out again every minute, not on every tick.
  const start = Math.floor(now / 60) * 60 + walk * 60
  const { trips, morning } = useMemo(() => {
    if (!from || !to || from.i === to.i) return { trips: null }
    const today = planTrip(net, days.today, from.i, to.i, start)
    if (today.length) return { trips: today }
    return { trips: planTrip(net, days.tomorrow, from.i, to.i, Math.max(0, start - DAY_S)), morning: true }
  }, [net, days, from?.i, to?.i, start])
  const last = useMemo(() => (from && to && from.i !== to.i ? lastTrip(net, days.today, from.i, to.i) : null), [net, days, from?.i, to?.i])

  const choose = (s) => {
    const [a, b] = editing === 'from' ? [s, to] : [params.get('from') ? from : null, s]
    setEditing(null)
    setQuery('')
    if (b) navigate(tripUrl(b, a), { replace: true })
  }
  const options = net && editing ? (query.trim() ? searchStations(net.stations, query) : editing === 'from' ? near : []) : []
  const end = (which, station) => (
    <button type="button" aria-expanded={editing === which} onClick={() => (setEditing(editing === which ? null : which), setQuery(''))} className="flex w-full items-center gap-3 px-4 py-3 text-left active:opacity-70">
      <span className="muted w-14 shrink-0 text-sm font-semibold">{t(`rail.${which}`)}</span>
      <span className="min-w-0 flex-1">
        <span className="block font-extrabold leading-snug">{station?.name ?? t('rail.choose')}</span>
        {station && <Codes station={station} />}
      </span>
      <Icon name="down" className="h-5 w-5 text-stone-400" />
    </button>
  )

  return (
    <Screen title={t('rail.trip')}>
      <button type="button" onClick={() => (history.state?.idx > 0 ? navigate(-1) : navigate('/mrt'))} className="link py-2 text-left">
        {t('common.back')}
      </button>
      {!net && <RailWait rail={rail} />}
      {net && (
        <>
          <div className="card flex items-center overflow-hidden">
            <div className="min-w-0 flex-1 divide-y divide-stone-100 dark:divide-stone-800">
              {end('from', from)}
              {end('to', to)}
            </div>
            {from && to && (
              <button type="button" aria-label={t('rail.swap')} onClick={() => navigate(tripUrl(from, to), { replace: true })} className="link flex h-14 w-12 shrink-0 items-center justify-center text-2xl">
                ⇅
              </button>
            )}
          </div>
          {editing && (
            <>
              <StationInput key={editing} value={query} onChange={setQuery} label={t('rail.choose')} autoFocus />
              {options.length > 0 && (
                <ul className="card mt-3 overflow-hidden">
                  {options.map((s) => (
                    <li key={s.i} className="border-t border-stone-100 first:border-t-0 dark:border-stone-800">
                      <button type="button" onClick={() => choose(s)} className="flex w-full flex-wrap items-center gap-2 px-4 py-3 text-left font-extrabold active:opacity-70">
                        {s.name}
                        <Codes station={s} />
                        {s.distanceM != null && <span className="muted text-sm font-semibold">{distanceText(s.distanceM)}</span>}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
          {status?.trains?.disrupted && <TrainStatus status={status} />}
          {!to && !editing && <p className="muted mt-5 font-semibold">{t('rail.unknown')}</p>}
          {from && to && from.i === to.i && <p className="muted mt-5 font-semibold">{t('rail.same')}</p>}
          {trips && !trips.length && <p className="muted mt-5 font-semibold">{t('rail.noTrip')}</p>}
          {morning && trips.length > 0 && <p className="mt-4 font-bold text-maybe dark:text-maybe-dark">{t('rail.over')}</p>}
          <ul className="mt-3 space-y-3">
            {(trips ?? []).map((trip, i) => (
              <li key={i} className="card px-4 py-4">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-2xl font-black tabular-nums">{t('common.min', { n: Math.max(1, Math.round((trip.arrive - (morning ? trip.leave : start - walk * 60)) / 60)) })}</span>
                  <span className="muted text-right text-sm font-semibold">
                    {trip.rides.length === 1 ? t('rail.direct') : trip.rides.length === 2 ? t('rail.change1') : t('rail.changes', { n: trip.rides.length - 1 })}
                    <span className="block tabular-nums">{t('rail.arrive', { time: clock(hhmm(trip.arrive), lang) })}</span>
                  </span>
                </div>
                <ol className="mt-3 space-y-3">
                  {!morning && walk > 0 && (
                    <li className="flex items-center gap-3 text-sm font-semibold">
                      <span className="flex w-9 justify-center">
                        <Icon name="walk" />
                      </span>
                      {t('rail.walkTo', { n: walk, place: from.name })}
                    </li>
                  )}
                  {trip.rides.map((r, k) => {
                    const n = r.stops.length - 1
                    return (
                      <li key={k} className="flex gap-3">
                        <span className="flex w-9 shrink-0 justify-center pt-0.5">
                          <Badge line={r.line} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block font-extrabold leading-snug">{t('bus.to', { place: r.to })}</span>
                          <span className="block text-sm font-semibold leading-snug">{n === 1 ? t('go.off1', { place: net.stations[r.off].name }) : t('go.off', { n, place: net.stations[r.off].name })}</span>
                          <span className="mt-0.5 flex flex-wrap items-center gap-x-2.5">
                            <span className="muted text-sm font-semibold tabular-nums">
                              {net.stations[r.from].name} {clock(hhmm(r.leave), lang)}
                            </span>
                            <Crowd level={morning ? null : crowdOf(net.stations[r.from], status?.crowd)} />
                          </span>
                          {disrupted(r.line, status?.trains) && <span className="block text-sm font-bold text-stop dark:text-stop-dark">⚠️ {t('bus.trains')}</span>}
                        </span>
                      </li>
                    )
                  })}
                </ol>
              </li>
            ))}
          </ul>
          {last != null && !morning && (
            <p className={`mt-4 flex items-center gap-2 font-bold ${last - now < 3600 ? 'text-stop dark:text-stop-dark' : ''}`}>
              <Icon name="clock" />
              {t('rail.lastTrip', { time: clock(hhmm(last), lang) })}
            </p>
          )}
          {to && (
            <Link to={stationUrl(to)} className="link mt-4 flex items-center gap-2">
              <Icon name="train" />
              {t('rail.about', { name: to.name })}
            </Link>
          )}
          <p className="muted mt-4 text-sm">{t('rail.note')}</p>
        </>
      )}
    </Screen>
  )
}
