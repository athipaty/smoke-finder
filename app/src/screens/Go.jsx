import { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { transport } from '../api.js'
import { useArrivals } from '../arrivals.js'
import { arriveIn, bestRides, stopsNear } from '../busLogic.js'
import { BusRow, Freshness, coming, plainStop, usePins, useQuickPosition, useStops } from '../components/busKit.jsx'
import Icon from '../components/Icon.jsx'
import { distanceText } from '../format.js'
import { useGeo } from '../geo.jsx'
import { useI18n } from '../i18n/index.jsx'

const WALK_FROM_M = 500 // to a stop near you
const WALK_TO_M = 300 // from a stop near the one you want
const MAX_STOPS = 20 // the server's limit per side
const MAX_RIDES = 12

// "Which bus takes me there": buses from around you straight to a stop, or one
// a short walk from it, with the one that gets you there first on top.
export default function Go() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const location = useLocation()
  const { geo, locate } = useGeo()
  const { t } = useI18n()
  const position = useQuickPosition(geo.coords)
  const [tries, setTries] = useState(0)
  const { stops, failed: noStops, nameOf } = useStops(tries)
  const pins = usePins()
  const code = params.get('to')
  const target = stops?.find((s) => s.code === code)

  const from = useMemo(() => (stops && position ? stopsNear(stops, position, WALK_FROM_M, MAX_STOPS) : []), [stops, position])
  const to = useMemo(() => (target ? stopsNear(stops, target, WALK_TO_M, MAX_STOPS) : []), [stops, target])
  const here = position && target && stopsNear([target], position, WALK_TO_M).length > 0
  const ask = target && !here && from.length ? `${from.map((s) => s.code)}/${to.map((s) => s.code)}` : null
  const [found, setFound] = useState({ ask: null, buses: null, failed: false })
  useEffect(() => {
    if (!ask) return
    let cancelled = false
    const [a, b] = ask.split('/').map((x) => x.split(','))
    transport.direct(a, b).then(
      (r) => !cancelled && setFound({ ask, buses: r.buses, failed: false }),
      () => !cancelled && setFound({ ask, buses: null, failed: true }),
    )
    return () => {
      cancelled = true
    }
  }, [ask, tries])

  // While the position moves a little, the last answer stays on screen.
  const rides = useMemo(() => (found.buses ? bestRides(found.buses, from, to).slice(0, MAX_RIDES) : null), [found.buses, from, to])
  const { byStop, failed, nowMs, ageS } = useArrivals((rides ?? []).map((r) => r.from.code))
  const rows = (rides ?? [])
    .map((ride) => {
      const all = (byStop[ride.from.code]?.services ?? []).filter((s) => s.no === ride.no)
      // A stop can have the same number in both directions.
      const service = all.length > 1 ? all.find((s) => s.to === ride.end) ?? all[0] : all[0]
      const live = service && coming([service], nowMs)[0]
      return { ride, service: live ?? { ...service, buses: [] }, mins: arriveIn(ride, live?.buses ?? [], nowMs) }
    })
    .sort((a, b) => (a.mins === b.mins ? a.ride.cost - b.ride.cost : a.mins - b.mins))

  let message = null
  if (noStops && !stops) message = 'bus.stopsFailed'
  else if (stops && !target) message = 'go.unknown'
  else if (here) message = 'go.here'
  else if (stops && position && !from.length) message = 'go.noStops'
  else if (found.failed) message = 'bus.routeFailed'
  else if (rides && !rides.length) message = 'go.none'
  const needsPosition = !position && geo.status !== 'locating'

  return (
    <main className="screen">
      <div className="flex items-center gap-3">
        <button type="button" onClick={() => (location.key === 'default' ? navigate('/') : navigate(-1))} aria-label={t('common.back').replace('‹', '').trim()} className="btn-round shadow-card">
          <Icon name="back" className="h-6 w-6" strokeWidth={2.5} />
        </button>
        <h1 className="min-w-0 flex-1">
          <span className="muted block text-sm font-bold">{t('go.title')}</span>
          <span className="block text-xl font-black leading-tight">{target?.name ?? code}</span>
        </h1>
      </div>

      {needsPosition ? (
        <div className="mt-6">
          <p className="font-semibold">{geo.error ? t(`geo.${geo.error}`) : t('go.needsPosition')}</p>
          <button type="button" onClick={locate} className="btn-main mt-4 w-full">
            <Icon name="locate" />
            {t('common.useLocation')}
          </button>
        </div>
      ) : message ? (
        <div className="card mt-5 p-5">
          <p className="font-semibold" role="status">
            {t(message)}
          </p>
          {(message === 'bus.stopsFailed' || message === 'bus.routeFailed') && (
            <button type="button" onClick={() => setTries((n) => n + 1)} className="btn-soft mt-3">
              <Icon name="refresh" />
              {t('near.refresh')}
            </button>
          )}
        </div>
      ) : !rides ? (
        <p className="muted mt-5 font-semibold" role="status">
          {position ? t('bus.loading') : t('common.locating')}
        </p>
      ) : (
        <>
          <Freshness ageS={ageS} failed={failed} />
          <ul className="card mt-3 overflow-hidden">
            {rows.map(({ ride, service }) => {
              const pin = { no: ride.no, stop: plainStop(ride.from) }
              return (
                <BusRow
                  key={ride.no}
                  no={ride.no}
                  service={service}
                  stop={ride.from}
                  place={ride.from.name}
                  detail={`${t('go.walk', { d: distanceText(ride.from.distanceM) })} · ${t(ride.stops === 1 ? 'go.off1' : 'go.off', { n: ride.stops, place: ride.to.name })}`}
                  nowMs={nowMs}
                  pinned={pins.has(pin)}
                  onPin={() => pins.toggle(pin)}
                  status={byStop[ride.from.code] ? undefined : failed ? t('bus.noTime') : t('bus.loading')}
                />
              )
            })}
          </ul>
          <p className="muted mt-3 text-sm font-semibold">{t('go.note')}</p>
        </>
      )}
    </main>
  )
}
