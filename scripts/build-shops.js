// Named shops, food places, clinics, schools and sights from OpenStreetMap (ODbL,
// credited in the app), for the search: app/public/shops/<two letters>.json
//   npm run shops
import { mkdir, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { filesOf, wordsOf } from '../src/shops.js'

const OUT = join(import.meta.dirname, '..', 'app', 'public', 'shops')
const API = process.env.SMOKE_API ?? 'https://center-kitchen-backend.onrender.com/api/smoke/transport'
const OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter']
const AMENITIES = 'restaurant|cafe|fast_food|food_court|bar|pub|ice_cream|clinic|hospital|doctors|dentist|pharmacy|veterinary|bank|school|college|university|kindergarten|childcare|library|cinema|theatre|arts_centre|community_centre|marketplace|post_office|police|place_of_worship|courthouse|townhall|events_venue|nightclub|language_school|music_school|training'
const LEISURE = 'fitness_centre|sports_centre|park|garden|nature_reserve|bowling_alley|stadium|swimming_pool|water_park|dance|amusement_arcade'

async function overpass(query) {
  for (let i = 1; ; i++) {
    const res = await fetch(OVERPASS[(i - 1) % OVERPASS.length], { method: 'POST', headers: { 'User-Agent': 'ridesoon-sg/0.1 (data pipeline)' }, body: new URLSearchParams({ data: query }), signal: AbortSignal.timeout(300_000) }).catch((err) => ({ status: err.message }))
    const body = res.ok ? await res.json().catch(() => null) : null
    if (body?.elements?.length && !/runtime error/i.test(body.remark ?? '')) return body.elements
    if (i === 12) throw new Error(`Overpass: ${body?.remark ?? res.status}`)
    console.log(`Overpass ${res.status} ${body?.remark ?? ''}, again in ${10 * i} s`)
    await new Promise((r) => setTimeout(r, 10_000 * i))
  }
}
const inSg = '[out:json][timeout:240];area["ISO3166-1"="SG"]->.sg;'
const places = await overpass(`${inSg}(nwr["name"]["shop"](area.sg);nwr["name"]["amenity"~"^(${AMENITIES})$"](area.sg);nwr["name"]["leisure"~"^(${LEISURE})$"](area.sg);nwr["name"]["tourism"](area.sg);nwr["name"]["healthcare"](area.sg););out center tags;`)
const malls = (await overpass(`${inSg}(way["shop"="mall"]["name"](area.sg);relation["shop"="mall"]["name"](area.sg););out geom;`))
  .map((el) => ({ name: el.tags.name, rings: (el.geometry ? [el.geometry] : (el.members ?? []).filter((m) => m.role !== 'inner' && m.geometry).map((m) => m.geometry)) }))
const stops = await (await fetch(`${API}/stop-list`, { signal: AbortSignal.timeout(60_000) })).json()
console.log(`${places.length} places, ${malls.length} malls, ${stops.length} stops`)

const inside = ({ lat, lon }, ring) => {
  let yes = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [a, b] = [ring[i], ring[j]]
    if (a.lat > lat !== b.lat > lat && lon < ((b.lon - a.lon) * (lat - a.lat)) / (b.lat - a.lat) + a.lon) yes = !yes
  }
  return yes
}
const nearestStop = (p) => {
  let best = null
  for (const s of stops) {
    const d = (s[3] - p.lat) ** 2 + (s[4] - p.lon) ** 2
    if (!best || d < best.d) best = { d, name: s[1] }
  }
  return best.name
}
const files = {}
const seen = new Set()
const n = { shops: 0, inMall: 0, street: 0, stop: 0, twice: 0 }
for (const el of places) {
  const t = el.tags
  const p = el.center ?? el
  const latin = /[a-z0-9]/i.test(t.name)
  const name = (latin ? t.name : t['name:en'] ?? '').trim()
  if (/\bRC\b|\bRN\b|residents['’]? ?(committee|network|corner)/i.test(name)) continue // many, and nobody travels there by name
  if (!name || name.length > 80 || !p.lat || t.shop === 'vacant' || t.shop === 'no') continue
  const mall = t.shop !== 'mall' && malls.find((m) => m.name !== name && m.rings.some((r) => inside(p, r)))
  const street = t['addr:street'] && [t['addr:housenumber'], t['addr:street']].filter(Boolean).join(' ')
  const detail = mall ? mall.name : street || `~${nearestStop(p)}` // ~: near this bus stop
  // The same place drawn twice, as a point and as a building.
  const key = `${wordsOf(name).join('')}/${p.lat.toFixed(3)}/${p.lon.toFixed(3)}`
  if (seen.has(key)) {
    n.twice++
    continue
  }
  seen.add(key)
  n.shops++
  n[mall ? 'inMall' : street ? 'street' : 'stop']++
  for (const f of filesOf(name)) (files[f] ??= []).push([name, detail, Number(p.lat.toFixed(5)), Number(p.lon.toFixed(5))])
}
console.log(n)
if (n.shops < 8000) throw new Error('Too few places: nothing saved')
await rm(OUT, { recursive: true, force: true })
await mkdir(OUT, { recursive: true })
const sizes = []
for (const [f, list] of Object.entries(files)) {
  const body = JSON.stringify(list.sort((a, b) => a[0].localeCompare(b[0])))
  sizes.push([body.length, f, list.length])
  await writeFile(join(OUT, `${f}.json`), body)
}
sizes.sort((a, b) => b[0] - a[0])
console.log(`${sizes.length} files, ${(sizes.reduce((s, x) => s + x[0], 0) / 1e6).toFixed(1)} MB, biggest: ${sizes.slice(0, 6).map((x) => `${x[1]} ${Math.round(x[0] / 1000)} kB`).join(', ')}`)
