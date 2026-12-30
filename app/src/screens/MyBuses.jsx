import { Link } from 'react-router-dom'
import { useBusAlerts } from '../busAlerts.js'
import { BusBoard, Screen, busUrl, usePins, useQuickPosition, useSavedStops, useStops } from '../components/busKit.jsx'
import Icon from '../components/Icon.jsx'
import { metresBetween } from '../format.js'
import { useGeo } from '../geo.jsx'
import { useI18n } from '../i18n/index.jsx'

// Pinned buses, saved stops and the alerts that are on. Works without a position.
export default function MyBuses() {
  const { geo } = useGeo()
  const { t } = useI18n()
  const position = useQuickPosition(geo.coords)
  const { nameOf } = useStops()
  const saved = useSavedStops()
  const pins = usePins()
  const { alerts, turnOff } = useBusAlerts()
  const near = (point) => (position ? metresBetween(position, point) : 0)
  const buses = [...pins.items].sort((a, b) => near(a.stop) - near(b.stop))
  const stops = [...saved.items].sort((a, b) => near(a) - near(b))

  return (
    <Screen title={t('bus.mine')}>
      {alerts.length > 0 && (
        <section className="mt-4">
          <h2 className="sr-only">{t('bus.alerts')}</h2>
          <ul className="space-y-2">
            {alerts.map((a) => (
              <li key={`${a.stop}/${a.no}`} className="flex items-center gap-3 rounded-3xl bg-go-tint py-2 pl-4 pr-2 text-go dark:bg-go-deep dark:text-go-dark">
                <Icon name="bell" filled />
                <Link to={busUrl(a.no, a.stop)} className="min-w-0 flex-1 py-1 leading-snug">
                  <span className="block font-extrabold">
                    {t('bus.number', { no: a.no })} · {t('bus.alertBefore', { n: a.minutes })}
                  </span>
                  <span className="block truncate text-sm font-semibold">{a.stopName}</span>
                </Link>
                <button type="button" onClick={() => turnOff(a).catch(() => {})} aria-label={t('bus.alertCancel', { no: a.no })} className="flex h-11 w-11 items-center justify-center">
                  <Icon name="close" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {buses.length || stops.length ? (
        <BusBoard id="my" buses={buses} sections={[{ title: t('bus.saved'), stops }]} position={position} nameOf={nameOf} autoOpen={!buses.length} saved={saved} pins={pins} />
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center py-8 text-center">
          <span className="flex h-24 w-24 items-center justify-center rounded-full bg-go-tint text-go dark:bg-go-deep dark:text-go-dark">
            <Icon name="pushpin" className="h-11 w-11" />
          </span>
          <h2 className="mt-5 text-2xl font-black">{t('bus.mineEmpty')}</h2>
          <p className="muted mt-2 max-w-xs font-semibold">{t('bus.mineEmptyBody')}</p>
          <Link to="/" className="btn-main mt-6">
            {t('bus.findStops')}
          </Link>
        </div>
      )}
    </Screen>
  )
}
