import { Link } from 'react-router-dom'
import { NO, PARTLY, YES } from '../../../src/access.js'
import { useWheelchair, wheelchairOn } from '../access.js'
import { distanceText } from '../format.js'
import { useI18n } from '../i18n/index.jsx'
import { nearestToilets } from '../toilets.js'
import Icon from './Icon.jsx'

const LOOK = {
  [YES]: ['wheel.yes', 'text-go dark:text-go-dark'],
  [PARTLY]: ['wheel.partly', 'text-maybe dark:text-maybe-dark'],
  [NO]: ['wheel.no', 'text-stop dark:text-stop-dark'],
}
// What is known about a place, always also in words.
export function Access({ value, text }) {
  const { t } = useI18n()
  const [label, colour] = LOOK[value] ?? ['wheel.unknown', 'muted']
  return (
    <span className={`flex items-center gap-1 text-sm font-bold leading-snug ${colour}`}>
      <Icon name="wheelchair" className="h-4 w-4" />
      {text ?? t(label)}
    </span>
  )
}

// A coming bus, as LTA says; nothing from a server that doesn't tell.
export function BusAccess({ bus }) {
  const { t } = useI18n()
  if (!wheelchairOn() || bus.wab == null) return null
  return bus.wab ? (
    <span role="img" aria-label={t('wheel.bus')} title={t('wheel.bus')} className="text-go dark:text-go-dark">
      <Icon name="wheelchair" className="h-4 w-4" />
    </span>
  ) : (
    <span className="text-sm font-bold text-maybe dark:text-maybe-dark">{t('wheel.busNo')}</span>
  )
}

// On the first screen: to the toilets, with how far the nearest one is.
export function ToiletsLink({ position }) {
  const { t } = useI18n()
  const { on, data } = useWheelchair()
  if (!on) return null
  const [nearest] = data && position ? nearestToilets(data.toilets, position, 1) : []
  return (
    <Link to="/toilets" className="card mt-3 flex min-h-[3.25rem] items-center gap-3 px-4 font-bold active:opacity-70">
      <Icon name="wheelchair" className="h-5 w-5 text-go dark:text-go-dark" />
      <span className="min-w-0 flex-1">{t('wheel.toilets')}</span>
      {nearest && <span className="muted shrink-0 text-sm font-semibold">{distanceText(nearest.distanceM)}</span>}
      <Icon name="next" className="h-5 w-5 text-stone-400" />
    </Link>
  )
}
