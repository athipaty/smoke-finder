import { test } from 'node:test'
import assert from 'node:assert/strict'
import { awayFromStops } from '../app/src/spots.js'

const at = (m, kind = 'open') => ({ kind, lat: 1.3 + m / 110574, lng: 103.83, distanceM: m })

test('open spots at a bus stop are not suggested; designated areas are kept', () => {
  const kept = awayFromStops([at(0), at(15), at(40), at(0, 'dsa')], [at(0)])
  assert.deepEqual(kept.map((s) => [s.kind, s.distanceM]), [['open', 40], ['dsa', 0]])
})

test('open spots beyond the last known stop are left out when the list is full', () => {
  const stops = Array.from({ length: 10 }, (_, i) => ({ ...at(-10 * (i + 1)), distanceM: 10 * (i + 1) }))
  assert.deepEqual(awayFromStops([at(50), at(90)], stops).map((s) => s.distanceM), [50])
  assert.equal(awayFromStops([at(50), at(90)], stops.slice(0, 9)).length, 2)
})

test('without a stop list nothing changes', () => {
  assert.equal(awayFromStops([at(0)], null).length, 1)
})
