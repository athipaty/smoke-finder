import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { transport } from '../api.js'
import { notReady } from '../arrivals.js'
import { stopsNear } from '../busLogic.js'
import { BusBoard, Screen, TrainAlert, goUrl, usePins, useQuickPosition, useSavedStops, useStops } from '../components/busKit.jsx'
import Icon from '../components/Icon.jsx'
import { metresBetween } from '../format.js'
import { useGeo } from '../geo.jsx'
import { useI18n } from '../i18n/index.jsx'
import { load, KEYS } from '../storage.js'

const RADIUS_M = 500
const PIN_NEAR_M = 1000 // pinned buses this close come first here; all are in My buses

function PlanLink() {
  const { t } = useI18n()
  return (
    <Link to="/plan" className="card mt-3 flex min-h-[3.25rem] items-center gap-3 rounded-full px-4 font-bold active:opacity-70">
      <Icon name="search" className="h-5 w-5 text-go dark:text-go-dark" />
      {t('plan.open')}
    </Link>
  )
}

// First screen: the stops around you, the nearest one already open.
export default function Nearby() {
  const { geo, locate } = useGeo()
  const { t } = useI18n()
  const position = useQuickPosition(geo.coords)
  const { stops, nameOf } = useStops(geo.at)
  const [near, setNear] = useState({ status: 'idle', stops: [] }) // from the server, until the list is on the phone
  const saved = useSavedStops()
  const pins = usePins()

  // Asks by itself only when it was allowed before; the first time there's a button.
  useEffect(() => {
    if (geo.status === 'idle' && load(KEYS.locationAllowed)) locate()
  }, [geo.status, locate])

  useEffect(() => {
    if (stops || !position) return
    let cancelled = false
    setNear({ status: 'loading', stops: [] })
    transport
      .stops(position)
      .then((r) => !cancelled && setNear({ status: 'done', stops: r.stops }))
      .catch((err) => !cancelled && setNear({ status: notReady(err) ? 'notReady' : 'failed', stops: [] }))
    return () => {
      cancelled = true
    }
  }, [stops, position, geo.at])

  const around = useMemo(() => (stops && position ? stopsNear(stops, position, RADIUS_M) : near.stops), [stops, position, near.stops])
  const status = stops && position ? 'done' : near.status

  if (!position && geo.status !== 'locating' && (geo.error || !load(KEYS.locationAllowed))) {
    return (
      <Screen title={t('bus.title')}>
        <TrainAlert />
        <PlanLink />
        <div className="flex flex-1 flex-col items-center justify-center py-8 text-center">
          <span className="flex h-28 w-28 items-center justify-center rounded-full bg-go-tint text-go ring-[14px] ring-go/10 dark:bg-go-deep dark:text-go-dark dark:ring-go-dark/10">
            <Icon name="bus" className="h-14 w-14" />
          </span>
          <h2 className="mt-8 max-w-xs text-balance text-2xl font-black leading-tight">{t('bus.welcome')}</h2>
          <p className={`mt-2 max-w-xs font-semibold ${geo.error ? 'text-stop dark:text-stop-dark' : 'muted'}`} role={geo.error ? 'alert' : undefined}>
            {geo.error ? t(`geo.${geo.error}`) : t('bus.welcomeBody')}
          </p>
          <button type="button" onClick={locate} className="btn-main mt-6 w-full max-w-xs text-lg">
            <Icon name="locate" />
            {t('common.useLocation')}
          </button>
          <Link to="/search" className="link mt-2 px-4 py-3">
            {t('bus.orSearch')}
          </Link>
        </div>
      </Screen>
    )
  }

  const nearPins = position ? pins.items.filter((p) => metresBetween(position, p.stop) <= PIN_NEAR_M) : pins.items
  const busy = !position || status === 'loading' || status === 'idle'
  return (
    <Screen
      title={t('bus.title')}
      action={
        <button type="button" onClick={locate} disabled={geo.status === 'locating'} aria-label={t('near.refresh')} className="btn-round shadow-card">
          <Icon name="locate" className={`h-5 w-5 ${geo.status === 'locating' ? 'animate-pulse' : ''}`} />
        </button>
      }
    >
      <TrainAlert />
      <PlanLink />
      {saved.items.length > 0 && (
        <nav aria-label={t('go.quick')} className="-mx-4 mt-3 flex items-center gap-2 overflow-x-auto px-4 pb-1">
          <span className="shrink-0 text-sm font-extrabold">{t('go.quick')}</span>
          {saved.items.map((s) => (
            <Link key={s.code} to={goUrl(s.code)} className="chip shrink-0 whitespace-nowrap bg-white dark:bg-stone-900">
              {s.name}
            </Link>
          ))}
        </nav>
      )}
      <BusBoard id="near" buses={nearPins} sections={[{ title: t('bus.nearby'), stops: around }]} position={position} nameOf={nameOf} saved={saved} pins={pins} />
      {busy && (
        <p className="muted mt-5 font-semibold" role="status">
          {position ? t('bus.loading') : t('common.locating')}
        </p>
      )}
      {(status === 'failed' || status === 'notReady') && (
        <p className="mt-5 font-semibold text-stop dark:text-stop-dark" role="alert">
          {t(status === 'failed' ? 'bus.stopsFailed' : 'bus.notReady')}
        </p>
      )}
      {status === 'done' && !around.length && <p className="muted mt-5 font-semibold">{t('bus.noneNearby', { m: RADIUS_M })}</p>}
      {around.length > 0 && (
        <div className="muted mt-4 space-y-1 text-xs">
          {!pins.items.length && <p className="text-sm font-semibold">{t('bus.pinHint')}</p>}
          <p>{t('bus.source')}</p>
        </div>
      )}
    </Screen>
  )
}
