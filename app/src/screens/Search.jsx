import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { searchStops } from '../busLogic.js'
import { BusBoard, Screen, busUrl, usePins, useQuickPosition, useSavedStops, useStops } from '../components/busKit.jsx'
import { StationRow, stationUrl } from '../components/railKit.jsx'
import { PlaceRow } from '../components/PlacePicker.jsx'
import Icon from '../components/Icon.jsx'
import { distanceText, metresBetween } from '../format.js'
import { useGeo } from '../geo.jsx'
import { useI18n } from '../i18n/index.jsx'
import { onlyOnce, suggest } from '../planLogic.js'
import { recentPlaces, rememberPlace, shopsAndPlaces, usePlaces, useShops } from '../places.js'
import { POPULAR } from '../popularPlaces.js'
import { asOnMap } from '../../../src/shops.js'
import { searchStations } from '../railLogic.js'
import { loadNetwork } from '../railNetwork.js'

let lastQuery = '' // still there after looking at a result

// A bus number, or a stop by name, road or code. All on the phone.
export default function Search() {
  const { geo } = useGeo()
  const { t } = useI18n()
  const position = useQuickPosition(geo.coords)
  const [tries, setTries] = useState(0)
  const { stops, failed, nameOf } = useStops(tries)
  const saved = useSavedStops()
  const pins = usePins()
  const [query, setQuery] = useState(lastQuery)
  const input = useRef(null)
  useEffect(() => {
    lastQuery = query
  }, [query])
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

  // Places to go to; a bus number or stop code is not one.
  // "711" is the shop too.
  const word = asOnMap(text) !== text || (/[a-z]/i.test(text) && !bus) ? text : ''
  const places = usePlaces(word)
  const shops = useShops(word, position)
  const navigate = useNavigate()
  const goals = useMemo(() => onlyOnce([...suggest(recentPlaces(), word, 2), ...suggest(POPULAR, word, 2), ...shopsAndPlaces(shops.list, places.list)]).slice(0, 6), [word, places.list, shops.list])
  const goTo = (place) => {
    rememberPlace(place)
    navigate('/plan', { state: { to: place } })
  }
  const trains = useMemo(() => (text.length > 1 ? searchStations(stations, text, 3) : []), [stations, text])

  return (
    <Screen title={t('tab.search')}>
      <div className="relative mt-3">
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
      {!text && <p className="muted mt-6 text-center font-semibold">{t('bus.searchHint')}</p>}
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
      {trains.length > 0 && (
        <ul className="card mt-3 overflow-hidden">
          {trains.map((s) => (
            <StationRow key={s.i} station={s} to={stationUrl(s)} />
          ))}
        </ul>
      )}
      {goals.length > 0 && (
        <>
          <h2 className="section mt-5">{t('go.quick')}</h2>
          <ul className="card mt-2 overflow-hidden">
            {goals.map((p, i) => (
              <PlaceRow key={`${p.name}/${i}`} icon="directions" name={p.name} detail={p.detail} far={position && distanceText(metresBetween(position, p))} typed={word} onClick={() => goTo(p)} />
            ))}
          </ul>
        </>
      )}
      {text && stops && !found.length && !trains.length && !goals.length && !places.waiting && !shops.waiting && !bus && <p className="muted mt-5 font-semibold">{t('bus.noResult')}</p>}
      {found.length > 0 && <BusBoard id="search" key={text} sections={[{ stops: found }]} position={position} nameOf={nameOf} autoOpen={found.length === 1} saved={saved} pins={pins} />}
    </Screen>
  )
}
