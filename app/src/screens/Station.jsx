import { useMemo } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { clock, stopsNear } from '../busLogic.js'
import { BusBoard, Screen, usePins, useSavedStops, useStops } from '../components/busKit.jsx'
import { Badge, ExitSign, NextTrains, RailWait, StationNow, TrainStatus, tripUrl, useRail, useRailStatus } from '../components/railKit.jsx'
import Icon from '../components/Icon.jsx'
import { Access } from '../components/Wheelchair.jsx'
import { exitAccess } from '../../../src/access.js'
import { useWheelchair } from '../access.js'
import { useI18n } from '../i18n/index.jsx'
import { exitsOf } from '../exitLogic.js'
import { useExits } from '../exits.js'
import { distanceText } from '../format.js'
import { departures, hhmm, liftsAt } from '../railLogic.js'

const BUS_STOPS_M = 350
const EXIT_STOP_M = 200

// One station: how crowded, the next trains, the first and last ones, lifts, buses.
export default function Station() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const { t, lang } = useI18n()
  const rail = useRail()
  const status = useRailStatus()
  const { stops, nameOf } = useStops()
  const saved = useSavedStops()
  const pins = usePins()
  const { net, days } = rail
  const station = net?.byCode.get(params.get('code'))
  const groups = useMemo(() => (station ? departures(net, days.today, station.i) : []), [net, days, station])
  const buses = useMemo(() => (stops && station ? stopsNear(stops, station, BUS_STOPS_M, 4) : []), [stops, station])
  const all = useExits()
  // Each exit with the bus stop next to it, to tell them apart.
  const exits = useMemo(() => (station ? exitsOf(all, station).map((e) => ({ ...e, stop: stops && stopsNear(stops, e, EXIT_STOP_M, 1)[0] })) : []), [all, stops, station])
  const wheelchair = useWheelchair()
  const lifts = station ? liftsAt(station, status?.lifts) : []

  const broken = lifts.length > 0 && (
    <section className="mt-5 rounded-3xl bg-maybe-tint px-4 py-3 text-sm text-maybe dark:bg-maybe-deep dark:text-maybe-dark">
      <h2 className="font-bold">{t('rail.lift')}</h2>
      {lifts.map((l, i) => (
        <p key={i} className="mt-1 font-semibold" lang="en">
          {l}
        </p>
      ))}
    </section>
  )

  return (
    <Screen title={station?.name ?? t('tab.mrt')}>
      <button type="button" onClick={() => (history.state?.idx > 0 ? navigate(-1) : navigate('/mrt'))} className="link py-2 text-left">
        {t('common.back')}
      </button>
      {!net && <RailWait rail={rail} />}
      {net && !station && <p className="muted mt-3 font-semibold">{t('rail.unknown')}</p>}
      {station && (
        <>
          <StationNow station={station} status={status} />
          {/* First of all for someone who can't take the stairs. */}
          {wheelchair.on && broken}
          {status?.trains?.disrupted && <TrainStatus status={status} />}
          <Link to={tripUrl(station)} className="btn-main mt-4">
            <Icon name="directions" />
            {t('rail.go')}
          </Link>
          <h2 className="section mt-6">{t('rail.next')}</h2>
          <div className="card mt-2 overflow-hidden">
            <NextTrains rail={rail} station={station} />
          </div>
          <p className="muted mt-2 text-sm">{t('rail.note')}</p>
          {!wheelchair.on && broken}
          {groups.length > 0 && (
            <>
              <h2 className="section mt-6">{t('rail.firstLast')}</h2>
              <ul className="card mt-2 overflow-hidden">
                {groups.map((g) => {
                  const last = g.times[g.times.length - 1]
                  return (
                    <li key={`${g.line}/${g.next}`} className="flex items-center gap-2.5 border-t border-stone-100 px-4 py-2.5 first:border-t-0 dark:border-stone-800">
                      <Badge line={g.line} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-bold leading-snug">{t('bus.to', { place: g.towards })}</span>
                        <span className="block text-sm font-semibold tabular-nums leading-snug">
                          {clock(hhmm(g.times[0].at), lang)} – {clock(hhmm(last.at), lang)}
                        </span>
                        {/* The last train often stops short of the end of the line. */}
                        {last.to !== g.towards && <span className="block text-sm font-semibold leading-snug text-maybe dark:text-maybe-dark">{t('rail.lastTo', { place: last.to })}</span>}
                      </span>
                    </li>
                  )
                })}
              </ul>
            </>
          )}
          {exits.length > 0 && (
            <>
              <h2 className="section mt-6">{t('rail.exits')}</h2>
              <ul className="card mt-2 overflow-hidden">
                {exits.map((e) => (
                  <li key={`${e.code}/${e.lat}/${e.lng}`} className="flex items-center gap-3 border-t border-stone-100 px-4 py-2.5 first:border-t-0 dark:border-stone-800">
                    <span className="flex w-9 shrink-0 justify-center">
                      <ExitSign code={e.code} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{e.stop ? e.stop.name : t('rail.exitNoStop')}</span>
                      {wheelchair.data && <Access value={exitAccess(wheelchair.data, station.name, e.code)} />}
                    </span>
                    {e.stop && (
                      <span className="muted flex shrink-0 items-center gap-1 text-sm font-semibold tabular-nums">
                        <Icon name="bus" className="h-4 w-4" />
                        {distanceText(e.stop.distanceM)}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
              {wheelchair.on && <p className="muted mt-2 text-sm">{t(wheelchair.failed ? 'wheel.failed' : 'wheel.source')}</p>}
            </>
          )}
          {buses.length > 0 && <BusBoard id={`station/${station.codes[0]}`} sections={[{ title: t('rail.buses'), stops: buses }]} position={station} nameOf={nameOf} autoOpen={false} saved={saved} pins={pins} />}
        </>
      )}
    </Screen>
  )
}
