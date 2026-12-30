import test from 'node:test'
import assert from 'node:assert/strict'
import { unproject } from '../src/geo.js'
import { decodePolyline, encodePolyline } from '../src/polyline.js'
import { buildRoads, followRoads, lengthOf, simplify } from '../src/roads.js'

// A square of roads, 400 m a side, corners 1 (0,0) 2 (400,0) 3 (400,400) 4 (0,400).
const at = { 1: [0, 0], 2: [400, 0], 3: [400, 400], 4: [0, 400] }
const ll = ([x, y]) => unproject(x, y)
const way = (id, nodes, tags = {}) => ({ type: 'way', id, nodes, tags: { highway: 'secondary', ...tags }, geometry: nodes.map((n) => ({ lat: ll(at[n])[0], lon: ll(at[n])[1] })) })
const stop = (code, x, y) => ({ code, lat: ll([x, y])[0], lng: ll([x, y])[1] })
const square = (tags = {}) => [way(1, [1, 2], tags[1]), way(2, [2, 3], tags[2]), way(3, [3, 4], tags[3]), way(4, [4, 1], tags[4])]
const metres = (elements, ...stops) => followRoads(buildRoads(elements), stops).map((leg) => leg && Math.round(lengthOf(leg)))
const A = stop('A', 200, 8) // north of the bottom road: on the left going east
const B = stop('B', 392, 200) // west of the right road: on the left going north

test('round the corner, not straight across', () => {
  assert.deepEqual(metres(square(), A, B), [400])
})

test('one-way streets and forbidden turns make it go round', () => {
  assert.deepEqual(metres(square({ 2: { oneway: '-1' } }), A, stop('B', 408, 200)), [1200])
  const no = { type: 'relation', id: 9, tags: { restriction: 'no_left_turn' }, members: [{ type: 'way', ref: 1, role: 'from' }, { type: 'node', ref: 2, role: 'via' }, { type: 'way', ref: 2, role: 'to' }] }
  assert.ok(metres([...square(), no], A, B)[0] > 1000)
  assert.deepEqual(metres([...square(), { ...no, tags: { ...no.tags, except: 'bus' } }], A, B), [400])
})

test('a bus may use what is closed to cars, and keeps off car parks', () => {
  assert.deepEqual(metres(square({ 2: { motor_vehicle: 'no', bus: 'yes' } }), A, B), [400])
  assert.deepEqual(metres(square({ 2: { motor_vehicle: 'no' } }), A, B), [null], 'no road by the stop')
})

test('a stop far from any road leaves a gap, the rest still follows the roads', () => {
  assert.deepEqual(metres(square(), A, stop('X', 200, 200), A, B), [null, null, 400])
})

test('lines get shorter to store and stay in place', () => {
  assert.deepEqual(simplify([[0, 0], [50, 1], [100, 0], [100, 100]]), [[0, 0], [100, 0], [100, 100]])
  const p = [[1.35123, 103.84871], [1.34, 103.85], [1.36001, 103.8]]
  assert.deepEqual(decodePolyline(encodePolyline(p)), p)
})

test('at a junction full of short bits the right road is still found', () => {
  // A slip road of 20 bits next to the stop, leading away; the bus goes straight on.
  const extra = {}
  const ids = Array.from({ length: 21 }, (_, i) => ((extra[100 + i] = [190 + i, 7]), 100 + i))
  Object.assign(at, extra, { 121: [300, -400] })
  assert.deepEqual(metres([...square(), way(5, [...ids, 121], { oneway: 'yes' })], A, B), [400])
})
