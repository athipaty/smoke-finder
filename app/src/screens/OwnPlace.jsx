import { Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { Screen, useQuickPosition } from '../components/busKit.jsx'
import PlacePicker from '../components/PlacePicker.jsx'
import { useGeo } from '../geo.jsx'
import { useI18n } from '../i18n/index.jsx'
import { OWN, recentPlaces, setOwnPlace } from '../places.js'

// Choose where home or work is: /place?set=home
export default function OwnPlace() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const location = useLocation()
  const { geo } = useGeo()
  const { t } = useI18n()
  const position = useQuickPosition(geo.coords)
  const which = params.get('set')
  if (!OWN.includes(which)) return <Navigate to="/" replace />
  const back = () => (location.key === 'default' ? navigate('/') : navigate(-1))
  return (
    <Screen title={t(`place.${which}`)}>
      <button type="button" onClick={back} className="link self-start py-2 pr-4 text-left">
        {t('common.back')}
      </button>
      <p className="muted text-sm font-semibold">{t('place.note')}</p>
      <PlacePicker
        label={t('plan.search')}
        position={position}
        recent={recentPlaces()}
        own={false}
        onPick={(place) => {
          setOwnPlace(which, place)
          back()
        }}
      />
    </Screen>
  )
}
