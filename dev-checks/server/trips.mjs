// Trips on the made-up timetable, against trying every train, and how long they take.
import { createRequire } from 'node:module'
import { planTrip, railDay, toNetwork, hhmm } from '../../app/src/railLogic.js'
const require = createRequire(import.meta.url)
process.env.LTA_ACCOUNT_KEY = 'k'
const raw = await require('./copy/routes/smoke/rail.js').buildNetwork(require('./made-up-feed.cjs')().zip)
let t = performance.now(); const net = toNetwork(JSON.parse(JSON.stringify(raw))); console.log('ready in', Math.round(performance.now() - t), 'ms')
const now = Date.parse('2026-12-30T08:10:00+08:00'); t = performance.now(); const day = railDay(net, now); console.log('day', Math.round(performance.now() - t), 'ms')
const S = (n) => net.stations.find((s) => s.name === n).i
// Every train as single hops in order of time (connection scan): the true earliest arrival.
const hops = []; net.patterns.forEach((p, n) => day.trips[n].forEach(([s, f], i) => { for (let k = 0; k + 1 < p.stops.length; k++) hops.push([s + p.profiles[f].leave[k], s + p.profiles[f].arrive[k + 1], p.stops[k], p.stops[k + 1], `${n}/${i}`]) })); hops.sort((a, b) => a[0] - b[0])
const truth = (a, b) => { const e = new Map([[a, day.now - 180]]), on = new Set(); for (const [l, r, x, y, id] of hops) if (l >= day.now && (on.has(id) || (e.get(x) ?? 1e9) + 180 <= l)) { on.add(id); if (r < (e.get(y) ?? 1e9)) e.set(y, r) } return e.get(b) }
let bad = 0, worst = 0, n = 0; for (let k = 0; k < 150; k++) { const a = (k * 37) % net.stations.length, b = (k * 53 + 11) % net.stations.length; if (a === b) continue; const t0 = performance.now(); const r = planTrip(net, day, a, b, day.now); worst = Math.max(worst, performance.now() - t0); n++; const best = Math.min(...r.map((x) => x.arrive)); if (best > truth(a, b) + 240) { bad++; if (bad < 4) console.log(net.stations[a].name, net.stations[b].name, best, truth(a, b)) } }
console.log(bad ? 'FAIL' : 'PASS', n, 'trips,', bad, 'worse than possible, slowest', Math.round(worst), 'ms')
for (const [a, b] of [['Ang Mo Kio', 'Bedok'], ['Khatib', 'Marine Parade'], ['Tampines', 'one-north']]) for (const r of planTrip(net, day, S(a), S(b), day.now)) console.log(a, '→', b, hhmm(r.leave), hhmm(r.arrive), r.rides.map((x) => `${x.line} to ${x.to}: ${x.stops.length - 1} stops, off ${net.stations[x.off].name}`).join(' | '))
