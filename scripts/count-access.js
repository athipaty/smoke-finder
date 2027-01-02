// What OpenStreetMap knows about wheelchairs in Singapore: only counts, nothing is saved.
//   node scripts/count-access.js
const OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter']
async function overpass(query) {
  for (let i = 1; i <= 9; i++) {
    const res = await fetch(OVERPASS[(i - 1) % 3], { method: 'POST', headers: { 'User-Agent': 'ridesoon-sg/0.1 (data pipeline)' }, body: new URLSearchParams({ data: query }), signal: AbortSignal.timeout(200_000) }).catch((err) => ({ status: err.message }))
    const body = res.ok ? await res.json().catch(() => null) : null
    if (body?.elements?.length && !/runtime error/i.test(body.remark ?? '')) return body.elements
    console.log(`Overpass ${res.status}, again`)
    await new Promise((r) => setTimeout(r, 8_000 * i))
  }
  throw new Error('Overpass did not answer')
}
const q = (body) => overpass(`[out:json][timeout:180];area["ISO3166-1"="SG"]->.sg;(${body});out center tags;`)
const all = await q('nwr["wheelchair"](area.sg);nwr["toilets:wheelchair"](area.sg);nwr["amenity"="toilets"](area.sg);nwr["highway"="elevator"](area.sg);nwr["railway"="subway_entrance"](area.sg);nwr["name"]["amenity"~"^(restaurant|cafe|fast_food|food_court|clinic|hospital|library|community_centre|place_of_worship|pharmacy|bank)$"](area.sg);nwr["name"]["shop"](area.sg);nwr["name"]["tourism"](area.sg);nwr["name"]["leisure"~"^(park|garden|sports_centre|nature_reserve)$"](area.sg);')
const table = {}
for (const { tags: t } of all) {
  const kind = t.highway === 'elevator' ? 'elevator' : t.railway === 'subway_entrance' ? 'station exit' : t.highway === 'bus_stop' ? 'bus stop' : t.shop ? (t.shop === 'mall' ? 'mall' : 'shop') : t.amenity ?? (t.tourism ? 'tourism' : t.leisure ?? (t.building ? 'building' : t.highway ? 'road or path' : 'other'))
  const row = (table[kind] ??= { all: 0, yes: 0, limited: 0, no: 0, toilet: 0 })
  row.all++
  if (['yes', 'designated'].includes(t.wheelchair)) row.yes++
  else if (row[t.wheelchair] != null) row[t.wheelchair]++
  if (t['toilets:wheelchair'] === 'yes') row.toilet++
}
console.table(Object.fromEntries(Object.entries(table).filter(([, r]) => r.yes + r.limited + r.no + r.toilet > 3).sort((a, b) => b[1].yes - a[1].yes)))
