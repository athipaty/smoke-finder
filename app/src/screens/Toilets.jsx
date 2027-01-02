import { useEffect, useMemo } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useWheelchair } from '../access.js'
import { Screen, useQuickPosition, useStops } from '../components/busKit.jsx'
import { PlaceRow } from '../components/PlacePicker.jsx'
import Icon from '../components/Icon.jsx'
import { distanceText } from '../format.js'
import { useGeo } from '../geo.jsx'
import { useI18n } from '../i18n/index.jsx'
import { rememberPlace } from '../places.js'
import { load, KEYS } from '../storage.js'
import { nearestToilets, toiletPlace } from '../toilets.js'

const SHOWN = 15

// The nearest toilets for wheelchairs; tapping one shows the way there.
export default function Toilets() {
  const { t } = useI18n()
  const navigate = useNavigate()
  const { key } = useLocation()
  const { geo, locate } = useGeo()
  const position = useQuickPosition(geo.coords)
  const { stops } = useStops()
  const { on, data, failed } = useWheelchair()
  useEffect(() => {
    if (geo.status === 'idle' && load(KEYS.locationAllowed)) locate()
  }, [geo.status, locate])
  const list = useMemo(() => (data && position ? nearestToilets(data.toilets, position, SHOWN) : []), [data, position])
  const go = (place) => {
    rememberPlace(place)
    navigate('/plan', { state: { to: place } })
  }
  return (
    <Screen title={t('wheel.toilets')}>
      <button type="button" onClick={() => (key === 'default' ? navigate('/') : navigate(-1))} className="link self-start py-2 pr-4 text-left">
        {t('common.back')}
      </button>
      {!on ? (
        <p className="mt-3 font-semibold">{t('wheel.turnOn')}</p>
      ) : failed ? (
        <p className="mt-3 font-semibold text-stop dark:text-stop-dark" role="alert">{t('wheel.failed')}</p>
      ) : !position ? (
        geo.status === 'locating' ? (
          <p className="muted mt-3 font-semibold" role="status">{t('common.locating')}</p>
        ) : (
          <>
            {geo.error && <p className="mt-3 font-semibold text-stop dark:text-stop-dark" role="alert">{t(`geo.${geo.error}`)}</p>}
            <button type="button" onClick={locate} className="btn-main mt-4">
              <Icon name="locate" />
              {t('common.useLocation')}
            </button>
          </>
        )
      ) : (
        <ul className="card mt-2 overflow-hidden">
          {list.map((toilet) => {
            const place = toiletPlace(toilet, stops, t)
            return <PlaceRow key={`${toilet.lat}/${toilet.lng}/${toilet.name}`} icon="wheelchair" name={place.name} detail={place.detail} far={distanceText(toilet.distanceM)} onClick={() => go(place)} />
          })}
        </ul>
      )}
      <p className="muted mt-4 text-sm">{t('wheel.source')}</p>
    </Screen>
  )
}
