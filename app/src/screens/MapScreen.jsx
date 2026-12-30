import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Circle } from 'react-leaflet'
import { useGeo } from '../geo.jsx'
import { fetchNearby, fetchRoutes } from '../api.js'
import { directionsUrl, distanceText, metresBetween, savedAtText, spotTitle, walkMinutes } from '../format.js'
import { NEEDS, ROUTED, loadNeeds, loadShelteredChoice, matchesFilters, saveNearby, savedNearby, spotKey, subtitle, toSpots, withRoutes } from '../spots.js'
import { useFavourites } from '../favourites.jsx'
import { useI18n } from '../i18n/index.jsx'
import { save, KEYS } from '../storage.js'
import SgMap, { PinMarker, YouMarker } from '../components/SgMap.jsx'
import BottomSheet from '../components/BottomSheet.jsx'
import Icon from '../components/Icon.jsx'
import SpotBadge from '../components/SpotBadge.jsx'
import AlertsCard from '../components/AlertsCard.jsx'
import ChangiCard from '../components/ChangiCard.jsx'
import PlaceSearch from '../components/PlaceSearch.jsx'
import { terminalFor } from '../../../src/changi.js'
import { COLOURS } from '../colours.js'

const SEARCH_BAR_PX = 76 // the search bar over the top of the map
const MAX_FIT_M = 600 // don't zoom out for far-away spots; they're still in the list
// Height of the screen area this is used on, for the panel's three positions.
function useHeight() {
  const ref = useRef(null)
  const [height, setHeight] = useState(() => window.innerHeight - 64)
  useEffect(() => {
    if (!ref.current) return
    const watch = new ResizeObserver(([entry]) => setHeight(entry.contentRect.height))
    watch.observe(ref.current)
    return () => watch.disconnect()
  })
  return [ref, height]
}

// One spot in the list. Whole descriptions, not cut short: they say where to look.
function SpotRow({ spot, n, onOpen }) {
  const { t } = useI18n()
  return (
    <button type="button" onClick={onOpen} className="flex w-full items-center gap-3 rounded-2xl py-3 text-left active:bg-stone-100 dark:active:bg-stone-800">
      <SpotBadge kind={spot.kind} n={n} className="h-9 w-9 text-sm" />
      <span className="min-w-0 flex-1">
        <span className="block font-bold leading-snug">{spotTitle(spot, t)}</span>
        <span className="muted block text-sm leading-snug">{subtitle(spot, t)}</span>
      </span>
      <SpotTime spot={spot} />
    </button>
  )
}

function SpotTime({ spot }) {
  const { t } = useI18n()
  return (
    <span className="shrink-0 text-right">
      <span className="block font-extrabold">{t(spot.routed ? 'common.min' : 'common.approxMin', { n: spot.walkMin })}</span>
      <span className="muted block text-sm">{distanceText(spot.routeM ?? spot.distanceM)}</span>
    </span>
  )
}

