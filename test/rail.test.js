import test from 'node:test'
import assert from 'node:assert/strict'
import { crowdOf, departures, disrupted, hhmm, liftsAt, lineOf, nextTrains, planTrip, railDay, searchStations, stationsNear, toNetwork, trainsBetween } from '../app/src/railLogic.js'

// Two lines crossing at B: A-B-C (NS) and D-B-E (EW), every 10 minutes from
// 6:00 to 24:30, 2 minutes between stops, 30 seconds at each. On Sundays only NS runs.
const starts = Array.from({ length: 112 }, (_, i) => (i ? 600 : 21600))
const profile = [0, 30, 120, 30, 120, 30]
const both = (line, a, b, c, services) => [[line, 'x', [a, b, c], [profile], services.map((s) => [s, starts, [0, 112]])], [line, 'x', [c, b, a], [profile], services.map((s) => [s, starts, [0, 112]])]]
const net = toNetwork({
  stations: [['NS1', 'Alpha', 1.30, 103.80], ['NS2/EW2', 'Bravo Bay', 1.31, 103.80], ['NS3', 'Charlie', 1.32, 103.80], ['EW1', 'Delta', 1.31, 103.79], ['EW3', 'one-echo', 1.31, 103.81]],
  services: [['0111111', '20260101', '20271231', { 20261224: 2 }], ['1000000', '20260101', '20271231', {}]],
  patterns: [...both('NS', 0, 1, 2, [0, 1]), ...both('EW', 3, 1, 4, [0])],
})
const at = (s) => Date.parse(`${s}+08:00`)

test('next trains by platform, from the timetable of the day', () => {
  const day = railDay(net, at('2026-12-30T08:01:00'))
  const groups = departures(net, day, 1)
  assert.deepEqual(groups.map((g) => [g.line, g.towards]), [['EW', 'Delta'], ['EW', 'one-echo'], ['NS', 'Alpha'], ['NS', 'Charlie']])
  assert.deepEqual(nextTrains(groups[0], day.now).times.map((x) => hhmm(x.at)), ['0803', '0813', '0823'])
  assert.equal(departures(net, day, 0).length, 1, 'nothing leaves from where a line ends')
})

test('Sundays, holidays and special days have their own trains', () => {
  const lines = (s) => new Set(departures(net, railDay(net, at(s)), 1).map((g) => g.line)).size
  assert.equal(lines('2026-12-30T12:00:00'), 2)
  assert.equal(lines('2027-01-03T12:00:00'), 1)
  assert.equal(lines('2027-01-01T12:00:00'), 1, 'New Year is a Friday')
  assert.equal(lines('2026-12-24T12:00:00'), 0)
})

test('after midnight it is still the evening before, then the next morning', () => {
  const now = at('2026-12-31T00:20:00')
  const day = railDay(net, now)
  assert.equal(hhmm(day.now), '0020')
  const [g] = departures(net, day, 0)
  assert.equal(hhmm(nextTrains(g, day.now).times[0].at), '0020')
  const late = nextTrains(g, day.now + 1800, departures(net, railDay(net, now, 1), 0)[0])
  assert.equal(late.tomorrow, true)
  assert.equal(hhmm(late.times[0].at), '0600')
})

test('a trip: direct, with a change, and none', () => {
  const day = railDay(net, at('2026-12-30T08:01:00'))
  const [direct, ...others] = planTrip(net, day, 0, 2, day.now)
  assert.equal(others.length, 0)
  assert.deepEqual([direct.rides.length, hhmm(direct.leave), hhmm(direct.arrive)], [1, '0810', '0815'])
  const [change] = planTrip(net, day, 0, 4, day.now)
  assert.deepEqual(change.rides.map((r) => [r.line, r.to, r.from, r.off]), [['NS', 'Charlie', 0, 1], ['EW', 'one-echo', 1, 4]])
  assert.ok(change.rides[1].leave - change.rides[0].arrive >= 180, 'time to change')
  assert.deepEqual(planTrip(net, day, 1, 1, day.now), [])
  assert.deepEqual(planTrip(net, day, 0, 4, 26 * 3600), [], 'nothing after the last train')
})

test('finding stations', () => {
  const names = (q) => searchStations(net.stations, q).map((s) => s.name)
  assert.deepEqual(names('one echo'), ['one-echo'])
  assert.deepEqual(names('ew2'), ['Bravo Bay'])
  assert.deepEqual(names('Bravo Bay MRT station'), ['Bravo Bay'])
  assert.deepEqual(names('mrt'), [])
  assert.equal(stationsNear(net.stations, { lat: 1.3101, lng: 103.80 })[0].name, 'Bravo Bay')
})

test('crowds, lifts and disruptions; unknown stays unknown', () => {
  const b = net.stations[1]
  assert.equal(crowdOf(b, { NS2: 'l', EW2: 'h' }), 'h')
  assert.equal(crowdOf(b, {}), null)
  assert.equal(crowdOf(b, null), null)
  assert.deepEqual(liftsAt(b, [['NS2', 'Exit A'], ['NS22', 'Exit B']]), ['Exit A'])
  assert.deepEqual(liftsAt(b, null), [])
  assert.equal(disrupted('NS', { disrupted: true, lines: ['NSL'] }), true)
  assert.equal(disrupted('EW', { disrupted: true, lines: ['NSL'] }), false)
  assert.equal(lineOf('SW4'), 'SK')
  assert.equal(lineOf('PTC'), 'PG')
})

test('around the loop: one train, though LTA cuts it in pieces', () => {
  const P = (head, stops, start) => ['CC', head, stops, [[0, ...stops.flatMap(() => [0, 240])].slice(0, stops.length * 2)], [[0, [start, 600, 600], [0, 3]]]]
  // A-B-C-D round, cut at A; every 10 minutes, the next piece starts when this one ends.
  const net = toNetwork({ stations: ['A', 'B', 'C', 'D'].map((n, i) => [`CC${i + 1}`, n, 1.3, 103.8]), services: [], patterns: [P('Clockwise', [0, 1, 2, 3, 0], 28800)] })
  const ends = net.patterns[0].profiles[0].arrive.at(-1)
  net.patterns.push({ ...net.patterns[0], byService: [{ service: 0, trips: [28800, 29400, 30000].map((s) => [s + ends, 0]) }] })
  const day = { trips: net.patterns.map((p) => p.byService[0].trips) }
  const [trip] = planTrip(net, day, 3, 1, 28800)
  assert.equal(trip.rides.length, 1, 'no change at A')
  assert.equal(trip.rides[0].to, 'A (loop)')
  assert.deepEqual(trip.rides[0].stops, [3, 0, 1])
  assert.equal(trainsBetween(net, day, 'CC', 3, 1, 99999), null, 'late trains around the loop: not known')
  assert.deepEqual(trainsBetween(net, day, 'CC', 1, 2, 99999), [], 'the last one has gone')
  assert.equal(trainsBetween(net, day, 'CC', 1, 9, 0), null)
})

test('two letters in the middle of a name are not that station', () => {
  const S = [{ name: 'Tanah Merah', text: 'tanahmerah', codes: ['EW4'] }]
  assert.deepEqual(searchStations(S, 'h&m'), [])
  assert.equal(searchStations(S, 'merah').length, 1)
  assert.equal(searchStations(S, 'ta').length, 1)
})
