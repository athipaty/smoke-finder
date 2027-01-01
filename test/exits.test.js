import { test } from 'node:test'
import assert from 'node:assert/strict'
import { packExits, stationKey } from '../src/exits.js'
import { nearestExit, tripExits } from '../app/src/exitLogic.js'

const f = (name, code, lng, lat) => ({ properties: { STATION_NA: name, EXIT_CODE: code }, geometry: { type: 'Point', coordinates: [lng, lat] } })

test('the list of exits, small and sorted', () => {
  const html = { properties: { Description: '<table><tr><th>STATION_NA</th> <td>ORCHARD MRT STATION</td></tr><tr><th>EXIT_CODE</th> <td>Exit 2</td></tr></table>' }, geometry: { coordinates: [103.831, 1.303, 0] } }
  assert.deepEqual(packExits([f('ORCHARD MRT STATION', 'Exit 10', 103.83, 1.3), html, html]), { orchard: [['2', 1.303, 103.831], ['10', 1.3, 103.83]] })
  assert.equal(stationKey("Queen's Town MRT Station"), 'queenstown')
  assert.equal(stationKey('one-north'), stationKey('ONE-NORTH MRT STATION'))
})

test('the exit on the side you go to', () => {
  const exits = { bedok: [['A', 1.324, 103.929], ['B', 1.324, 103.931]] }
  const at = { name: 'Bedok MRT', lat: 1.324, lng: 103.93 }
  assert.equal(nearestExit(exits, at, { lat: 1.325, lng: 103.94 }).code, 'B')
  assert.equal(nearestExit(exits, { ...at, name: 'Simei' }, at), null, 'not in the list')
  assert.equal(nearestExit(exits, { ...at, lat: 1.4 }, at), null, 'a station of this name somewhere else')
  const walk = (from, to) => ({ mode: 'walk', from, to })
  const home = { lat: 1.324, lng: 103.92 }, mall = { lat: 1.324, lng: 103.94 }
  const legs = [walk(home, at), { mode: 'rail', from: at, to: at }, walk(at, at), { mode: 'rail', from: at, to: at }, walk(at, mall)]
  assert.deepEqual(tripExits(exits, { legs }, home, mall).map((e) => e && [e.way, e.code]), [['in', 'A'], null, null, null, ['out', 'B']], 'no exit when changing trains')
})
