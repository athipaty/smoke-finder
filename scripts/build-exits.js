// Every MRT and LRT station exit from LTA's list on data.gov.sg, small enough
// for a phone: app/public/exits.json = { orchard: [["1", 1.30401, 103.8322]] }
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { packExits } from '../src/exits.js'

const DATASET = 'd_b39d3a0871985372d7e1637193335da5' // "LTA MRT Station Exit (GEOJSON)"
const OUT = join(import.meta.dirname, '..', 'app', 'public', 'exits.json')

const get = async (url) => {
  const res = await fetch(url, { signal: AbortSignal.timeout(60_000) })
  if (!res.ok) throw new Error(`${new URL(url).host} answered ${res.status}`)
  return res.json()
}
const { data } = await get(`https://api-open.data.gov.sg/v1/public/api/datasets/${DATASET}/poll-download`)
if (!data?.url) throw new Error('data.gov.sg did not return a download URL')
const { features } = await get(data.url)
console.log('first:', JSON.stringify(features[0]))
const exits = packExits(features)
const stations = Object.keys(exits).length
const n = Object.values(exits).flat().length
console.log(`${features.length} in the list, ${n} exits of ${stations} stations`)
for (const [name, list] of Object.entries(exits)) {
  const codes = list.map((e) => e[0])
  const twice = codes.length !== new Set(codes).size ? '  SAME NUMBER TWICE' : ''
  console.log(`${name}: ${codes.join(' ')}${twice}`)
}
if (stations < 120 || n < 400) throw new Error('Too few exits: the list has changed, nothing saved')
await writeFile(OUT, JSON.stringify(exits))
