// MRT and LRT station exits.

// "ORCHARD MRT STATION", "Orchard MRT" and "Orchard" are one station.
export const stationKey = (name) =>
  String(name ?? '').toLowerCase().replace(/\b(mrt|lrt|station|stn)\b/g, '').replace(/[^a-z0-9]/g, '')

// "Exit A" -> "A"
const exitCode = (s) => String(s ?? '').replace(/exit/i, '').trim().toUpperCase()

// The list of data.gov.sg -> { station key: [[exit, lat, lng], …] }, sorted.
export function packExits(features) {
  const stations = {}
  for (const { properties: p, geometry } of features) {
    // Older versions of the list hide the fields in an HTML table.
    const field = (key) => p[key] ?? new RegExp(`<th>${key}</th>\\s*<td>(.*?)</td>`, 'i').exec(p.Description ?? '')?.[1]
    const key = stationKey(field('STATION_NA'))
    const code = exitCode(field('EXIT_CODE'))
    const [lng, lat] = geometry?.coordinates ?? []
    if (!key || !code || code.length > 3 || !lat) continue
    const list = (stations[key] ??= [])
    const at = [code, Number(lat.toFixed(5)), Number(lng.toFixed(5))]
    if (!list.some((e) => e.join() === at.join())) list.push(at)
  }
  for (const list of Object.values(stations)) list.sort((a, b) => a[0].localeCompare(b[0], 'en', { numeric: true }))
  return stations
}
