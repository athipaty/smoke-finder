// Where a wheelchair can go: places, toilets and station exits, from what
// OpenStreetMap's volunteers say (ODbL, credited in the app): app/public/access.json
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { packAccess } from '../src/access.js'

const PUBLIC = join(import.meta.dirname, '..', 'app', 'public')
const OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter']

async function overpass(query) {
  for (let i = 1; i <= 9; i++) {
    const res = await fetch(OVERPASS[(i - 1) % OVERPASS.length], { method: 'POST', headers: { 'User-Agent': 'ridesoon-sg/0.1 (data pipeline)' }, body: new URLSearchParams({ data: query }), signal: AbortSignal.timeout(200_000) }).catch((err) => ({ status: err.message }))
    const body = res.ok ? await res.json().catch(() => null) : null
    if (body?.elements?.length && !/runtime error/i.test(body.remark ?? '')) return body.elements
    console.log(`Overpass ${res.status}, again`)
    await new Promise((r) => setTimeout(r, 8_000 * i))
  }
  throw new Error('Overpass did not answer')
}
const elements = await overpass('[out:json][timeout:180];area["ISO3166-1"="SG"]->.sg;(nwr["wheelchair"](area.sg);nwr["toilets:wheelchair"](area.sg););out center tags;')
const exits = JSON.parse(await readFile(join(PUBLIC, 'exits.json'), 'utf8'))
const packed = packAccess(elements, exits)

const count = (list) => list.reduce((n, a) => ({ ...n, [['', 'yes', 'partly', 'no'][a]]: (n[['', 'yes', 'partly', 'no'][a]] ?? 0) + 1 }), {})
const known = Object.values(packed.exits).flatMap((e) => Object.values(e))
console.log(`${elements.length} elements; places`, count(packed.places.map((p) => p[3])), `; ${packed.toilets.length} toilets; exits`, count(known), `of ${Object.values(exits).flat().length} at ${Object.keys(packed.exits).length} stations`)
if (packed.places.length < 1200 || packed.toilets.length < 150 || known.length < 150) throw new Error('Too little: nothing saved')
await writeFile(join(PUBLIC, 'access.json'), JSON.stringify(packed))
