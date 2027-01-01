import { Link } from 'react-router-dom'
import { useI18n } from '../i18n/index.jsx'
import { OWN, ownPlace, ownPlaceUrl } from '../places.js'
import Icon from './Icon.jsx'

// The one way in to searching: the same on every screen that has it.
export function SearchLink() {
  const { t } = useI18n()
  return (
    <Link to="/search" className="card mt-3 flex min-h-[3.25rem] items-center gap-3 rounded-full px-4 font-bold active:opacity-70">
      <Icon name="search" className="h-5 w-5 text-go dark:text-go-dark" />
      {t('plan.open')}
    </Link>
  )
}

// Home and work: one tap to the fastest ways there; the first tap sets the place.
export function HomeWork() {
  const { t } = useI18n()
  return (
    <div className="mt-3 grid grid-cols-2 gap-2">
      {OWN.map((which) => {
        const place = ownPlace(which)
        return (
          <Link key={which} to={place ? '/plan' : ownPlaceUrl(which)} state={place && { to: place }} className="card flex min-h-[3.5rem] min-w-0 items-center gap-2.5 px-3 py-2 active:opacity-70">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-go-tint text-go dark:bg-go-deep dark:text-go-dark">
              <Icon name={which} className="h-5 w-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-extrabold leading-snug">{t(`place.${which}`)}</span>
              <span className={`block truncate text-sm font-semibold leading-snug ${place ? 'muted' : 'text-go dark:text-go-dark'}`}>{place?.name ?? t('place.set')}</span>
            </span>
          </Link>
        )
      })}
    </div>
  )
}
