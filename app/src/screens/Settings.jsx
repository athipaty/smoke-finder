import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import InstallCard from '../components/InstallCard.jsx'
import Icon from '../components/Icon.jsx'
import { TrainAlert } from '../components/busKit.jsx'
import { OWN, ownPlace, ownPlaceUrl, setOwnPlace } from '../places.js'
import { wheelchairOn } from '../access.js'
import { save, KEYS } from '../storage.js'
import { LanguagePicker, useI18n } from '../i18n/index.jsx'

export default function Settings() {
  const { t } = useI18n()
  const navigate = useNavigate()
  const location = useLocation()
  const [own, setOwn] = useState(() => OWN.map((which) => ({ which, place: ownPlace(which) })))
  const [wheelchair, setWheelchair] = useState(wheelchairOn)
  const switchWheelchair = () => {
    save(KEYS.wheelchair, wheelchair ? '0' : '1')
    setWheelchair(!wheelchair)
  }
  const remove = (which) => {
    setOwnPlace(which, null)
    setOwn(own.map((x) => (x.which === which ? { which, place: null } : x)))
  }
  const row = 'flex items-center gap-3 px-4 py-4 font-bold'
  return (
    <main className="screen">
      <button type="button" onClick={() => (location.key === 'default' ? navigate('/') : navigate(-1))} className="link self-start py-2 pr-4">
        {t('common.back')}
      </button>
      <h1 className="title mt-1">{t('settings.title')}</h1>
      <div className="card mt-4 divide-y divide-stone-100 dark:divide-stone-800">
        <div className={`${row} justify-between py-3`}>
          <span>{t('common.language')}</span>
          <LanguagePicker />
        </div>
        <button type="button" role="switch" aria-checked={wheelchair} onClick={switchWheelchair} className={`${row} w-full text-left`}>
          <Icon name="wheelchair" className="h-5 w-5 text-go dark:text-go-dark" />
          <span className="min-w-0 flex-1">
            <span className="block">{t('wheel.title')}</span>
            <span className="muted block text-sm font-semibold leading-snug">{t('wheel.about')}</span>
          </span>
          <span aria-hidden="true" className={`flex h-7 w-12 shrink-0 items-center rounded-full p-1 transition-colors ${wheelchair ? 'justify-end bg-go dark:bg-go-dark' : 'bg-stone-300 dark:bg-stone-700'}`}>
            <span className="h-5 w-5 rounded-full bg-white shadow" />
          </span>
        </button>
        {own.map(({ which, place }) => (
          <div key={which} className="flex items-center">
            <Link to={ownPlaceUrl(which)} className={`${row} min-w-0 flex-1`}>
              <Icon name={which} className="h-5 w-5 text-go dark:text-go-dark" />
              <span className="min-w-0 flex-1">
                <span className="block">{t(`place.${which}`)}</span>
                <span className={`block truncate text-sm font-semibold ${place ? 'muted' : 'text-go dark:text-go-dark'}`}>{place?.name ?? t('place.set')}</span>
              </span>
            </Link>
            {place && (
              <button type="button" onClick={() => remove(which)} aria-label={t('place.remove', { place: t(`place.${which}`) })} className="muted flex h-12 w-12 shrink-0 items-center justify-center">
                <Icon name="close" />
              </button>
            )}
          </div>
        ))}
        <div className="px-4 py-4">
          <h2 className="mb-1 flex items-center gap-3 font-bold">
            <Icon name="train" className="h-5 w-5 text-go dark:text-go-dark" />
            {t('settings.trains')}
          </h2>
          <TrainAlert quiet={false} />
        </div>
        <Link to="/report" state={{ kind: 'app' }} className={row}>
          <Icon name="flag" className="h-5 w-5 text-go dark:text-go-dark" />
          <span className="flex-1">{t('report.title')}</span>
          <Icon name="next" className="h-5 w-5 text-stone-400" />
        </Link>
        <Link to="/privacy" className={row}>
          <Icon name="lock" className="h-5 w-5 text-go dark:text-go-dark" />
          <span className="flex-1">{t('privacy.title')}</span>
          <Icon name="next" className="h-5 w-5 text-stone-400" />
        </Link>
      </div>
      <InstallCard />
      <p className="muted mt-4 text-xs">{t('bus.source')}</p>
    </main>
  )
}
