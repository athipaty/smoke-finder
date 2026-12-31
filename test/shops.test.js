import { test } from 'node:test'
import assert from 'node:assert/strict'
import { asOnMap, filesOf, searchShops, wordsOf } from '../src/shops.js'

const SHOPS = [["McDonald's", 'Jem', 1.333, 103.743], ["McDonald's", 'VivoCity', 1.264, 103.822], ['UNIQLO', 'VivoCity', 1.264, 103.822], ['Don Don Donki', 'Jem', 1.333, 103.743], ['The Coffee Bean & Tea Leaf', 'Jem', 1.333, 103.743], ['Old McKinley', 'x', 1.3, 103.8]]
const near = (p) => Math.abs(p.lat - 1.264) * 1e5
const find = (q) => searchShops(SHOPS, q, near).map((s) => `${s.name} ${s.detail}`)

test('shops by any word, the nearest first', () => {
  assert.deepEqual(find('mcdonald'), ["McDonald's VivoCity", "McDonald's Jem"])
  assert.deepEqual(find('mc donalds'), ["McDonald's VivoCity", "McDonald's Jem"])
  assert.deepEqual(find('mcdonald jem'), ["McDonald's Jem"])
  assert.deepEqual(find('donki'), ['Don Don Donki Jem'])
  assert.deepEqual(find('coffee bean'), ['The Coffee Bean & Tea Leaf Jem'])
  assert.deepEqual(find('jem'), [], 'a mall is not a shop in it')
  assert.deepEqual(find('u'), [])
})
test('the small files to look in', () => {
  assert.deepEqual(wordsOf("Café d'Or @ 313"), ['cafe', 'dor', '313'])
  assert.deepEqual(filesOf('The Coffee Bean & Tea Leaf'), ['co', 'be', 'te', 'le'])
  assert.deepEqual(filesOf('the'), ['th'])
  assert.deepEqual(filesOf('H&M'), ['hm'])
  assert.deepEqual(filesOf('hm'), ['hm'])
  assert.deepEqual(filesOf('老'), [])
  assert.deepEqual(['NTUC FairPrice', 'ntuc health', '711', '7-11', 'seven eleven', 'macs', 'MacDonalds', 'mackenzie'].map(asOnMap), ['FairPrice', 'ntuc health', '7-eleven', '7-eleven', '7-eleven', 'mcdonald', 'mcdonalds', 'mackenzie'])
})
