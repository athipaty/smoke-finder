// Toilets for wheelchairs. No screen code, so the tests run without React.
import { stopsNear } from './busLogic.js'

const ANYWHERE_M = 60_000
export const nearestToilets = (toilets, position, limit) => stopsNear(toilets, position, ANYWHERE_M, limit)

// A toilet as a place to go to: in what, or near which bus stop.
export function toiletPlace(toilet, stops, t) {
  const [stop] = stops ? stopsNear(stops, toilet, 500, 1) : []
  return { name: toilet.name ? t('wheel.toiletIn', { place: toilet.name }) : t('wheel.toilet'), detail: stop ? t('plan.nearStop', { place: stop.name }) : undefined, lat: toilet.lat, lng: toilet.lng }
}
