import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { fetchNearby, fetchRoutes, transport } from '../api.js'
import { directionsUrl, distanceText, savedAtText, spotTitle } from '../format.js'
import { ROUTED, awayFromStops, bestSpot, loadNeeds, loadShelteredChoice, saveNearby, savedNearby, spotKey, subtitle, toSpots, withRoutes } from '../spots.js'
import { useI18n } from '../i18n/index.jsx'
import { COLOURS } from '../colours.js'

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

  if (state.status === 'loading') {
    return (
      <div className="mt-3 flex h-36 items-center justify-center rounded-2xl bg-white shadow-sm dark:bg-stone-900" role="status">
        <p className="text-sm text-stone-500 dark:text-stone-400">{t('nearest.loading')}</p>
      </div>
    )
  }

  const { spot, offlineAt } = state
  if (!spot) {
    // Nothing to suggest, or it couldn't be loaded: Nearby explains and can search elsewhere.
    return (
      <Link
        to="/map"
        className="mt-3 block w-full rounded-xl bg-go py-4 text-center text-lg font-semibold text-white active:opacity-80 dark:bg-go-dark dark:text-stone-950"
      >
        {t('check.findSpot')}
      </Link>
    )
  }

  return (
    <section className="mt-3 rounded-2xl bg-white p-4 shadow-sm dark:bg-stone-900" aria-label={t('nearest.title')}>
      <div className="flex items-center justify-between gap-3 text-sm">
        <h2 className="font-semibold text-stone-500 dark:text-stone-400">{t('nearest.title')}</h2>
        <Link to="/map" className="shrink-0 py-1 font-medium text-go dark:text-go-dark">
          {t('nearest.all')}
        </Link>
      </div>
      <Link to="/spot" state={{ spot, from }} className="mt-1 flex items-start gap-3 active:opacity-70">
        <span className="mt-1.5 h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: COLOURS[spot.kind] }} aria-hidden="true" />
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">{spotTitle(spot, t)}</span>
          <span className="line-clamp-2 text-sm text-stone-500 dark:text-stone-400">{subtitle(spot, t)}</span>
        </span>
        <span className="shrink-0 text-right text-sm">
          <span className="block font-semibold">{t(spot.routed ? 'near.walkMin' : 'common.approxMin', { n: spot.walkMin })}</span>
          <span className="block text-stone-500 dark:text-stone-400">{distanceText(spot.routeM ?? spot.distanceM)}</span>
        </span>
      </Link>
      {offlineAt && <p className="mt-2 text-xs text-stone-500 dark:text-stone-400">{t('near.offline', { when: savedAtText(offlineAt, lang) })}</p>}
      <a
        href={directionsUrl(spot)}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-3 block w-full rounded-xl bg-go py-3.5 text-center text-lg font-semibold text-white active:opacity-80 dark:bg-go-dark dark:text-stone-950"
      >
        {t('detail.directions')}
      </a>
    </section>
  )
}
