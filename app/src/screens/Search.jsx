import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { searchStops } from '../busLogic.js'
import { BusBoard, Screen, busUrl, usePins, useQuickPosition, useSavedStops, useStops } from '../components/busKit.jsx'
import { StationRow, stationUrl } from '../components/railKit.jsx'
import { OnMap, PlaceSections, asStation, firstIdeas, withAccess } from '../components/PlacePicker.jsx'
import Icon from '../components/Icon.jsx'
import { friendlyFirst } from '../../../src/access.js'
import { useWheelchair } from '../access.js'
import { useGeo } from '../geo.jsx'
import { useI18n } from '../i18n/index.jsx'
import { onlyOnce, suggest } from '../planLogic.js'
import { recentPlaces, rememberPlace, shopsAndPlaces, usePlaces, useShops } from '../places.js'
import { POPULAR } from '../popularPlaces.js'
import { searchStations } from '../railLogic.js'
import { loadNetwork } from '../railNetwork.js'

let last = { key: null, query: '' } // still there after looking at a result; empty when opened anew

// The one search: a place to go to, a bus number, a station or a bus stop.
export default function Search() {
  const { key } = useLocation()
  const { geo } = useGeo()
  const { t } = useI18n()
  const position = useQuickPosition(geo.coords)
  const [tries, setTries] = useState(0)
  const { stops, failed, nameOf } = useStops(tries)
  const saved = useSavedStops()
  const pins = usePins()
  const [query, setQuery] = useState(last.key === key ? last.query : '')
  const input = useRef(null)
  useEffect(() => {
    last = { key, query }
  }, [key, query])
  useEffect(() => {
    if (!query) input.current?.focus()
  }, [])

  const [stations, setStations] = useState([])
  useEffect(() => {
    loadNetwork().then(
      (net) => setStations(net.stations),
      () => {}, // the bus stops can still be searched
    )
  }, [])

  const text = query.trim()
  const bus = /^(\d{1,3}[a-z]{0,2}|nr\d[a-z]?|ct\d{1,2})$/i.test(text) ? text.toUpperCase() : null
  const found = useMemo(() => (stops && text ? searchStops(stops, text, position) : []), [stops, text, position])

  // Places to go to, also by postcode; a bus number or stop code is not one.
  const word = (/[a-z]/i.test(text) && !bus) || /^\d{6}$/.test(text) ? text : ''
  const places = usePlaces(word)
  const wheelchair = useWheelchair()
  const shops = useShops(word, position, wheelchair.data)
  const navigate = useNavigate()
  const goTo = (place) => {
    rememberPlace(place)
    navigate('/plan', { state: { to: place } })
  }
  const trains = useMemo(() => (text.length > 1 ? searchStations(stations, text, 3) : []), [stations, text])
  const goals = useMemo(() => {
    if (!word) return []
    const as = (icon) => (p) => ({ ...p, icon })
    const list = onlyOnce([...trains.slice(0, 2).map(asStation), ...suggest(recentPlaces(), word, 2).map(as('clock')), ...suggest(POPULAR, word, 2).map(as('star')), ...shopsAndPlaces(shops.list, places.list).map(as('pin'))]).slice(0, wheelchair.data ? 8 : 6)
    return wheelchair.data ? friendlyFirst(withAccess(list, wheelchair.data, t)) : list
  }, [word, trains, places.list, shops.list, wheelchair.data, t])
  const ideas = useMemo(() => firstIdeas(recentPlaces(), saved.items, t).map((s) => ({ ...s, list: withAccess(s.list, wheelchair.data, t) })), [saved.items, t, wheelchair.data])

  return (
    <Screen title={t('plan.title')}>
      <button type="button" onClick={() => (key === 'default' ? navigate('/') : navigate(-1))} className="link self-start py-2 pr-4 text-left">
        {t('common.back')}
      </button>
      <div className="relative">
        <Icon name="search" className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-go dark:text-go-dark" />
        <input
          ref={input}
          type="text"
          enterKeyHint="search"
          autoComplete="off"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('bus.searchAll')}
          aria-label={t('bus.searchAll')}
          className="h-[3.25rem] w-full rounded-full bg-white pl-12 pr-12 text-base font-semibold shadow-card outline-none focus-visible:outline-none focus:ring-2 focus:ring-go dark:bg-stone-900 dark:focus:ring-go-dark"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery('')
              input.current?.focus()
            }}
            aria-label={t('common.close')}
            className="muted absolute right-1 top-0 flex h-[3.25rem] w-11 items-center justify-center"
          >
            <Icon name="close" />
          </button>
        )}
      </div>

      {bus && (
        <Link to={busUrl(bus)} className="card mt-3 flex items-center gap-3 p-3 active:opacity-70">
          <span className="flex h-11 min-w-[3.75rem] items-center justify-center rounded-xl bg-go px-2 text-lg font-black text-white dark:bg-go-deep dark:text-go-dark">{bus}</span>
          <span className="min-w-0 flex-1">
            <span className="block font-extrabold">{t('bus.number', { no: bus })}</span>
            <span className="muted block text-sm font-semibold">{t('bus.numberHint')}</span>
          </span>
          <Icon name="next" className="h-5 w-5 text-stone-400" />
        </Link>
      )}
      {!text && (
        <>
          <p className="muted mt-3 text-sm font-semibold">{t('bus.searchHint')}</p>
          <OnMap />
          <PlaceSections sections={ideas} position={position} onPick={goTo} />
        </>
      )}
      {text && !stops && !failed && (
        <p className="muted mt-5 font-semibold" role="status">
          {t('near.loading')}
        </p>
      )}
      {failed && !stops && (
        <button type="button" onClick={() => setTries((n) => n + 1)} className="btn-soft mt-5">
          <Icon name="refresh" />
          {t('bus.stopsFailed')}
        </button>
      )}
      {goals.length > 0 && <PlaceSections sections={[{ title: 'go.quick', list: goals }]} typed={word} position={position} onPick={goTo} />}
      {goals.length > 0 && (trains.length > 0 || found.length > 0) && <h2 className="section mt-6">{t('place.times')}</h2>}
      {trains.length > 0 && (
        <ul className="card mt-3 overflow-hidden">
          {trains.map((s) => (
            <StationRow key={s.i} station={s} to={stationUrl(s)} />
          ))}
        </ul>
      )}
      {text && stops && !found.length && !trains.length && !goals.length && !places.waiting && !shops.waiting && !bus && <p className="muted mt-5 font-semibold">{t('plan.noPlace')}</p>}
      {found.length > 0 && <BusBoard id="search" key={text} sections={[{ stops: found }]} position={position} nameOf={nameOf} autoOpen={found.length === 1} saved={saved} pins={pins} />}
      {wheelchair.on && <p className="muted mt-4 text-sm">{t(wheelchair.failed ? 'wheel.failed' : 'wheel.source')}</p>}
    </Screen>
  )
}
