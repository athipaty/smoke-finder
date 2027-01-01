// What the bus screens share: rows, stop cards, and what's kept on the phone.
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { transport } from '../api.js'
import { useArrivals } from '../arrivals.js'
import { clock, doubtful, msLeft, nextAt, serviceToday, soonestFirst } from '../busLogic.js'
import { loadStops } from '../busStops.js'
import { distanceText, metresBetween } from '../format.js'
import { useI18n } from '../i18n/index.jsx'
import { load, save, KEYS } from '../storage.js'
import { rememberPlace } from '../places.js'
import Icon from './Icon.jsx'

const MAX_OPEN = 5 // the server answers for up to 15 stops at once: these and the pins
const MAX_PINS = 10
const MAX_SAVED = 30
const GONE_MS = 30_000 // a bus stays listed this long after its time
const OLD_S = 75 // from here on the age of the times is a warning
const FAR_M = 1000 // pinned buses at stops further than this come after the others
const LAST_SOON_MIN = 60 // "last bus" is said this long before it

function readList(key) {
  try {
    const list = JSON.parse(load(key) ?? '[]')
    return Array.isArray(list) ? list : []
  } catch {
    return []
  }
}

// A list kept on the phone; `toggle` adds an item in front or takes it out.
export function useKept(key, idOf, max) {
  const [items, setItems] = useState(() => readList(key))
  const has = (item) => items.some((x) => idOf(x) === idOf(item))
  const toggle = (item) => {
    const next = has(item) ? items.filter((x) => idOf(x) !== idOf(item)) : [item, ...items].slice(0, max)
    setItems(next)
    save(key, JSON.stringify(next))
  }
  return { items, has, toggle }
}
export const stopId = (s) => s.code
export const pinId = (p) => `${p.stop.code}/${p.no}`
export const plainStop = ({ code, name, road, lat, lng }) => ({ code, name, road, lat, lng })

// A stop as a place to go to in "Where to?".
export const stopPlace = (s) => ({ name: s.name, detail: `${s.road} · ${s.code}`, lat: s.lat, lng: s.lng })

export const usePins = () => useKept(KEYS.busPins, pinId, MAX_PINS)
export const useSavedStops = () => useKept(KEYS.busStops, stopId, MAX_SAVED)
export const goUrl = (code) => `/go?to=${code}`
export const busUrl = (no, code) => `/bus?no=${encodeURIComponent(no)}${code ? `&stop=${code}` : ''}`

// Every stop in Singapore: null while loading. `again`: a new value retries.
export function useStops(again) {
  const [stops, setStops] = useState(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let cancelled = false
    loadStops().then(
      (list) => !cancelled && (setStops(list), setFailed(false)),
      () => !cancelled && setFailed(true),
    )
    return () => {
      cancelled = true
    }
  }, [again])
  const nameOf = useMemo(() => {
    const names = new Map((stops ?? []).map((s) => [s.code, s.name]))
    return (code) => names.get(code)
  }, [stops])
  return { stops, failed, nameOf }
}

