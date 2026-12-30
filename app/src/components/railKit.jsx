// What the MRT screens share: station rows, line badges, next trains, crowds.
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { transport } from '../api.js'
import { clock } from '../busLogic.js'
import { distanceText } from '../format.js'
import { useI18n } from '../i18n/index.jsx'
import { LINES, crowdOf, departures, hhmm, liftsAt, lineOf, nextTrains, railDay } from '../railLogic.js'
import { loadNetwork } from '../railNetwork.js'
import { LOADS } from './busKit.jsx'
import Icon from './Icon.jsx'

const STATUS_MS = 2 * 60_000
const TICK_MS = 10_000
const SOON_S = 3600 // further away a clock time says more than minutes

export const stationUrl = (s) => `/mrt/station?code=${s.codes[0]}`
export const tripUrl = (to, from) => `/mrt/trip?to=${to.codes[0]}${from ? `&from=${from.codes[0]}` : ''}`

// The stations and today's trains; `retry` after a failure.
export function useRail() {
  const [net, setNet] = useState(null)
  const [failed, setFailed] = useState(false)
  const [tries, setTries] = useState(0)
  const [nowMs, setNowMs] = useState(Date.now)
  useEffect(() => {
    let cancelled = false
    setFailed(false)
    loadNetwork().then(
      (n) => !cancelled && setNet(n),
      () => !cancelled && setFailed(true),
    )
    return () => {
      cancelled = true
    }
  }, [tries])
  useEffect(() => {
    const tick = () => setNowMs(Date.now())
    const timer = setInterval(tick, TICK_MS)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [])
  // The day's trains change once a day (at 4 am); only the clock moves on.
  const midnight = net && railDay({ services: [], patterns: [] }, nowMs).midnight
  const days = useMemo(() => net && { midnight, today: railDay(net, midnight + 43_200_000), tomorrow: railDay(net, midnight + 43_200_000, 1) }, [net, midnight])
  return { net, days, failed, retry: () => setTries((n) => n + 1), now: net ? (nowMs - midnight) / 1000 : 0 }
}

// Disruptions, crowds and lifts: null until known, and again whenever it isn't.
export function useRailStatus() {
  const [status, setStatus] = useState(null)
  useEffect(() => {
    let cancelled = false
    const update = () => {
      if (document.hidden) return
      transport.railStatus().then(
        (s) => !cancelled && setStatus(s),
        () => !cancelled && setStatus({ trains: null, crowd: null, lifts: null }),
      )
    }
    update()
    const timer = setInterval(update, STATUS_MS)
    document.addEventListener('visibilitychange', update)
    return () => {
      cancelled = true
      clearInterval(timer)
      document.removeEventListener('visibilitychange', update)
    }
  }, [])
  return status
}

export function Badge({ line, children }) {
  const { colour = '#5b6a62', dark } = LINES[line] ?? {}
  return (
    <span style={{ background: colour }} className={`inline-block shrink-0 rounded-md px-1.5 py-0.5 text-xs font-black leading-tight tabular-nums ${dark ? 'text-stone-950' : 'text-white'}`}>
      {children ?? line}
    </span>
  )
}
export const Codes = ({ station }) => (
  <span className="flex flex-wrap gap-1">
    {station.codes.map((c) => (
      <Badge key={c} line={lineOf(c)}>
        {c}
      </Badge>
    ))}
  </span>
)

const BUS_LOAD = { l: 'SEA', m: 'SDA', h: 'LSD' }
export function Crowd({ level }) {
  const { t } = useI18n()
  if (!level) return null
  return (
    <span className={`flex items-center gap-1 whitespace-nowrap text-sm font-bold ${LOADS[BUS_LOAD[level]].colour}`}>
      <Icon name="people" className="h-4 w-4" />
      {t(`rail.crowd.${level}`)}
    </span>
  )
}

// What there is to say about a station right now, in one line.
export function StationNow({ station, status, distance }) {
  const { t } = useI18n()
  const lifts = liftsAt(station, status?.lifts)
  return (
    <span className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-1">
      <Codes station={station} />
      {distance != null && <span className="muted text-sm font-semibold">{distanceText(distance)}</span>}
      <Crowd level={crowdOf(station, status?.crowd)} />
      {lifts.length > 0 && <span className="text-sm font-bold text-maybe dark:text-maybe-dark">{t('rail.lift')}</span>}
    </span>
  )
}

export function StationRow({ station, to, status }) {
  return (
    <li className="border-t border-stone-100 first:border-t-0 dark:border-stone-800">
      <Link to={to} className="flex items-center gap-3 px-4 py-3 active:opacity-70">
        <span className="min-w-0 flex-1">
          <span className="block font-extrabold leading-snug">{station.name}</span>
          <StationNow station={station} status={status} distance={station.distanceM} />
        </span>
        <Icon name="next" className="h-5 w-5 text-stone-400" />
      </Link>
    </li>
  )
}

// The next trains at each platform of a station.
export function NextTrains({ rail, station }) {
  const { t, lang } = useI18n()
  const { net, days, now } = rail
  const [groups, tomorrow] = useMemo(() => [departures(net, days.today, station.i), departures(net, days.tomorrow, station.i)], [net, days, station.i])
  // A platform with trains tomorrow only still belongs on the list.
  const all = [...groups, ...tomorrow.filter((g) => !groups.some((x) => x.line === g.line && x.next === g.next)).map((g) => ({ ...g, times: [] }))]
  return (
    <ul className="border-t border-stone-100 dark:border-stone-800">
      {all.map((g) => {
        const { times, tomorrow: later } = nextTrains(g, now, tomorrow.find((x) => x.line === g.line && x.next === g.next))
        const [first, ...rest] = times
        const minutes = (x) => Math.floor((x.at - now) / 60)
        const far = first && first.at - now > SOON_S
        const to = first?.to ?? g.towards
        return (
          <li key={`${g.line}/${g.next}`} className="flex items-center gap-2.5 border-t border-stone-100 px-4 py-2.5 first:border-t-0 dark:border-stone-800">
            <Badge line={g.line} />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-bold leading-snug">{t('bus.to', { place: to })}</span>
              {later && <span className="muted block text-sm font-semibold leading-snug">{t('rail.morning')}</span>}
              {/* A train that ends early, after one that goes further. */}
              {rest.some((x) => x.to !== to) && <span className="muted block text-sm font-semibold leading-snug">{rest.filter((x) => x.to !== to).map((x) => `${clock(hhmm(x.at), lang)}: ${t('bus.to', { place: x.to })}`).join(' · ')}</span>}
            </span>
            {first ? (
              <span className="shrink-0 text-right tabular-nums">
                <span className="block text-lg font-black leading-tight">{far || later ? clock(hhmm(first.at), lang) : minutes(first) < 1 ? t('bus.now') : t('common.min', { n: minutes(first) })}</span>
                {!far && !later && rest.length > 0 && <span className="muted block text-sm font-semibold">{rest.map(minutes).join(', ')}</span>}
              </span>
            ) : (
              <span className="muted shrink-0 text-sm font-semibold">{t('bus.noTime')}</span>
            )}
          </li>
        )
      })}
    </ul>
  )
}

export function RailWait({ rail }) {
  const { t } = useI18n()
  return rail.failed ? (
    <button type="button" onClick={rail.retry} className="btn-soft mt-5 w-full">
      <Icon name="refresh" />
      {t('rail.failed')}
    </button>
  ) : (
    <div role="status" className="mt-5 space-y-3">
      <span className="sr-only">{t('near.loading')}</span>
      {[0, 1].map((i) => (
        <span key={i} className="block h-28 animate-pulse rounded-3xl bg-stone-100 dark:bg-stone-800" aria-hidden="true" />
      ))}
    </div>
  )
}

export function StationInput({ value, onChange, label, autoFocus }) {
  const { t } = useI18n()
  return (
    <div className="relative mt-3">
      <Icon name="search" className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-go dark:text-go-dark" />
      <input
        type="text"
        enterKeyHint="search"
        autoComplete="off"
        autoFocus={autoFocus}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={label}
        aria-label={label}
        className="h-[3.25rem] w-full rounded-full bg-white pl-12 pr-12 text-base font-semibold shadow-card outline-none focus-visible:outline-none focus:ring-2 focus:ring-go dark:bg-stone-900 dark:focus:ring-go-dark"
      />
      {value && (
        <button type="button" onClick={() => onChange('')} aria-label={t('common.close')} className="muted absolute right-1 top-0 flex h-[3.25rem] w-11 items-center justify-center">
          <Icon name="close" />
        </button>
      )}
    </div>
  )
}

export function TrainStatus({ status }) {
  const { t } = useI18n()
  if (!status) return null
  const { trains } = status
  if (!trains?.disrupted)
    return (
      <p className={`mt-3 flex items-center gap-2 text-sm font-semibold ${trains ? 'text-go dark:text-go-dark' : 'muted'}`}>
        <Icon name={trains ? 'check' : 'alert'} className="h-4 w-4" />
        {t(trains ? 'bus.trainsOk' : 'bus.trainsUnknown')}
      </p>
    )
  return (
    <section className="mt-3 rounded-3xl bg-stop-tint px-4 py-3 text-sm text-stop dark:bg-stop-deep dark:text-stop-dark" role="status">
      <p className="font-bold">
        ⚠️ {t('bus.trains')}
        {trains.lines.length > 0 && `: ${trains.lines.join(', ')}`}
      </p>
      {trains.messages.map((m) => (
        <p key={m} className="mt-1" lang="en">
          {m}
        </p>
      ))}
    </section>
  )
}

// The letter or number of a station exit, like the yellow sign above it.
export function ExitSign({ code }) {
  return <span className="inline-grid h-6 min-w-6 shrink-0 place-items-center rounded-md bg-[#ffd23f] px-1.5 text-sm font-black leading-none text-stone-900">{code}</span>
}
