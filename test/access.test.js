import { test } from 'node:test'
import assert from 'node:assert/strict'
import { NO, PARTLY, YES, accessOf, exitAccess, friendlyExits, friendlyFirst, indexAccess, packAccess } from '../src/access.js'
import { nearestExit } from '../app/src/exitLogic.js'

const el = (lat, lon, tags) => ({ lat, lon, tags })
const EXITS = { bishan: [['A', 1.35, 103.85], ['B', 1.352, 103.85]], expo: [['A', 1.334, 103.961], ['A', 1.335, 103.962]] }
const data = indexAccess(
  packAccess(
    [
      el(1.3, 103.8, { name: '7-Eleven', shop: 'convenience', wheelchair: 'yes' }),
      el(1.31, 103.8, { name: 'Café Uno', amenity: 'cafe', wheelchair: 'limited' }),
      el(1.31, 103.8, { name: 'Café Uno', building: 'yes', wheelchair: 'no' }),
      { center: { lat: 1.2643, lon: 103.8222 }, tags: { name: 'VivoCity', shop: 'mall', wheelchair: 'yes', 'toilets:wheelchair': 'yes' } },
      el(1.32, 103.8, { amenity: 'toilets', wheelchair: 'yes' }),
      el(1.33, 103.8, { amenity: 'toilets', wheelchair: 'yes', access: 'private' }),
      el(1.33, 103.8, { amenity: 'toilets', wheelchair: 'no' }),
      el(1.3501, 103.85, { railway: 'subway_entrance', ref: 'Exit A', wheelchair: 'no' }),
      el(1.3521, 103.85, { railway: 'subway_entrance', ref: 'B', wheelchair: 'yes' }),
      el(1.334, 103.961, { railway: 'subway_entrance', ref: 'A', wheelchair: 'yes' }),
      el(1.37, 103.85, { railway: 'subway_entrance', ref: 'A', wheelchair: 'yes' }),
    ],
    EXITS,
  ),
)

test('a place is friendly only when it is that very place', () => {
  assert.equal(accessOf(data, { name: '7-eleven', lat: 1.30001, lng: 103.8 }), YES)
  assert.equal(accessOf(data, { name: '7-Eleven', lat: 1.3005, lng: 103.8 }), null, 'another branch 55 m away')
  assert.equal(accessOf(data, { name: '7-Eleven Kiosk', lat: 1.3, lng: 103.8 }), null)
  assert.equal(accessOf(data, { name: 'VIVOCITY', lat: 1.2652, lng: 103.823 }), YES, 'a mall, its middle elsewhere')
  assert.equal(accessOf(data, { name: 'Cafe Uno', lat: 1.31, lng: 103.8 }), NO, 'two answers: the worse')
  assert.equal(accessOf(null, { name: 'VivoCity', lat: 1.2643, lng: 103.8222 }), null)
})
test('toilets people can use, and station exits', () => {
  assert.deepEqual(data.toilets.map((w) => [w.lat, w.name]), [[1.2643, 'VivoCity'], [1.32, '']])
  assert.equal(exitAccess(data, 'Bishan', 'A'), NO)
  assert.equal(exitAccess(data, 'Bishan', 'Z'), null)
  assert.equal(exitAccess(data, 'Expo', 'A'), null, 'two exits A')
  assert.deepEqual(friendlyExits(data, 'Bishan MRT Station'), ['B'])
  const station = { name: 'Bishan', lat: 1.351, lng: 103.85 }
  const byA = { lat: 1.349, lng: 103.85 }
  assert.equal(nearestExit(EXITS, station, byA).code, 'A')
  assert.equal(nearestExit(EXITS, station, byA, (name) => friendlyExits(data, name)).code, 'B')
  assert.equal(nearestExit(EXITS, station, byA, () => []).code, 'A', 'none known: the nearest')
})
test('friendly first, not friendly last, otherwise in order', () => {
  const list = [[null, 'a'], [NO, 'b'], [YES, 'c'], [PARTLY, 'd'], [undefined, 'e'], [YES, 'f']].map(([access, name]) => ({ access, name }))
  assert.equal(friendlyFirst(list).map((p) => p.name).join(''), 'cfdaeb')
})