export default function MapScreen() {
  const { geo, locate } = useGeo()
  const { t, lang } = useI18n()
  const navigate = useNavigate()
  const location = useLocation()
  // A searched place replaces the user's position as the starting point. It
  // lives in the history entry, so coming back from a spot keeps it.
  const place = location.state?.place ?? null
  const setPlace = (p) => navigate('/map', { replace: true, state: p ? { place: p } : null })
  const [searching, setSearching] = useState(false)
  const favourites = useFavourites()
  const [box, boxH] = useHeight()
  const [snap, setSnap] = useState('half')
  const [selectedId, setSelectedId] = useState(null) // the pin that was tapped
  // offlineAt: set when showing saved results because the server couldn't be reached
  const [state, setState] = useState({ status: 'idle', nearby: null, error: null, offlineAt: null })
  // { "lat,lng": { minutes, metres } } for the nearest spots, once OneMap answers
  const [routes, setRoutes] = useState(null)
  const [shelteredChoice, setShelteredChoice] = useState(loadShelteredChoice) // null = follow the weather
  const [needs, setNeeds] = useState(loadNeeds)
  const toggleNeed = (key) => {
    const next = needs.includes(key) ? needs.filter((k) => k !== key) : [...needs, key]
    setNeeds(next)
    save(KEYS.needs, JSON.stringify(next))
  }

  useEffect(() => {
    if (geo.status === 'idle') locate()
  }, [geo.status, locate])

  // Where distances are measured from: the searched place, or the user.
  const origin = place ?? (geo.status === 'ready' ? geo.coords : null)
  const originKey = origin ? `${origin.lat},${origin.lng}` : null
  const isPlace = Boolean(place)

  useEffect(() => {
    if (!originKey) return
    let cancelled = false
    const [lat, lng] = originKey.split(',').map(Number)
    setSelectedId(null)
    setState({ status: 'loading', nearby: null, error: null, offlineAt: null })
    fetchNearby({ lat, lng })
      .then((nearby) => {
        if (!isPlace) saveNearby(nearby) // the no-signal copy is for where the user is
        if (!cancelled) setState({ status: 'done', nearby, error: null, offlineAt: null })
      })
      .catch((err) => {
        if (cancelled) return
        const saved = err.offline && !isPlace ? savedNearby({ lat, lng }) : null
        if (saved) setState({ status: 'done', nearby: saved.nearby, error: null, offlineAt: saved.at })
        else setState({ status: 'error', nearby: null, error: err.message, offlineAt: null })
      })
    return () => {
      cancelled = true
    }
  }, [originKey, isPlace, geo.at]) // geo.at: "Refresh" can return the same position

  // Then real walking times for the nearest few. The list shows estimates
  // until they arrive, and keeps them if routing fails.
  useEffect(() => {
    setRoutes(null)
    if (state.status !== 'done' || state.offlineAt || !originKey) return
    const nearest = toSpots(state.nearby).slice(0, ROUTED)
    if (!nearest.length) return
    let cancelled = false
    const [lat, lng] = originKey.split(',').map(Number)
    fetchRoutes({ lat, lng }, nearest)
      .then(({ routes: list }) => {
        if (cancelled) return
        const byKey = {}
        nearest.forEach((s, i) => list[i] && (byKey[spotKey(s)] = list[i]))
        setRoutes(byKey)
      })
      .catch(() => {}) // keep the estimates
    return () => {
      cancelled = true
    }
  }, [state.status, state.nearby, state.offlineAt, originKey])

  const weather = state.nearby?.weather
  const shelteredOnly = shelteredChoice ?? Boolean(weather?.raining)
  const baseSpots = useMemo(() => (state.nearby ? toSpots(state.nearby) : []), [state.nearby])
  const allSpots = useMemo(() => withRoutes(baseSpots, routes), [baseSpots, routes])
  const spots = allSpots.filter((s) => matchesFilters(s, { shelteredOnly, needs }))
  const you = origin
  const open = (spot) => navigate('/spot', { state: { spot, from: you } })
  const pick = (p) => {
    setSearching(false)
    setPlace(p)
  }
  const searchBox = searching && <PlaceSearch onPick={pick} onClose={() => setSearching(false)} />
  const saved = you
    ? favourites.list
        .map((f) => {
          const distanceM = Math.round(metresBetween(you, f))
          return { ...f, distanceM, walkMin: walkMinutes(distanceM) }
        })
        .sort((a, b) => a.distanceM - b.distanceM)
    : []
  const toggleSheltered = () => {
    const next = !shelteredOnly
    setShelteredChoice(next)
    save(KEYS.shelteredOnly, next ? '1' : '0')
  }

  if (!you) {
    const locating = geo.status === 'locating'
    return (
      <main className="screen justify-center text-center">
        <span className="mx-auto flex h-24 w-24 items-center justify-center rounded-full bg-go-tint text-go dark:bg-go-deep dark:text-go-dark">
          {locating ? (
            <span className="h-10 w-10 animate-spin rounded-full border-4 border-go/20 border-t-go dark:border-go-dark/20 dark:border-t-go-dark" aria-hidden="true" />
          ) : (
            <Icon name="map" className="h-11 w-11" />
          )}
        </span>
        <h1 className="title mt-5">{t('near.title')}</h1>
        <p className="muted mx-auto mt-2 max-w-xs font-semibold">{locating ? t('common.locating') : geo.error ? t(`geo.${geo.error}`) : t('geo.needed')}</p>
        {!locating && (
          <button type="button" onClick={locate} className="btn-main mx-auto mt-6">
            <Icon name="locate" />
            {t('common.useLocation')}
          </button>
        )}
        {searching ? (
          <div className="mt-6 text-left">{searchBox}</div>
        ) : (
          <button type="button" onClick={() => setSearching(true)} className="link mx-auto mt-4 px-3 py-2">
            {t('search.button')}
          </button>
        )}
      </main>
    )
  }

  const fit = [you, ...spots.filter((s) => s.distanceM <= MAX_FIT_M)]
  const terminal = place ? null : terminalFor(you)
  const selected = spots.find((s) => s.id === selectedId) ?? null
  const heights = { peek: 92, half: Math.round(boxH * 0.52), full: Math.max(300, boxH - SEARCH_BAR_PX) }
  const select = (id) => {
    setSelectedId(id)
    if (snap === 'full') setSnap('half') // or the pin would be hidden
  }

  return (
    <main ref={box} className="relative h-[calc(100dvh-4rem-env(safe-area-inset-bottom))] overflow-hidden" style={{ '--map-covered': `${selected ? 196 : Math.min(heights[snap], heights.half)}px` }}>
      {/* Its own layer, so the map's parts stay under the search bar and panel. */}
      <div className="absolute inset-0 isolate">
        <SgMap center={you} fit={fit} cover={{ top: SEARCH_BAR_PX, bottom: heights.half }} className="h-full w-full">
          {!place && <Circle center={[you.lat, you.lng]} radius={you.accuracy} pathOptions={{ color: COLOURS.you, weight: 1, fillOpacity: 0.1 }} />}
          <YouMarker position={[you.lat, you.lng]} place={Boolean(place)} />
          {spots.map((s, i) => (
            <PinMarker
              key={s.id}
              position={[s.lat, s.lng]}
              colour={COLOURS[s.kind]}
              n={i + 1}
              label={`${i + 1}. ${spotTitle(s, t)}`}
              selected={s.id === selectedId}
              onClick={() => select(s.id)}
            />
          ))}
        </SgMap>
      </div>

      {/* Search and position, over the map. */}
      <div className="absolute inset-x-0 top-0 z-20 px-3 pt-[calc(0.75rem+env(safe-area-inset-top))]">
        {searching ? (
          searchBox
        ) : (
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setSearching(true)} className="flex h-12 min-w-0 flex-1 items-center gap-3 rounded-full bg-white px-4 text-left font-semibold shadow-float dark:bg-stone-900">
              <Icon name="search" className="h-5 w-5 text-go dark:text-go-dark" />
              <span className={`truncate ${place ? '' : 'muted'}`}>{place ? place.name : t('search.placeholder')}</span>
            </button>
            {/* From a searched place this goes back to the user; otherwise it looks again. */}
            <button
              type="button"
              onClick={() => {
                if (place) setPlace(null)
                if (!place || geo.status !== 'ready') locate()
              }}
              aria-label={place ? t('search.backToMe') : t('near.refresh')}
              className="btn-round h-12 w-12"
            >
              <Icon name="locate" className={`h-6 w-6 text-blue-600 dark:text-blue-400 ${geo.status === 'locating' ? 'animate-pulse' : ''}`} />
            </button>
          </div>
        )}
      </div>

      {selected ? (
        // A tapped pin: what it is and how to get there, without leaving the map.
        <section className="absolute inset-x-0 bottom-0 z-10 rounded-t-[1.75rem] bg-white p-4 shadow-float motion-safe:animate-rise dark:bg-stone-900" aria-live="polite">
          <div className="flex items-start gap-3">
            <SpotBadge kind={selected.kind} n={spots.indexOf(selected) + 1} />
            <div className="min-w-0 flex-1">
              <h2 className="text-lg font-extrabold leading-tight">{spotTitle(selected, t)}</h2>
              <p className="muted mt-0.5 line-clamp-3 text-sm leading-snug">{subtitle(selected, t)}</p>
            </div>
            <SpotTime spot={selected} />
            <button type="button" onClick={() => setSelectedId(null)} aria-label={t('common.close')} className="-mr-1 -mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-stone-100 dark:bg-stone-800">
              <Icon name="close" className="h-4 w-4" strokeWidth={2.5} />
            </button>
          </div>
          <div className="mt-4 flex gap-2">
            <button type="button" onClick={() => open(selected)} className="btn-soft shrink-0">
              {t('near.details')}
            </button>
            <a href={directionsUrl(selected)} target="_blank" rel="noopener noreferrer" className="btn-main min-w-0 flex-1">
              <Icon name="directions" />
              {t('detail.directions')}
            </a>
          </div>
        </section>
      ) : (
        <BottomSheet
          heights={heights}
          snap={snap}
          onSnap={setSnap}
          header={
            <div className="flex items-center justify-between gap-3 pb-3">
              <h1 className="min-w-0 truncate text-xl font-extrabold">{place ? t('search.title') : t('near.title')}</h1>
              <Link to="/add" aria-label={t('near.addLabel')} className="shrink-0 rounded-full bg-violet-100 px-4 py-2 text-sm font-extrabold text-violet-700 dark:bg-violet-950 dark:text-violet-300">
                {t('near.add')}
              </Link>
            </div>
          }
        >
          {state.offlineAt && (
            <p className="mb-3 rounded-2xl bg-maybe-tint px-4 py-3 text-sm font-semibold text-maybe dark:bg-maybe-deep dark:text-maybe-dark" role="status">
              {t('near.offline', { when: savedAtText(state.offlineAt, lang) })}
            </p>
          )}
          {weather?.raining && (
            <p className="mb-3 flex gap-2 rounded-2xl bg-sky-100 px-4 py-3 text-sm font-semibold text-sky-900 dark:bg-sky-950 dark:text-sky-100">
              <Icon name="umbrella" />
              {t('near.rain', { forecast: weather.forecast, area: weather.area, period: weather.period })}
            </p>
          )}

          {state.status === 'done' && (
            <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1" role="group" aria-label={t('near.needs')}>
              {[
                { key: 'sheltered', label: 'add.f.sheltered', icon: 'umbrella', on: shelteredOnly, toggle: toggleSheltered, hint: t('near.shelteredHint') },
                ...NEEDS.map((n) => ({ ...n, icon: n.key === 'hasAshtray' ? 'bin' : 'seat', on: needs.includes(n.key), toggle: () => toggleNeed(n.key) })),
              ].map((chip) => (
                <button key={chip.key} type="button" aria-pressed={chip.on} title={chip.hint} onClick={chip.toggle} className={`chip ${chip.on ? 'chip-on' : ''}`}>
                  <Icon name={chip.on ? 'check' : chip.icon} className="h-4 w-4" strokeWidth={chip.on ? 3 : 2} />
                  {t(chip.label)}
                </button>
              ))}
            </div>
          )}

          {terminal && <ChangiCard key={terminal} terminal={terminal} />}

          {state.status === 'loading' && (
            <div role="status">
              <p className="sr-only">{t('near.loading')}</p>
              {[0, 1, 2].map((i) => (
                <div key={i} className="flex animate-pulse items-center gap-3 py-3" aria-hidden="true">
                  <span className="h-9 w-9 rounded-full bg-stone-200 dark:bg-stone-800" />
                  <span className="flex-1 space-y-2">
                    <span className="block h-4 w-2/3 rounded-full bg-stone-200 dark:bg-stone-800" />
                    <span className="block h-3 w-1/2 rounded-full bg-stone-100 dark:bg-stone-800/60" />
                  </span>
                </div>
              ))}
            </div>
          )}
          {state.status === 'error' && (
            <p className="mt-3 rounded-2xl bg-stop-tint px-4 py-3 text-sm font-semibold text-stop dark:bg-stop-deep dark:text-stop-dark" role="alert">
              {state.error}
            </p>
          )}
          {state.status === 'done' && spots.length === 0 && (
            <p className="muted mt-4 font-semibold">
              {needs.length ? t('near.noneNeeds') : shelteredOnly ? t('near.noneSheltered') : t('near.none', { m: state.nearby.searchRadiusM })}
            </p>
          )}

          {spots.length > 0 && (
            <ol className="mt-1 divide-y divide-stone-100 dark:divide-stone-800">
              {spots.map((s, i) => (
                <li key={s.id}>
                  <SpotRow spot={s} n={i + 1} onOpen={() => open(s)} />
                </li>
              ))}
            </ol>
          )}

          {saved.length > 0 && (
            <section className="mt-5">
              <h2 className="section">{t('near.saved')}</h2>
              <ul className="mt-1 divide-y divide-stone-100 dark:divide-stone-800">
                {saved.slice(0, 5).map((f) => (
                  <li key={f.key}>
                    <button type="button" onClick={() => open(f)} className="flex w-full items-center gap-3 py-3 text-left active:opacity-70">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-maybe-tint text-maybe dark:bg-maybe-deep dark:text-maybe-dark">
                        <Icon name="star" filled className="h-4 w-4" />
                      </span>
                      <span className="min-w-0 flex-1 truncate font-bold">{spotTitle(f, t)}</span>
                      <SpotTime spot={f} />
                    </button>
                  </li>
                ))}
              </ul>
              <AlertsCard />
            </section>
          )}

          {state.status === 'done' && (
            <p className="muted mt-4 text-xs leading-relaxed">
              <span style={{ color: COLOURS.dsa }}>●</span> {t('near.legendNea')} · <span style={{ color: COLOURS.community }}>●</span> {t('near.legendCommunity')} ·{' '}
              <span style={{ color: COLOURS.open }}>●</span> {t('near.legendOpen')}
            </p>
          )}
        </BottomSheet>
      )}
    </main>
  )
}
