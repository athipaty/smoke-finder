import { test } from 'node:test'
import assert from 'node:assert/strict'
import { arriveIn, bestRides, busNumbers, clock, doubtful, nextPollMs, searchStops, serviceDay, serviceToday, soonestFirst, stopsNear, toStops } from '../app/src/busLogic.js'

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

const sg = (text) => Date.parse(`${text}+08:00`)

test('after midnight still counts as the evening before, holidays as Sunday', () => {
  assert.deepEqual(serviceDay(sg('2026-12-30T23:30')), { index: 0, minutes: 1410 })
  assert.deepEqual(serviceDay(sg('2026-12-31T00:30')), { index: 0, minutes: 1470 })
  assert.equal(serviceDay(sg('2027-01-01T09:00')).index, 2) // New Year, a Friday
  assert.equal(serviceDay(sg('2027-01-02T09:00')).index, 1)
  assert.equal(serviceDay(sg('2027-01-03T03:59')).index, 1)
  assert.equal(serviceDay(sg('2027-01-03T04:00')).index, 2)
})

test('first and last bus of the day', () => {
  const bus = { first: ['0530', '0530', null], last: ['0015', '2345', null] }
  assert.equal(serviceToday(bus, sg('2026-12-30T23:45')).minsToLast, 30)
  assert.equal(serviceToday(bus, sg('2026-12-31T00:20')).ended, true)
  assert.equal(serviceToday(bus, sg('2026-12-30T05:00')).notStarted, true)
  assert.equal(serviceToday(bus, sg('2027-01-03T12:00')), null)
  assert.match(clock('0015'), /^12:15/)
  assert.match(clock('2345'), /^11:45/)
})

test('the best ride counts the walk at both ends and never goes backwards', () => {
  const at = (code, distanceM) => ({ code, distanceM })
  const from = [at('A', 50), at('B', 450)]
  const to = [at('X', 0), at('Y', 280)]
  const rides = bestRides(
    [
      { no: '7', end: 'Z', on: [['A', 2], ['B', 3]], off: [['Y', 1], ['X', 8]] },
      { no: '7', end: 'Q', on: [['B', 0]], off: [['X', 7]] },
      { no: '14', end: 'Z', on: [['B', 9]], off: [['X', 4]] }, // passes it before you get on
      { no: '65', end: 'Z', on: [['A', 0]], off: [['X', 3]] },
    ],
    from,
    to,
  )
  assert.deepEqual(rides.map((r) => [r.no, r.from.code, r.to.code, r.stops, r.end]), [['65', 'A', 'X', 3, 'Z'], ['7', 'A', 'X', 6, 'Z']])
})

test('a bus that leaves before you can walk there does not count', () => {
  const now = Date.parse('2026-12-30T10:00:00Z')
  const bus = (min) => ({ at: new Date(now + min * 60_000).toISOString() })
  const ride = { from: { distanceM: 350 }, to: { distanceM: 0 }, stops: 5 } // 5 min walk
  assert.equal(arriveIn(ride, [bus(2), bus(9)], now), 19)
  assert.equal(arriveIn(ride, [bus(2)], now), Infinity)
})

test('express buses are found however the e is typed', () => {
  assert.deepEqual(busNumbers('14e'), ['14e', '14E'])
  assert.deepEqual(busNumbers('14E'), ['14E', '14e'])
  assert.deepEqual(busNumbers('2a'), ['2a', '2A'])
  assert.deepEqual(busNumbers('143'), ['143'])
})

test('the bus that comes first is on top, and those not coming are last', () => {
  const s = (no, ...at) => ({ no, buses: at.map((t) => ({ at: `2026-12-30T${t}:00+08:00` })) })
  const list = [s('7'), s('124', '18:20', '18:22'), s('14'), s('143', '18:05', '18:40'), s('65', '18:20')]
  assert.deepEqual(soonestFirst(list).map((x) => x.no), ['143', '124', '65', '7', '14'])
  assert.equal(list[0].no, '7') // the list itself is left alone
})
