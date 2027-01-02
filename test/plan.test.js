import test from 'node:test'
import assert from 'node:assert/strict'
import { toNetwork } from '../app/src/railLogic.js'
import { changes, endingAt, liveTrips, nextRides, onlyOnce, remember, stopCodeOf, suggest, trainsGone, withoutTrains } from '../app/src/planLogic.js'
import { POPULAR } from '../app/src/popularPlaces.js'

const MIN = 60_000
const now = Date.parse('2026-12-30T08:00:00+08:00')
const leg = (mode, no, from, to, code) => ({ mode, no, start: now + from * MIN, end: now + to * MIN, from: { code }, to: {} })
const trip = (...legs) => ({ start: legs[0].start, end: legs[legs.length - 1].end, legs })
const bus = trip(leg('walk', null, 0, 4), leg('bus', '13', 5, 20, 'A'), leg('walk', null, 20, 22))
const train = trip(leg('walk', null, 0, 6), leg('rail', 'NS', 7, 15, 'NS17'), leg('rail', 'EW', 18, 25, 'EW14'))
const at = (min) => ({ at: new Date(now + min * MIN).toISOString(), live: true })
const minutes = (t) => Math.round((t.arrive - now) / MIN)

test('the planned order until live times are there', () => {
  assert.deepEqual(liveTrips([train, bus], {}, now).map(minutes), [22, 25])
  assert.equal(changes(train), 1)
  assert.equal(changes(bus), 0)
})

test('bus only leaves out every trip with a train', () => {
  const mixed = trip(leg('bus', '13', 0, 5, 'A'), leg('rail', 'NS', 7, 15, 'NS17'))
  const walk = trip(leg('walk', null, 0, 9))
  assert.deepEqual(withoutTrains([bus, train, mixed, walk]), [bus, walk])
})

test('only trips whose last bus stops at the chosen stop', () => {
  assert.equal(stopCodeOf({ name: 'Bishan Int', detail: 'Bishan St 13 · 53009' }), '53009')
  for (const detail of [undefined, 'MRT · EW5', '249 Bishan Street 22, Singapore 570249']) assert.equal(stopCodeOf({ name: 'x', detail }), null)
  const to = (code) => trip({ ...leg('bus', '13', 0, 5, 'A'), to: { code } }, leg('walk', null, 5, 6))
  const walk = trip(leg('walk', null, 0, 9))
  assert.deepEqual(endingAt([to('53009'), to('53001'), walk], '53009'), [to('53009')])
})

test('a late bus puts the train on top; one you cannot reach is not counted', () => {
  const live = liveTrips([bus, train], { A: { services: [{ no: '13', buses: [at(2), at(12)] }] } }, now)
  assert.deepEqual(live.map(minutes), [25, 29])
  assert.equal(live[1].bus.at, at(12).at)
})

test('a bus that is not coming goes last and says so', () => {
  const live = liveTrips([bus, train], { A: { services: [{ no: '13', buses: [] }] } }, now)
  assert.deepEqual(live.map((t) => t.bus), [undefined, null])
})

test('never arrives earlier as time passes, and shows three', () => {
  assert.equal(minutes(liveTrips([bus], {}, now + 10 * MIN)[0]), 32)
  assert.equal(liveTrips([bus, bus, train, train], {}, now).length, 3)
})

test('remembers places once, the last on top', () => {
  const [a, b] = [{ name: 'a', lat: 1.3, lng: 103.8 }, { name: 'b', lat: 1.4, lng: 103.9 }]
  assert.deepEqual(remember(remember(remember([], a), b), a).map((p) => p.name), ['a', 'b'])
})

test('suggestions while typing, each place once', () => {
  const names = (q) => suggest(POPULAR, q).map((p) => p.name)
  assert.deepEqual(names('viv'), ['VivoCity'])
  assert.deepEqual(names('changi'), ['Changi Airport Terminal 3', 'Jewel Changi Airport'])
  assert.deepEqual(names('ong'), [], 'only from the start of a word')
  assert.equal(names('s').length, 3)
  const twice = [{ name: 'VivoCity', lat: 1.26429, lng: 103.8223 }, { name: 'Vivocity', lat: 1.2643, lng: 103.8223 }]
  assert.equal(onlyOnce(twice).length, 1)
})

test('the next buses and trains you can still catch, for every ride', () => {
  // NS17 to NS25 every 5 minutes from 8:00.
  const net = toNetwork({ stations: [['NS17', 'Bishan', 1.35, 103.85], ['NS25', 'Raffles Place', 1.28, 103.85]], services: [], patterns: [['NS', '', [0, 1], [[0, 0, 600, 0]], [[0, [28800, 300, 300, 300, 300, 300, 300, 300], [0, 8]]]]] })
  const rail = { net, midnight: now - 8 * 60 * MIN, day: { trips: [net.patterns[0].byService[0].trips] } }
  const ride = (mode, no, from, to, a, b) => ({ ...leg(mode, no, from, to, a), to: { code: b } })
  const both = trip(leg('walk', null, 0, 4), ride('bus', '13', 5, 12, 'A', 'B'), ride('rail', 'NS', 15, 25, 'NS17', 'NS25'))
  const byStop = { A: { services: [{ no: '13', buses: [at(2), at(9), at(20)] }] } }
  const [t] = liveTrips([both], byStop, now)
  const next = nextRides(t, byStop, rail, now).map((l) => l && l.map((x) => Math.round((x.at - now) / MIN)))
  assert.deepEqual(next, [null, [9, 20], [20, 25, 30]], 'the bus is 4 minutes late, so the train of 8:15 is gone')
  assert.deepEqual(nextRides(t, {}, null, now), [null, [], null], 'nothing known: nothing shown')
  assert.equal(trainsGone(t, nextRides(t, {}, null, now)), undefined)
  const [t2] = liveTrips([both], {}, now + 60 * MIN)
  const late = nextRides(t2, {}, rail, now + 60 * MIN)
  assert.equal(trainsGone(t2, late).no, 'NS', 'after the last train')
})
