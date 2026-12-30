import { NavLink } from 'react-router-dom'
import { useI18n } from '../i18n/index.jsx'
import Icon from './Icon.jsx'

const TABS = [
  { to: '/', label: 'tab.nearby', icon: 'bus', end: true },
  { to: '/mrt', label: 'tab.mrt', icon: 'train' },
  { to: '/my', label: 'tab.my', icon: 'pushpin' },
  { to: '/stops', label: 'tab.map', icon: 'map' },
  { to: '/search', label: 'tab.search', icon: 'search' },
]

export default function TabBar() {
  const { t } = useI18n()
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-20 bg-white pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_20px_-8px_rgb(20_58_41/0.18)] dark:bg-stone-900"
    >
      <ul className="mx-auto flex max-w-lg px-2">
        {TABS.map((tab) => (
          <li key={tab.to} className="min-w-0 flex-1">
            <NavLink to={tab.to} end={tab.end} className="block">
              {({ isActive }) => (
                <span className={`flex h-16 flex-col items-center justify-center gap-0.5 text-xs font-bold ${isActive ? 'text-go dark:text-go-dark' : 'text-stone-500 dark:text-stone-400'}`}>
                  <span className={`flex h-8 w-14 items-center justify-center rounded-full transition-colors ${isActive ? 'bg-go-tint dark:bg-go-deep' : ''}`}>
                    <Icon name={tab.icon} className="h-6 w-6" />
                  </span>
                  <span className="max-w-full truncate px-1">{t(tab.label)}</span>
                </span>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}
