// Works out the way every bus takes along the roads and writes one small file
// per bus to app/public/lines/, which the app draws on its map.
//
//   npm run lines             (downloads what is missing into data/raw/)
//   npm run lines -- --fresh  (downloads everything again)
//
// Roads: OpenStreetMap (ODbL, credited on the map). Stops and routes: our server, from LTA.
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { encodePolyline } from '../src/polyline.js'
import { buildRoads, followRoads, lengthOf, simplify, toLatLng } from '../src/roads.js'
import { project } from '../src/geo.js'

const ROOT = join(import.meta.dirname, '..')
const RAW = join(ROOT, 'data', 'raw')
const OUT = join(ROOT, 'app', 'public', 'lines')
const API = process.env.SMOKE_API ?? 'https://center-kitchen-backend.onrender.com/api/smoke/transport'
// Tried in turn when one is busy, as in fetch-data.js.
const OVERPASS = process.env.OVERPASS_URL ? [process.env.OVERPASS_URL] : ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter']
const FRESH = process.argv.includes('--fresh')
// Singapore and Johor Bahru, where some buses end, in tiles the server can manage.
const TILES = { s: 1.2, w: 103.6, n: 1.51, e: 104.04, rows: 2, cols: 3 }
const KINDS = 'motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|service|busway|bus_guideway|pedestrian|(motorway|trunk|primary|secondary|tertiary)_link'
const TOO_LONG = 6 // times the straight distance: more likely a wrong match than a road

async function keep(name, load) {
  const path = join(RAW, name)
  if (!FRESH) {
    const had = await readFile(path, 'utf8').catch(() => null)
    if (had) return JSON.parse(had)
  }
  const body = await load()
  await writeFile(path, JSON.stringify(body))
  console.log(`saved ${name}`)
  return body
}
const json = async (url) => {
  const res = await fetch(url, { signal: AbortSignal.timeout(60_000) })
  if (!res.ok) throw new Error(`${url}: ${res.status}`)
  return res.json()
}
async function overpass(query) {
  for (let i = 1; ; i++) {
    const res = await fetch(OVERPASS[(i - 1) % OVERPASS.length], { method: 'POST', headers: { 'User-Agent': 'ridesoon-sg/0.1 (data pipeline)' }, body: new URLSearchParams({ data: query }), signal: AbortSignal.timeout(300_000) }).catch((err) => ({ status: err.message }))
    const body = res.ok ? await res.json().catch(() => null) : null
    if (body && !/runtime error/i.test(body.remark ?? '')) return body
    if (i === 12) throw new Error(`Overpass: ${body?.remark ?? res.status}`)
    console.log(`Overpass ${res.status}, again in ${10 * i} s`)
    await new Promise((r) => setTimeout(r, 10_000 * i))
  }
}

await mkdir(RAW, { recursive: true })
// The saved list is for a server that doesn't have the address yet.
const routes = await keep('bus-routes.json', () => json(`${API}/route-list`).catch(async () => JSON.parse(await readFile(join(ROOT, 'data', 'bus-routes.json'), 'utf8'))))
const stops = new Map((await keep('bus-stops.json', () => json(`${API}/stop-list`))).map(([code, name, , lat, lng]) => [code, { code, name, lat, lng }]))
const elements = []
for (let r = 0; r < TILES.rows; r++) {
  for (let c = 0; c < TILES.cols; c++) {
    const [h, w] = [(TILES.n - TILES.s) / TILES.rows, (TILES.e - TILES.w) / TILES.cols]
    const box = [TILES.s + r * h, TILES.w + c * w, TILES.s + (r + 1) * h, TILES.w + (c + 1) * w].map((v) => v.toFixed(4)).join(',')
    const tile = await keep(`osm-roads-${r}-${c}.json`, () => overpass(`[out:json][timeout:240];way["highway"~"^(${KINDS})$"](${box});out body geom;relation["type"="restriction"](${box});out body;`))
    for (const el of tile.elements) elements.push(el)
  }
}

const roads = buildRoads(elements)
console.log(`${roads.edges.length} bits of road, ${Object.keys(routes).length} buses, ${stops.size} stops`)
await rm(OUT, { recursive: true, force: true })
await mkdir(OUT, { recursive: true })
let [good, missing, bytes] = [0, 0, 0]
const odd = []
for (const [no, directions] of Object.entries(routes)) {
  const legs = {}
  for (const codes of directions) {
    const list = codes.map((c) => stops.get(c)).filter(Boolean)
    followRoads(roads, list).forEach((path, i) => {
      const [a, b] = [list[i], list[i + 1]]
      const straight = lengthOf([project(a.lat, a.lng), project(b.lat, b.lng)])
      if (!path || (lengthOf(path) > 1000 && lengthOf(path) > straight * TOO_LONG)) {
        missing++
        odd.push(`${no}: ${a.name} (${a.code}) > ${b.name} (${b.code}) ${path ? `${Math.round(lengthOf(path))} m for ${Math.round(straight)} m` : 'no road'}`)
        return
      }
      good++
      legs[`${a.code}>${b.code}`] = encodePolyline(toLatLng(simplify(path)))
    })
  }
  const body = JSON.stringify(legs)
  bytes += body.length
  await writeFile(join(OUT, `${no.toUpperCase()}.json`), body)
}
console.log(`${good} legs along the roads, ${missing} left straight, ${(bytes / 1e6).toFixed(1)} MB in ${Object.keys(routes).length} files`)
console.log(odd.join('\n'))
if (good < 20 * missing) throw new Error('Too many legs without a road: check the data before publishing')
