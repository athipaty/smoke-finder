import { lazy, Suspense, useEffect, useState } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { GeoProvider } from './geo.jsx'
import { FavouritesProvider } from './favourites.jsx'
import { I18nProvider, useI18n } from './i18n/index.jsx'
import { load, save, KEYS } from './storage.js'
import { ping } from './api.js'
import TabBar from './components/TabBar.jsx'
import ErrorBoundary from './components/ErrorBoundary.jsx'
import { APP_NAME } from './appName.js'
import Nearby from './screens/Nearby.jsx'

// Loaded when first opened, so the first screen starts sooner.
const loadBusPage = () => import('./screens/BusPage.jsx')
const loadMrt = () => import('./screens/Mrt.jsx')
const loadPlan = () => import('./screens/Plan.jsx')
const loadMyBuses = () => import('./screens/MyBuses.jsx')
const loadSearch = () => import('./screens/Search.jsx')
const BusPage = lazy(loadBusPage)
const Go = lazy(() => import('./screens/Go.jsx'))
const Plan = lazy(loadPlan)
const Mrt = lazy(loadMrt)
const Station = lazy(() => import('./screens/Station.jsx'))
const Trip = lazy(() => import('./screens/Trip.jsx'))
const MyBuses = lazy(loadMyBuses)
const Search = lazy(loadSearch)
const loadOwnPlace = () => import('./screens/OwnPlace.jsx')
const OwnPlace = lazy(loadOwnPlace)
const StopsMap = lazy(() => import('./screens/StopsMap.jsx'))
const Toilets = lazy(() => import('./screens/Toilets.jsx'))
const Settings = lazy(() => import('./screens/Settings.jsx'))
const Report = lazy(() => import('./screens/Report.jsx'))
const PrivacyRoute = lazy(() => import('./screens/Privacy.jsx'))

// The smoking part (Smoke Finder) is resting: no tab or button leads to it, but
// its addresses still work, for old links and the guide pages. To bring it
// back, add its tabs to TabBar.jsx. It's for adults, so it asks the age first.
const SMOKING = {
  '/check': lazy(() => import('./screens/Check.jsx')),
  '/map': lazy(() => import('./screens/MapScreen.jsx')),
  '/spot': lazy(() => import('./screens/SpotDetail.jsx')),
  '/add': lazy(() => import('./screens/AddSpot.jsx')),
  '/rules': lazy(() => import('./screens/Rules.jsx')),
  '/admin': lazy(() => import('./screens/Admin.jsx')),
}
const Onboarding = lazy(() => import('./screens/Onboarding.jsx'))

// Each screen gets its own page title, so screen readers and the browser's
// tab list say where you are.
const TITLES = {
  '/': 'bus.title', '/plan': 'plan.title', '/mrt': 'tab.mrt', '/mrt/station': 'tab.mrt', '/mrt/trip': 'rail.trip', '/my': 'bus.mine', '/go': 'go.title', '/stops': 'tab.map', '/search': 'tab.search', '/place': 'place.title', '/toilets': 'wheel.toilets', '/settings': 'settings.title', '/report': 'report.title', '/privacy': 'privacy.title',
  '/check': 'check.title', '/map': 'near.title', '/add': 'add.title', '/rules': 'rules.title',
}
function PageTitle() {
  const { pathname, search } = useLocation()
  const { t } = useI18n()
  useEffect(() => {
    const no = pathname === '/bus' && new URLSearchParams(search).get('no')
    const title = no ? t('bus.number', { no }) : TITLES[pathname] && t(TITLES[pathname])
    document.title = title ? `${title} · ${APP_NAME}` : APP_NAME
    window.scrollTo(0, 0)
  }, [pathname, search, t])
  return null
}

// A crash shows the error screen for that screen only; the tab bar still works,
// and moving to another screen starts fresh.
function ScreenBoundary({ children }) {
  const { pathname } = useLocation()
  return <ErrorBoundary key={pathname}>{children}</ErrorBoundary>
}

// Today's date in Singapore, to ping at most once a day.
const sgToday = () => new Date(Date.now() + 8 * 3_600_000).toISOString().slice(0, 10)

function Screens() {
  const { pathname } = useLocation()
  const [ageConfirmed, setAgeConfirmed] = useState(() => load(KEYS.ageConfirmed) === '1')
  if (SMOKING[pathname] && !ageConfirmed) {
    return (
      <Suspense fallback={null}>
        <Onboarding
          onConfirm={() => {
            save(KEYS.ageConfirmed, '1')
            setAgeConfirmed(true)
          }}
        />
      </Suspense>
    )
  }
  return (
    <>
      <div className="mx-auto flex min-h-dvh max-w-lg flex-col pb-[calc(4rem+env(safe-area-inset-bottom))]">
        <ScreenBoundary>
          <Suspense fallback={null}>
            <Routes>
              <Route path="/" element={<Nearby />} />
              <Route path="/plan" element={<Plan />} />
              <Route path="/mrt" element={<Mrt />} />
              <Route path="/mrt/station" element={<Station />} />
              <Route path="/mrt/trip" element={<Trip />} />
              <Route path="/my" element={<MyBuses />} />
              <Route path="/stops" element={<StopsMap />} />
              <Route path="/search" element={<Search />} />
              <Route path="/place" element={<OwnPlace />} />
              <Route path="/bus" element={<BusPage />} />
              {/* Direct buses to a stop: no button leads here any more, old links still work. */}
              <Route path="/go" element={<Go />} />
              <Route path="/toilets" element={<Toilets />} />
              <Route path="/settings" element={<Settings />} />
              <Route path="/report" element={<Report />} />
              <Route path="/privacy" element={<PrivacyRoute />} />
              {Object.entries(SMOKING).map(([path, Page]) => (
                <Route key={path} path={path} element={<Page />} />
              ))}
              {/* Also /buses, where the bus screen used to be. */}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </ScreenBoundary>
      </div>
      <TabBar />
    </>
  )
}

export default function App() {
  // Counts the app as used today (random device id only; see the privacy page).
  useEffect(() => {
    if (load(KEYS.lastPing) === sgToday()) return
    ping()
      .then(() => save(KEYS.lastPing, sgToday()))
      .catch(() => {}) // not important enough to retry
  }, [])

  // Fetch the other bus screens once the first one is up, so they open
  // instantly and the service worker has them for use without signal.
  useEffect(() => {
    const preload = () => Promise.all([loadBusPage(), loadMrt(), loadPlan(), loadMyBuses(), loadSearch(), loadOwnPlace()]).catch(() => {})
    const idle = window.requestIdleCallback ?? ((fn) => setTimeout(fn, 2000))
    idle(preload)
  }, [])

  return (
    <I18nProvider>
      <GeoProvider>
        <FavouritesProvider>
          <BrowserRouter>
            <PageTitle />
            <Screens />
          </BrowserRouter>
        </FavouritesProvider>
      </GeoProvider>
    </I18nProvider>
  )
}
