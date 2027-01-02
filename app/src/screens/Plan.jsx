import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { transport } from '../api.js'
import { useArrivals } from '../arrivals.js'
import { msLeft } from '../busLogic.js'
import { Screen, busUrl, useQuickPosition } from '../components/busKit.jsx'
import Icon from '../components/Icon.jsx'
import PlacePicker from '../components/PlacePicker.jsx'
import { Access } from '../components/Wheelchair.jsx'
import { exitAccess, friendlyExits } from '../../../src/access.js'
import { useWheelchair } from '../access.js'
import { tripExits } from '../exitLogic.js'
import { useExits } from '../exits.js'
import { Badge, ExitSign, useRail } from '../components/railKit.jsx'
import { distanceText } from '../format.js'
import { useGeo } from '../geo.jsx'
import { useI18n } from '../i18n/index.jsx'
import { changes, endingAt, firstRide, liveTrips, nextRides, samePlace, stopCodeOf, trainsGone, withoutTrains } from '../planLogic.js'
import { recentPlaces, rememberPlace } from '../places.js'
import { lineOf } from '../railLogic.js'
import { load, save, KEYS } from '../storage.js'

const NoMap = () => null // without signal the rest still works
const TripMap = lazy(() => import('../components/TripMap.jsx').catch(() => ({ default: NoMap })))

// Kept while the app is open, not in the address: a place someone goes to is
// nobody else's business.
let last = { from: null, to: null, start: null, trips: null, busOnly: false, stop: null }
let usedKey = null // the visit whose place to go to was taken over

const HOUR_MS = 3_600_000
const wayOf = (trip) => trip.legs.map((l) => `${l.no}@${l.from.code}`).join('>')
const minutes = (ms) => Math.max(1, Math.round(ms / 60_000))

const BusNo = ({ no }) => <span className="inline-block shrink-0 rounded-md bg-go px-2 py-0.5 text-sm font-black leading-tight tabular-nums text-white dark:bg-go-deep dark:text-go-dark">{no}</span>
const Ride = ({ leg }) => (leg.mode === 'bus' ? <BusNo no={leg.no} /> : <Badge line={lineOf(leg.no)}>{leg.no}</Badge>)

// Two buttons, one of them on; `label` is read out, and seen when `shown`.
function Choice({ label, shown, value, onChoose, options }) {
  return (
    <div role="group" aria-label={label} className="mt-3">
      {shown && <p className="muted mb-1.5 text-sm font-semibold">{label}</p>}
      <div className="flex gap-2">
        {options.map((text, i) => (
          <button key={text} type="button" aria-pressed={value === Boolean(i)} onClick={() => onChoose(Boolean(i))} className={`chip min-w-0 flex-1 shrink justify-center text-center leading-tight ${value === Boolean(i) ? 'chip-on' : 'bg-white dark:bg-stone-900'}`}>
            {text}
          </button>
        ))}
      </div>
    </div>
  )
}

