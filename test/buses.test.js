import { test } from 'node:test'
import assert from 'node:assert/strict'
import { doubtful, nextPollMs, searchStops, stopsNear, toStops } from '../app/src/busLogic.js'

const stops = toStops([
  ['09023', 'Opp Orchard Stn/ION', 'Orchard Turn', 1.30323, 103.83254],
  ['09047', 'Orchard Stn/Tang Plaza', 'Orchard Rd', 1.30473, 103.83234],
  ['52499', 'Blk 201', 'Toa Payoh Nth', 1.3403, 103.8485],
  ['09999', 'Shaw Hse', 'Orchard Rd', 1.3059, 103.8316],
])
const codes = (list) => list.map((s) => s.code)

test('stops are found by code, short names and full words', () => {
  assert.deepEqual(codes(searchStops(stops, '0902')), ['09023'])
  assert.deepEqual(codes(searchStops(stops, 'orchard station')).sort(), ['09023', '09047'])
  assert.deepEqual(codes(searchStops(stops, 'block 201')), ['52499'])
  assert.deepEqual(codes(searchStops(stops, '201')), ['52499'])
  assert.deepEqual(searchStops(stops, '  '), [])
  assert.deepEqual(searchStops(stops, 'jurong'), [])
})

test('names match before roads, then the nearest first', () => {
  assert.deepEqual(codes(searchStops(stops, 'orchard', { lat: 1.3048, lng: 103.8323 })), ['09047', '09023', '09999'])
})

test('nearby stops come nearest first, within the distance', () => {
  assert.deepEqual(codes(stopsNear(stops, { lat: 1.3032, lng: 103.8325 }, 250)), ['09023', '09047'])
})

const now = Date.parse('2026-12-30T10:00:00Z')
const bus = (min, extra) => ({ at: new Date(now + min * 60_000).toISOString(), live: true, ...extra })

test('close buses are asked for often, failures less and less', () => {
  const wait = (min, fails) => nextPollMs([{ buses: [bus(min)] }], now, fails, 0.5)
  assert.deepEqual([wait(2), wait(10), wait(30)], [20_000, 40_000, 60_000])
  assert.equal(nextPollMs([], now, 0, 0.5), 60_000)
  assert.deepEqual([wait(2, 1), wait(2, 2), wait(2, 9)], [15_000, 30_000, 120_000])
})

test('a time the bus cannot make is doubted', () => {
  assert.equal(doubtful(bus(1, { m: 5000 }), now), true)
  assert.equal(doubtful(bus(10, { m: 5000 }), now), false)
  assert.equal(doubtful(bus(0, { m: 300 }), now), false)
  assert.equal(doubtful(bus(1, { m: 5000, live: false }), now), false)
  assert.equal(doubtful(bus(1), now), false)
})