// A rough position straight away (a recent one, or from the network) while the
// exact GPS fix is still on its way. Only for finding stops.
export function useQuickPosition(exact) {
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
export const LOADS = {
  SEA: { bars: 1, colour: 'text-go dark:text-go-dark' },
  SDA: { bars: 2, colour: 'text-maybe dark:text-maybe-dark' },
  LSD: { bars: 3, colour: 'text-stop dark:text-stop-dark' },
}
export function Load({ load }) {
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

export const coming = (services, nowMs) =>
  (services ?? []).map((s) => ({ ...s, buses: s.buses.filter((b) => msLeft(b, nowMs) > -GONE_MS) })).filter((s) => s.buses.length)

export const minutesTo = (bus, nowMs) => Math.floor(msLeft(bus, nowMs) / 60_000)
export const timeLabel = (bus, nowMs, t) => (minutesTo(bus, nowMs) < 1 ? t('bus.now') : `${bus.live ? '' : '~'}${t('common.min', { n: minutesTo(bus, nowMs) })}`)

// Why nothing is coming: over for today, not started, or simply no time.
export function idleText(service, nowMs, t, lang) {
  if (!service?.first) return t('bus.noTime')
  const day = serviceToday(service, nowMs)
  if (!day) return t('bus.notToday')
  if (day.ended) return t('bus.ended', { time: clock(day.last, lang) })
  if (day.notStarted) return t('bus.starts', { time: clock(day.first, lang) })
  return t('bus.noTime')
}

export function Screen({ title, action, children }) {
  const { t } = useI18n()
  return (
    <main className="screen">
      <div className="flex items-center gap-2">
        <h1 className="title min-w-0 flex-1">{title}</h1>
        {action}
        <Link to="/settings" aria-label={t('settings.title')} className="btn-round shadow-card">
          <Icon name="settings" />
        </Link>
      </div>
      {children}
    </main>
  )
}

export function TrainAlert({ quiet = true }) {
  const { t } = useI18n()
  const [trains, setTrains] = useState(null)
  useEffect(() => {
    let cancelled = false
    transport.trains().then(
      (r) => !cancelled && setTrains(r),
      () => {}, // unknown: say nothing rather than "all normal"
    )
    return () => {
      cancelled = true
    }
  }, [])
  if (!trains?.disrupted) return quiet ? null : <p className="muted text-sm font-semibold">{t(trains ? 'bus.trainsOk' : 'bus.trainsUnknown')}</p>
  return (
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
  )
}

// One bus number at one stop; opens its page. `place`: where it goes, or the stop.
export function BusRow({ service, no, stop, place, nowMs, pinned, onPin, status, detail }) {
  const { t, lang } = useI18n()
  const [next, ...later] = service?.buses ?? []
  const doubt = next && doubtful(next, nowMs)
  const day = service?.first && serviceToday(service, nowMs)
  const lastSoon = next && day && day.minsToLast <= LAST_SOON_MIN && day.minsToLast > -30
  return (
    <li className="flex items-center border-t border-stone-100 first:border-t-0 dark:border-stone-800">
      <Link to={busUrl(no, stop.code)} className="flex min-w-0 flex-1 items-center gap-2.5 py-2 pl-3 active:opacity-70">
        <span className="flex h-11 w-[3.75rem] shrink-0 items-center justify-center rounded-xl bg-go text-lg font-black tabular-nums text-white dark:bg-go-deep dark:text-go-dark">{no}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-bold leading-snug">{place}</span>
          {detail && <span className="block text-sm font-semibold leading-snug">{detail}</span>}
          {next ? (
            <>
              <span className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                {LOADS[next.load] && <Load load={next.load} />}
                {/* Where the bus really is: the best proof that it's coming. */}
                {next.m != null && !doubt && <Away m={next.m} />}
                {/* Only the double-deckers here, so they stand out; the bus's page names every type. */}
                {(next.type === 'DD' || next.dd) && <Deck bus={next} />}
              </span>
              {(doubt || !next.live) && <span className="block text-sm font-semibold leading-snug text-maybe dark:text-maybe-dark">{t(doubt ? 'bus.doubt' : 'bus.timetable')}</span>}
              {lastSoon && <span className="block text-sm font-bold leading-snug text-stop dark:text-stop-dark">{t('bus.lastAt', { time: clock(day.last, lang) })}</span>}
            </>
          ) : (
            <span className="muted block text-sm font-semibold leading-snug">{status ?? idleText(service, nowMs, t, lang)}</span>
          )}
        </span>
        {next && (
          <span className="shrink-0 text-right tabular-nums">
            <span className={`block text-xl font-black leading-tight ${doubt || !next.live ? 'text-maybe dark:text-maybe-dark' : minutesTo(next, nowMs) < 2 ? 'text-go dark:text-go-dark' : ''}`}>{timeLabel(next, nowMs, t)}</span>
            {later.length > 0 && <span className="muted block text-sm font-semibold">{later.map((b) => (minutesTo(b, nowMs) < 1 ? timeLabel(b, nowMs, t) : `${b.live ? '' : '~'}${minutesTo(b, nowMs)}`)).join(', ')}</span>}
          </span>
        )}
      </Link>
      <PinButton no={no} name={stop.name} pinned={pinned} onClick={onPin} />
    </li>
  )
}

export function Away({ m }) {
  const { t } = useI18n()
  const text = t('bus.away', { d: distanceText(m) })
  return (
    <span role="img" aria-label={text} title={text} className="muted flex items-center gap-1 whitespace-nowrap text-sm font-semibold">
      <Icon name="pin" className="h-3.5 w-3.5" />
      {distanceText(m)}
    </span>
  )
}

export function PinButton({ no, name, pinned, onClick }) {
  const { t } = useI18n()
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={pinned}
      aria-label={t('bus.pin', { no, name })}
      className={`flex h-12 w-11 shrink-0 items-center justify-center ${pinned ? 'text-go dark:text-go-dark' : 'text-stone-500 dark:text-stone-400'}`}
    >
      <Icon name="pushpin" filled={pinned} />
    </button>
  )
}

// Single deck, double deck or bendy, as LTA says; nothing when it doesn't.
const DECKS = { SD: 'bus.single', DD: 'bus.double', BD: 'bus.bendy' }
export function Deck({ bus }) {
  const { t } = useI18n()
  const type = bus.type ?? (bus.dd ? 'DD' : null)
  if (!DECKS[type]) return null
  return (
    <span className={`flex items-center gap-1 whitespace-nowrap text-sm font-bold ${type === 'DD' ? 'text-sky-800 dark:text-sky-300' : 'muted'}`}>
      {type === 'DD' && (
        // A bus from the side, with two rows of windows.
        <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" fill="currentColor" aria-hidden="true">
          <path fillRule="evenodd" d="M4 3h16a2 2 0 0 1 2 2v13a1 1 0 0 1-1 1h-1.200a2.500 2.500 0 0 1-4.600 0H8.800a2.500 2.500 0 0 1-4.600 0H3a1 1 0 0 1-1-1V5a2 2 0 0 1 2-2zm0 2.500V9h4V5.500zm6 0V9h4V5.500zm6 0V9h4V5.500zM4 11.500V15h4v-3.500zm6 0V15h4v-3.500zm6 0V15h4v-3.500z" />
        </svg>
      )}
      {t(DECKS[type])}
    </span>
  )
}

export function StopCard({ stop, open, onToggle, saved, onSave, times, failed, nowMs, nameOf, pins }) {
  const { t } = useI18n()
  const far = stop.distanceM == null || stop.distanceM > 300 // not a stop you can walk to
  const services = soonestFirst(coming(times?.services, nowMs))
  const idle = (times?.services ?? []).filter((s) => !services.some((x) => x.no === s.no))
  return (
    <li className="card overflow-hidden">
      <div className="flex items-center">
        <button type="button" onClick={onToggle} aria-expanded={open} className="flex min-w-0 flex-1 items-center gap-3 py-3 pl-3 text-left active:opacity-70">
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
          className={`flex h-14 w-12 shrink-0 items-center justify-center ${saved ? 'text-maybe dark:text-maybe-dark' : 'text-stone-500 dark:text-stone-400'}`}
        >
          <Icon name="star" filled={saved} className="h-6 w-6" />
        </button>
      </div>
      {/* At once: it needs no bus times. */}
      {open && far && (
        <Link to="/plan" state={{ to: stopPlace(stop) }} onClick={() => rememberPlace(stopPlace(stop))} className="link flex items-center gap-2 border-t border-stone-100 px-4 py-3 text-sm dark:border-stone-800">
          <Icon name="directions" className="h-5 w-5" />
          {t('go.fastest')}
        </Link>
      )}
      {open &&
        (times ? (
          <>
            {far && (
              <Link to={goUrl(stop.code)} className="link flex items-center gap-2 border-t border-stone-100 px-4 py-3 text-sm dark:border-stone-800">
                <Icon name="bus" className="h-5 w-5" />
                {t('go.link')}
              </Link>
            )}
            {services.length > 0 ? (
              <ul className="border-t border-stone-100 dark:border-stone-800">
                {services.map((s, i) => {
                  const pin = { no: s.no, stop: plainStop(stop) }
                  const to = nameOf(s.to)
                  return <BusRow key={`${s.no}/${s.to}/${i}`} no={s.no} service={s} stop={stop} place={to && t('bus.to', { place: to })} nowMs={nowMs} pinned={pins.has(pin)} onPin={() => pins.toggle(pin)} />
                })}
              </ul>
            ) : (
              <p className="muted px-4 pb-3 text-sm font-semibold">{t('bus.none')}</p>
            )}
            {idle.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 border-t border-stone-100 px-3 py-3 dark:border-stone-800">
                <span className="muted text-sm font-semibold">{t('bus.idle')}</span>
                {idle.map((s) => (
                  <Link key={s.no} to={busUrl(s.no, stop.code)} className="rounded-lg bg-stone-100 px-2.5 py-1.5 text-sm font-extrabold tabular-nums dark:bg-stone-800">
                    {s.no}
                  </Link>
                ))}
              </div>
            )}
          </>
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
export function Freshness({ ageS, failed }) {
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

const openOn = new Map() // screen -> open stop codes, kept while the app is open

// Pinned buses and stop cards with their live times. `sections`: [{ title, stops }];
// the nearest stop of the first filled one opens by itself unless `autoOpen` is off.
export function BusBoard({ id, buses = [], sections, position, nameOf, autoOpen = true, saved, pins }) {
  const { t } = useI18n()
  const [chosen, setChosen] = useState(openOn.get(id) ?? null)
  const choose = (codes) => {
    openOn.set(id, codes)
    setChosen(codes)
  }
  const withDistance = (s) => ({ ...s, distanceM: position ? Math.round(metresBetween(position, s)) : null })
  const all = sections.flatMap((s) => s.stops).map(withDistance)
  const nearest = [...all].sort((a, b) => (a.distanceM ?? 0) - (b.distanceM ?? 0))[0]
  const open = chosen ?? (autoOpen && nearest ? [nearest.code] : [])
  const shown = open.filter((code) => all.some((s) => s.code === code))
  const { byStop, failed, nowMs, ageS } = useArrivals([...buses.map((p) => p.stop.code), ...shown])
  const heading = 'section mt-5'
  // The one that comes first on top, but not above those at stops you can walk to.
  const isFar = (p) => (position && metresBetween(position, p.stop) > FAR_M ? 1 : 0)
  const rows = buses
    .map((p) => {
      const times = byStop[p.stop.code]
      const live = coming(times?.services, nowMs).find((s) => s.no === p.no)
      return { p, times, service: live ?? { ...times?.services.find((s) => s.no === p.no), buses: [] } }
    })
    .sort((a, b) => isFar(a.p) - isFar(b.p) || (nextAt(a.service) === nextAt(b.service) ? 0 : nextAt(a.service) - nextAt(b.service)))

  return (
    <>
      <Freshness ageS={ageS} failed={failed} />
      {buses.length > 0 && (
        <section>
          <h2 className={heading}>{t('bus.mine')}</h2>
          <ul className="card mt-2 overflow-hidden">
            {rows.map(({ p, times, service }) => {
              return (
                <BusRow key={pinId(p)} no={p.no} service={service} stop={p.stop} place={p.stop.name} nowMs={nowMs} pinned onPin={() => pins.toggle(p)} status={times ? undefined : failed ? t('bus.noTime') : t('bus.loading')} />
              )
            })}
          </ul>
        </section>
      )}
      {sections
        .filter((s) => s.stops.length)
        .map((section, i) => (
          <section key={section.title ?? i}>
            {section.title && <h2 className={heading}>{section.title}</h2>}
            <ul className="mt-2 space-y-3">
              {section.stops.map(withDistance).map((s) => (
                <StopCard
                  key={s.code}
                  stop={s}
                  open={open.includes(s.code)}
                  onToggle={() => choose(open.includes(s.code) ? open.filter((c) => c !== s.code) : [...open, s.code].slice(-MAX_OPEN))}
                  saved={saved.has(s)}
                  onSave={() => saved.toggle(plainStop(s))}
                  times={byStop[s.code]}
                  failed={failed}
                  nowMs={nowMs}
                  nameOf={nameOf}
                  pins={pins}
                />
              ))}
            </ul>
          </section>
        ))}
    </>
  )
}