// From one place to another by bus, MRT and on foot: the three fastest ways.
export default function Plan() {
  const navigate = useNavigate()
  const { geo, locate } = useGeo()
  const { t, lang } = useI18n()
  const position = useQuickPosition(geo.coords)
  // Chosen in the Search tab or at a bus stop: go there from here. Once for
  // every time it's chosen, so coming back from a bus keeps what is there.
  const { key, state } = useLocation()
  const asked = state?.to
  if (asked && key !== usedKey) last = { ...last, from: null, to: asked, start: null, trips: null }
  usedKey = key
  const [from, setFrom] = useState(last.from) // null: where you are
  const [to, setTo] = useState(last.to)
  const [editing, setEditing] = useState(last.to ? null : 'to')
  const [recent, setRecent] = useState(recentPlaces)
  const [found, setFound] = useState({ trips: last.trips, start: last.start, error: null })
  const [open, setOpen] = useState(null) // which one, by its wayOf(); all three short at first, to compare
  const [tries, setTries] = useState(0)
  const [busOnly, setBusOnly] = useState(() => load(KEYS.planBusOnly) === '1')
  const [exact, setExact] = useState(() => load(KEYS.planExact) === '1')
  const code = stopCodeOf(to)
  const stop = exact ? code : null // the only stop to get off at

  useEffect(() => {
    if (!from && !position && geo.status === 'idle' && load(KEYS.locationAllowed)) locate()
  }, [from, position, geo.status, locate])

  // Where you are when you ask; walking on doesn't change the trips under your finger.
  const ready = Boolean(to && (from || position))
  useEffect(() => {
    if (!ready || (last.trips && !tries && samePlace(last.to, to) && last.from === from && last.busOnly === busOnly && last.stop === stop)) return
    let cancelled = false
    const start = from ?? { name: '', lat: position.lat, lng: position.lng }
    setFound({ trips: null, start, error: null })
    setOpen(null)
    transport.plan(start, to, busOnly, stop).then(
      (answer) => {
        if (cancelled) return
        // A server from before these choices names other trips too.
        const wanted = busOnly ? withoutTrains(answer.trips) : answer.trips
        const trips = stop ? endingAt(wanted, stop) : wanted
        last = { from, to, start, trips, busOnly, stop }
        setFound({ trips, start, error: null })
      },
      (err) => !cancelled && setFound({ trips: null, start, error: err.offline ? err.message : t(err.body?.code === 'busy' || err.status === 429 ? 'plan.busy' : 'plan.failed') }),
    )
    return () => {
      cancelled = true
    }
  }, [ready, from, to, tries, busOnly, stop])

  // Live times at the first bus stop of every trip, and at all stops of the open one.
  const codes = useMemo(() => {
    const busAt = (legs) => legs.filter((l) => l?.mode === 'bus' && l.from.code).map((l) => l.from.code)
    return busAt([...(found.trips ?? []).map(firstRide), ...(open ? open.split('>').map((x) => ({ mode: 'bus', from: { code: x.split('@')[1] } })).filter((l) => /^\d{5}$/.test(l.from.code)) : [])]).slice(0, 15)
  }, [found.trips, open])
  const { net, days } = useRail()
  const exits = useExits()
  const wheelchair = useWheelchair()
  const friendly = wheelchair.data && ((name) => friendlyExits(wheelchair.data, name))
  const rail = useMemo(() => net && days && { net, day: days.today, tomorrow: days.tomorrow, midnight: days.midnight }, [net, days])
  const { byStop, nowMs } = useArrivals(codes)
  // Trips you can still make first; OneMap also names trains that no longer run.
  const trips = found.trips && liveTrips(found.trips, byStop, nowMs)
    .map((trip) => {
      const next = nextRides(trip, byStop, rail, nowMs)
      return { trip, next, gone: trainsGone(trip, next) }
    })
    .sort((a, b) => !!a.gone - !!b.gone)
  const clock = (ms) => new Date(ms).toLocaleTimeString(lang === 'th' ? 'th-TH' : `${lang}-SG`, { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Singapore' })

  const pick = (place) => {
    if (place) {
      setRecent(rememberPlace(place))
    }
    last = { ...last, trips: null }
    if (editing === 'from') setFrom(place)
    else setTo(place)
    setEditing(null)
  }
  const chooseBus = (only) => {
    save(KEYS.planBusOnly, only ? '1' : '0')
    setBusOnly(only)
  }
  const chooseStop = (only) => {
    save(KEYS.planExact, only ? '1' : '0')
    setExact(only)
  }
  const swap = () => {
    if (!to) return
    const start = from ?? (position && { name: t('plan.here'), lat: position.lat, lng: position.lng })
    if (!start) return
    last = { ...last, trips: null }
    setFrom(to)
    setTo(start)
  }
  const end = (which, name, detail) => (
    <button type="button" aria-expanded={editing === which} onClick={() => setEditing(editing === which ? null : which)} className="flex min-h-[3.75rem] w-full items-center gap-3 px-4 py-2 text-left active:opacity-70">
      <span className="muted w-14 shrink-0 text-sm font-semibold">{t(`rail.${which}`)}</span>
      <span className="min-w-0 flex-1">
        <span className={`block truncate font-extrabold leading-snug ${name ? '' : 'muted'}`}>{name ?? t('plan.choose')}</span>
        {detail && <span className="muted block truncate text-sm font-semibold leading-snug">{detail}</span>}
      </span>
    </button>
  )

  return (
    <Screen title={t('plan.title')}>
      <button type="button" onClick={() => (history.state?.idx > 0 ? navigate(-1) : navigate('/'))} className="link py-2 text-left">
        {t('common.back')}
      </button>
      <div className="card flex items-center overflow-hidden">
        <div className="min-w-0 flex-1 divide-y divide-stone-100 dark:divide-stone-800">
          {end('from', from?.name ?? t('plan.here'), from?.detail)}
          {end('to', to?.name, to?.detail)}
        </div>
        <button type="button" aria-label={t('rail.swap')} onClick={swap} disabled={!to} className="link flex h-14 w-12 shrink-0 items-center justify-center text-2xl disabled:opacity-40">
          ⇅
        </button>
      </div>
      {!editing && <Choice label={t('plan.title')} value={busOnly} onChoose={chooseBus} options={[t('plan.all'), t('plan.busOnly')]} />}
      {!editing && code && <Choice label={t('plan.getOff')} shown value={exact} onChoose={chooseStop} options={[t('plan.anyStop'), t('plan.thisStop')]} />}

      {editing ? (
        <PlacePicker key={editing} label={t('plan.search')} position={position} recent={recent} here={editing === 'from'} onMap={editing === 'to'} onPick={pick} />
      ) : !to ? null : !from && !position ? (
        <div className="mt-5">
          <p className="font-semibold" role="status">
            {geo.status === 'locating' ? t('common.locating') : geo.error ? t(`geo.${geo.error}`) : t('plan.needsPosition')}
          </p>
          {geo.status !== 'locating' && (
            <button type="button" onClick={locate} className="btn-main mt-4 w-full">
              <Icon name="locate" />
              {t('common.useLocation')}
            </button>
          )}
        </div>
      ) : found.error ? (
        <div className="card mt-4 p-5">
          <p className="font-semibold" role="alert">
            {found.error}
          </p>
          <button type="button" onClick={() => setTries((n) => n + 1)} className="btn-soft mt-3">
            <Icon name="refresh" />
            {t('near.refresh')}
          </button>
        </div>
      ) : !trips ? (
        <div role="status" className="mt-4">
          <p className="muted font-semibold">{t('plan.finding')}</p>
          {[0, 1, 2].map((i) => (
            <span key={i} className="mt-3 block h-24 animate-pulse rounded-3xl bg-stone-100 dark:bg-stone-800" aria-hidden="true" />
          ))}
        </div>
      ) : !trips.length ? (
        <p className="mt-5 font-semibold">{t(stop ? 'plan.noneStop' : busOnly ? 'plan.noneBus' : 'plan.none')}</p>
      ) : (
        <>
          <div className="mt-5 flex items-center justify-between">
            <h2 className="section">{t(trips.length === 1 ? 'plan.way' : 'plan.ways', { n: trips.length })}</h2>
            <button type="button" onClick={() => setTries((n) => n + 1)} aria-label={t('near.refresh')} className="link flex h-11 w-11 items-center justify-center">
              <Icon name="refresh" />
            </button>
          </div>
          {wheelchair.on && <p className="mb-3 rounded-3xl bg-maybe-tint px-4 py-3 text-sm font-semibold text-maybe dark:bg-maybe-deep dark:text-maybe-dark">{t('wheel.trips')}</p>}
          <ul className="mt-1 space-y-3">
            {trips.map(({ trip, next, gone }, i) => (
              <Trip key={wayOf(trip)} trip={trip} exits={tripExits(exits, trip, found.start, to, friendly)} access={wheelchair.data} next={next} gone={gone} fastest={i === 0 && !gone && trips.length > 1} open={open === wayOf(trip)} onToggle={() => setOpen(open === wayOf(trip) ? null : wayOf(trip))} nowMs={nowMs} clock={clock} from={found.start} to={to} />
            ))}
          </ul>
          <p className="muted mt-4 text-sm">
            {t('plan.note')}
            {trips.some(({ trip }) => trip.approx) && ` ${t('plan.approx')}`}
          </p>
        </>
      )}
    </Screen>
  )
}

// "Next: 3, 9, 15 min" from where you are now; clock times for a later ride.
function NextTimes({ times, first, mode, nowMs, clock }) {
  const { t } = useI18n()
  if (!times?.length) return null
  const text = first && times[times.length - 1].at - nowMs < HOUR_MS
    ? t('common.min', { n: times.map((x) => Math.max(0, Math.floor((x.at - nowMs) / 60_000))).join(', ') })
    : times.map((x) => clock(x.at)).join(', ')
  const live = times.every((x) => x.live)
  return (
    <span className={`mt-0.5 block text-sm font-bold leading-snug tabular-nums ${live ? 'text-go dark:text-go-dark' : ''}`}>
      {t(mode === 'bus' ? 'plan.nextBus' : 'plan.nextTrain', { times: text })}
      <span className="muted font-semibold"> · {t(live ? 'plan.live' : 'plan.timetable')}</span>
    </span>
  )
}

// "Take exit [B]" after the train, "Go in at exit [4]" before it.
function ExitLine({ exit, access }) {
  const { t } = useI18n()
  const [before, after] = t(exit.way === 'out' ? 'plan.exitOut' : 'plan.exitIn', { exit: '|' }).split('|')
  return (
    <span className="my-0.5 block">
      <span className="flex items-center gap-1.5 font-extrabold">
        {before}
        <ExitSign code={exit.code} />
        {after}
      </span>
      {access && <Access value={exitAccess(access, exit.station, exit.code)} />}
    </span>
  )
}

function Trip({ trip, exits, access, next: rides, gone, fastest, open, onToggle, nowMs, clock, from, to }) {
  const { t } = useI18n()
  const navigate = useNavigate()
  const ride = firstRide(trip)
  const n = changes(trip)
  const train = ride?.mode === 'rail' && rides[trip.legs.indexOf(ride)]?.[0]
  const wait = trip.bus && Math.max(0, Math.floor(msLeft(trip.bus, nowMs) / 60_000))
  const facts = [ride && (n === 0 ? t('rail.direct') : n === 1 ? t('rail.change1') : t('rail.changes', { n })), trip.fare && `$${trip.fare.toFixed(2)}`, trip.walkM > 0 && t('go.walk', { d: distanceText(trip.walkM) })]
  return (
    <li className="card overflow-hidden">
      <button type="button" onClick={onToggle} aria-expanded={open} className="block w-full px-4 py-3.5 text-left active:opacity-70">
        <span className="flex items-center gap-2">
          <span className="whitespace-nowrap text-2xl font-black tabular-nums">{trip.approx && '~'}{t('common.min', { n: minutes(trip.arrive - nowMs) })}</span>
          {fastest && <span className="rounded-full bg-go-tint px-2.5 py-1 text-xs font-extrabold text-go dark:bg-go-deep dark:text-go-dark">{t('plan.fastest')}</span>}
          <span className="muted ml-auto text-right text-sm font-semibold tabular-nums">{t('rail.arrive', { time: `${trip.approx ? '~' : ''}${clock(trip.arrive)}` })}</span>
        </span>
        <span className="mt-2 flex flex-wrap items-center gap-x-1.5 gap-y-1.5">
          {trip.legs
            .filter((l) => l.mode !== 'walk' || l.end - l.start >= 60_000)
            .map((l, i) => (
              <span key={i} className="flex items-center gap-1.5">
                {i > 0 && <Icon name="next" className="h-3.5 w-3.5 text-stone-400" />}
                {l.mode === 'walk' ? (
                  <span className="muted flex items-center text-sm font-bold tabular-nums">
                    <Icon name="walk" className="h-4 w-4" />
                    {minutes(l.end - l.start)}
                  </span>
                ) : (
                  <Ride leg={l} />
                )}
              </span>
            ))}
        </span>
        <span className="muted mt-1.5 block text-sm font-semibold">{facts.filter(Boolean).join(' · ')}</span>
        {trip.bus && <span className="mt-0.5 block text-sm font-bold text-go dark:text-go-dark">{wait < 1 ? t('plan.busNow', { no: ride.no }) : t('plan.busIn', { no: ride.no, n: wait })}</span>}
        {gone && <span className="mt-0.5 block text-sm font-bold text-stop dark:text-stop-dark">{t('plan.trainsGone', { line: gone.no, place: gone.from.name })}</span>}
        {train && train.at - nowMs < HOUR_MS && !gone && <span className="mt-0.5 block text-sm font-bold">{t('plan.trainIn', { line: ride.no, n: Math.max(0, Math.floor((train.at - nowMs) / 60_000)) })}</span>}
        {trip.bus === null && <span className="mt-0.5 block text-sm font-bold text-stop dark:text-stop-dark">{t('plan.busNone', { no: ride.no })}</span>}
      </button>
      {open && (
        <>
          <ol className="space-y-3 border-t border-stone-100 px-4 py-3.5 dark:border-stone-800">
            {trip.legs.map((l, i) => {
              const next = trip.legs[i + 1]
              return (
                <li key={i} className="flex gap-3">
                  <span className="flex w-12 shrink-0 justify-center pt-0.5">{l.mode === 'walk' ? <Icon name="walk" /> : <Ride leg={l} />}</span>
                  <span className="min-w-0 flex-1">
                    {l.mode === 'walk' ? (
                      <span className="block font-semibold leading-snug">
                        {exits[i]?.way === 'out' && <ExitLine exit={exits[i]} access={access} />}
                        {t('rail.walkTo', { n: minutes(l.end - l.start), place: next ? next.from.name : to.name })}
                        {exits[i]?.way === 'in' && <ExitLine exit={exits[i]} access={access} />}
                      </span>
                    ) : (
                      <>
                        <span className="block font-extrabold leading-snug">{l.from.name}</span>
                        <span className="block text-sm font-semibold leading-snug">{t(l.stops === 1 ? 'go.off1' : 'go.off', { n: l.stops, place: l.to.name })}</span>
                        <span className="muted block text-sm font-semibold leading-snug">{t('common.min', { n: minutes(l.end - l.start) })}</span>
                        <NextTimes times={rides[i]} first={l === ride} mode={l.mode} nowMs={nowMs} clock={clock} />
                        {l.mode === 'bus' && l.from.code && (
                          <button type="button" onClick={() => navigate(busUrl(l.no, l.from.code))} className="link py-1.5 text-sm">
                            {t('plan.busTimes', { no: l.no })}
                          </button>
                        )}
                      </>
                    )}
                  </span>
                </li>
              )
            })}
          </ol>
          <Suspense fallback={<div className="h-[45dvh] animate-pulse bg-stone-100 dark:bg-stone-800" />}>
            <TripMap trip={trip} from={from} to={to} exits={exits} />
          </Suspense>
        </>
      )}
    </li>
  )
}
