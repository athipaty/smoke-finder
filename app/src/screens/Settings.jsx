import { Link, useLocation, useNavigate } from 'react-router-dom'
import InstallCard from '../components/InstallCard.jsx'
import Icon from '../components/Icon.jsx'
import { TrainAlert } from '../components/busKit.jsx'
import { LanguagePicker, useI18n } from '../i18n/index.jsx'

export default function Settings() {
  const { t } = useI18n()
  const navigate = useNavigate()
  const location = useLocation()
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
