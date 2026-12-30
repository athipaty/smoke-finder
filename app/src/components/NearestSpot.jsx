import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { fetchNearby, fetchRoutes, transport } from '../api.js'
import { directionsUrl, distanceText, savedAtText, spotTitle } from '../format.js'
import { ROUTED, awayFromStops, bestSpot, loadNeeds, loadShelteredChoice, saveNearby, savedNearby, spotKey, subtitle, toSpots, withRoutes } from '../spots.js'
import { useI18n } from '../i18n/index.jsx'
import Icon from './Icon.jsx'
import SpotBadge from './SpotBadge.jsx'

// Walking times can change which spot is nearest. Wait this long for them, then
// settle: the card must not change under someone's thumb.
const ROUTES_WAIT_MS = 2000

async function findNearest(from, inOrchardZone) {
  const stopsPromise = transport.stops(from).then((r) => r.stops, () => null)
  let nearby
  let offlineAt = null
  try {
    nearby = await fetchNearby(from)
    saveNearby(nearby)
  } catch (err) {
    const saved = err.offline ? savedNearby(from) : null
    if (!saved) throw err
    nearby = saved.nearby
    offlineAt = saved.at
  }
  let spots = awayFromStops(toSpots(nearby), offlineAt ? null : await stopsPromise)
  // In the Orchard Road zone only designated areas are legal, so suggest one of those.
  if (inOrchardZone && spots.some((s) => s.kind === 'dsa')) spots = spots.filter((s) => s.kind === 'dsa')
  if (!offlineAt && spots.length) {
    const nearest = spots.slice(0, ROUTED)
    const answer = await Promise.race([
      fetchRoutes(from, nearest).catch(() => null),
      new Promise((resolve) => setTimeout(() => resolve(null), ROUTES_WAIT_MS)),
    ])
    if (answer) {
      const byKey = {}
      nearest.forEach((s, i) => answer.routes[i] && (byKey[spotKey(s)] = answer.routes[i]))
      spots = withRoutes(spots, byKey)
    }
  }
  const shelteredOnly = loadShelteredChoice() ?? Boolean(nearby.weather?.raining)
  return { spot: bestSpot(spots, { shelteredOnly, needs: loadNeeds() }), offlineAt }
}

// Shown with a "not allowed" or "not sure" answer: the nearest legal place, with
// directions one tap away. `from` is the position that was checked.
export default function NearestSpot({ from, inOrchardZone }) {
  const { t, lang } = useI18n()
  const [state, setState] = useState({ status: 'loading' })

  useEffect(() => {
    let cancelled = false
    findNearest(from, inOrchardZone)
      .then((found) => !cancelled && setState({ status: 'done', ...found }))
      .catch(() => !cancelled && setState({ status: 'failed' }))
    return () => {
      cancelled = true
    }
  }, [from, inOrchardZone])

  // Pulled up over the coloured answer above it.
  if (state.status === 'loading') {
    return (
      <div className="card relative -mt-8 flex h-44 flex-col items-center justify-center gap-3" role="status">
        <span className="h-7 w-7 animate-spin rounded-full border-4 border-go-tint border-t-go dark:border-go-deep dark:border-t-go-dark" aria-hidden="true" />
        <p className="muted text-sm font-semibold">{t('nearest.loading')}</p>
      </div>
    )
  }

  const { spot, offlineAt } = state
  if (!spot) {
    // Nothing to suggest, or it couldn't be loaded: Nearby explains and can search elsewhere.
    return (
      <div className="card relative -mt-8 p-4">
        <Link to="/map" className="btn-main">
          <Icon name="map" />
          {t('check.findSpot')}
        </Link>
      </div>
    )
  }

  return (
    <section className="card relative -mt-8 p-4 motion-safe:animate-rise" aria-label={t('nearest.title')}>
      <div className="flex items-center justify-between gap-3 px-1">
        <h2 className="font-extrabold">{t('nearest.title')}</h2>
        <Link to="/map" className="link shrink-0 py-1 text-sm">
          {t('nearest.all')}
        </Link>
      </div>
      <Link to="/spot" state={{ spot, from }} className="mt-2 flex items-center gap-3 rounded-2xl bg-stone-100 p-3 active:opacity-70 dark:bg-stone-800">
        <SpotBadge kind={spot.kind} />
        <span className="min-w-0 flex-1">
          <span className="block font-bold leading-snug">{spotTitle(spot, t)}</span>
          <span className="muted line-clamp-2 text-sm leading-snug">{subtitle(spot, t)}</span>
        </span>
        <span className="shrink-0 text-right">
          <span className="block font-extrabold">{t(spot.routed ? 'common.min' : 'common.approxMin', { n: spot.walkMin })}</span>
          <span className="muted block text-sm">{distanceText(spot.routeM ?? spot.distanceM)}</span>
        </span>
      </Link>
      {offlineAt && <p className="muted mt-2 px-1 text-xs">{t('near.offline', { when: savedAtText(offlineAt, lang) })}</p>}
      <a href={directionsUrl(spot)} target="_blank" rel="noopener noreferrer" className="btn-main mt-3">
        <Icon name="directions" />
        {t('detail.directions')}
      </a>
    </section>
  )
}
