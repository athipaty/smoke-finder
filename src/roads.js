// Finds the way a bus takes along the roads, from the order of its stops and
// OpenStreetMap's roads. Used once by scripts/build-bus-lines.js, not in the app.
import { project, unproject } from './geo.js'

// How much longer than its real length a road counts: buses keep to the main roads.
const FACTOR = {
  motorway: 0.75, trunk: 0.8, primary: 0.9, secondary: 0.95, tertiary: 1, unclassified: 1.15, residential: 1.15, busway: 0.8, bus_guideway: 0.8, living_street: 1.5, service: 1.8,
}
const YES = /^(yes|designated|permissive|official)$/
const PRIVATE_COST = 3 // bus interchanges are often marked private; a last resort elsewhere
const U_TURN_M = 500
const NEAR_M = 60 // a stop is at most this far from its road
const MAX_PLACES = 16 // on how many roads one stop may lie, each direction counted
const WRONG_SIDE_M = 80 // people drive on the left, so a stop is on the left of the bus
const GRID_M = 100

function roadOf(tags = {}) {
  const forBus = YES.test(tags.bus ?? tags.psv ?? '')
  const kind = tags.highway?.replace(/_link$/, '')
  let factor = FACTOR[kind]
  if (!factor && forBus && kind === 'pedestrian') factor = 1
  if (!factor) return null
  if (!forBus) {
    if (tags.bus === 'no' || tags.motor_vehicle === 'no' || /^(parking_aisle|drive-through)$/.test(tags.service ?? '')) return null
    if (/^(no|private)$/.test(tags.access ?? '')) factor *= PRIVATE_COST
  }
  const both = tags['oneway:bus'] === 'no' || tags['oneway:psv'] === 'no' || /^opposite/.test(tags.busway ?? '')
  const oneway = tags.oneway ?? (/^(roundabout|circular)$/.test(tags.junction ?? '') || kind === 'motorway' ? 'yes' : 'no')
  return { factor, ahead: oneway !== '-1' || both, back: both || oneway === '-1' || !/^(yes|1|true)$/.test(oneway) }
}

// elements: Overpass ways with `out geom` (nodes and geometry), and turn restrictions.
export function buildRoads(elements) {
  const nodes = new Map() // OSM id -> index
  const xs = []
  const ys = []
  const edges = [] // { from, to, len, cost, way, ahead, back }: one bit of road, one direction
  const seen = new Set()
  for (const w of elements) {
    if (w.type !== 'way' || !w.nodes || !w.geometry || seen.has(w.id)) continue
    seen.add(w.id)
    const road = roadOf(w.tags)
    if (!road) continue
    const index = w.nodes.map((id, k) => {
      if (!nodes.has(id)) {
        const [x, y] = project(w.geometry[k].lat, w.geometry[k].lon)
        nodes.set(id, xs.length)
        xs.push(x)
        ys.push(y)
      }
      return nodes.get(id)
    })
    for (let k = 1; k < index.length; k++) {
      const [a, b] = [index[k - 1], index[k]]
      const len = Math.hypot(xs[b] - xs[a], ys[b] - ys[a])
      if (a === b) continue
      const at = edges.length
      if (road.ahead) edges.push({ from: a, to: b, len, cost: len * road.factor, way: w.id, ahead: true, back: road.back ? at + 1 : -1 })
      if (road.back) edges.push({ from: b, to: a, len, cost: len * road.factor, way: w.id, ahead: false, back: road.ahead ? at : -1 })
    }
  }
  const out = xs.map(() => [])
  edges.forEach((e, i) => out[e.from].push(i))

  const turns = new Map() // node -> [{ from, to, only }]
  for (const r of elements) {
    if (r.type !== 'relation' || !/^(no|only)_/.test(r.tags?.restriction ?? '') || /bus|psv/.test(r.tags.except ?? '')) continue
    const ref = (role, type) => r.members.filter((m) => m.role === role && m.type === type).map((m) => m.ref)
    const via = nodes.get(ref('via', 'node')[0])
    if (via === undefined) continue
    if (!turns.has(via)) turns.set(via, [])
    for (const from of ref('from', 'way')) for (const to of ref('to', 'way')) turns.get(via).push({ from, to, only: r.tags.restriction.startsWith('only') })
  }

  const grid = new Map()
  edges.forEach((e, i) => {
    const [x0, x1] = [Math.min(xs[e.from], xs[e.to]), Math.max(xs[e.from], xs[e.to])].map((v) => Math.floor(v / GRID_M))
    const [y0, y1] = [Math.min(ys[e.from], ys[e.to]), Math.max(ys[e.from], ys[e.to])].map((v) => Math.floor(v / GRID_M))
    for (let gx = x0; gx <= x1; gx++) for (let gy = y0; gy <= y1; gy++) (grid.get(`${gx},${gy}`) ?? grid.set(`${gx},${gy}`, []).get(`${gx},${gy}`)).push(i)
  })
  return { xs, ys, edges, out, turns, grid, legs: new Map(), places: new Map(), dist: new Float64Array(edges.length), via: new Int32Array(edges.length), mark: new Int32Array(edges.length), run: 0 }
}

// The bits of road a stop may lie on: [{ edge, t, cost }], t from 0 to 1 along it.
function placesOf(roads, stop) {
  const { xs, ys, edges, grid } = roads
  const [x, y] = project(stop.lat, stop.lng)
  const found = new Set()
  const [gx, gy] = [Math.floor(x / GRID_M), Math.floor(y / GRID_M)]
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const e of grid.get(`${gx + i},${gy + j}`) ?? []) found.add(e)
  const places = new Map() // the nearest bit of each road, so a junction full of short bits hides none
  for (const i of found) {
    const e = edges[i]
    const [dx, dy] = [xs[e.to] - xs[e.from], ys[e.to] - ys[e.from]]
    const t = Math.max(0, Math.min(1, ((x - xs[e.from]) * dx + (y - ys[e.from]) * dy) / (e.len * e.len || 1)))
    const [px, py] = [x - xs[e.from] - t * dx, y - ys[e.from] - t * dy]
    const d = Math.hypot(px, py)
    if (d > NEAR_M) continue
    const right = dx * py - dy * px < 0 && d > 3
    const place = { edge: i, t, cost: d * 3 + (right ? WRONG_SIDE_M : 0) + (e.cost / e.len > 1.5 ? 20 : 0) }
    const road = `${e.way}/${e.ahead}`
    if (!places.has(road) || place.cost < places.get(road).cost) places.set(road, place)
  }
  return [...places.values()].sort((a, b) => a.cost - b.cost).slice(0, MAX_PLACES)
}

// A small heap of [distance, edge].
function push(heap, item) {
  let i = heap.push(item) - 1
  while (i) {
    const p = (i - 1) >> 1
    if (heap[p][0] <= item[0]) break
    heap[i] = heap[p]
    i = p
  }
  heap[i] = item
}
function pop(heap) {
  const top = heap[0]
  const last = heap.pop()
  if (heap.length) {
    let i = 0
    for (;;) {
      let c = 2 * i + 1
      if (c >= heap.length) break
      if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++
      if (heap[c][0] >= last[0]) break
      heap[i] = heap[c]
      i = c
    }
    heap[i] = last
  }
  return top
}

function mayTurn(roads, a, b) {
  const rules = roads.turns.get(a.to)?.filter((r) => r.from === a.way)
  if (!rules?.length) return true
  if (rules.some((r) => !r.only && r.to === b.way && a.way !== b.way)) return false
  const only = rules.filter((r) => r.only)
  return !only.length || only.some((r) => r.to === b.way)
}

// The cheapest way from one place on the roads to each of `goals`: [{ cost, edges } | null]
function waysFrom(roads, start, goals, limit) {
  const { edges, out, dist, via, mark } = roads
  const run = ++roads.run // marks this search's entries: 2 * run seen, 2 * run + 1 done
  const heap = []
  const wanted = new Set(goals.map((g) => g.edge))
  const relax = (i, at) => {
    const e = edges[i]
    for (const n of out[e.to]) {
      const uturn = n === e.back
      if (!uturn && !mayTurn(roads, e, edges[n])) continue
      const d = at + edges[n].cost + (uturn ? U_TURN_M : 0)
      if (d > limit || mark[n] === 2 * run + 1 || (mark[n] === 2 * run && dist[n] <= d)) continue
      mark[n] = 2 * run
      dist[n] = d
      via[n] = i
      push(heap, [d, n])
    }
  }
  relax(start.edge, (1 - start.t) * edges[start.edge].cost)
  while (heap.length && wanted.size) {
    const [d, i] = pop(heap)
    if (mark[i] !== 2 * run || d > dist[i]) continue
    mark[i] = 2 * run + 1
    wanted.delete(i)
    relax(i, d)
  }
  return goals.map((g) => {
    if (g.edge === start.edge && g.t >= start.t) return { cost: (g.t - start.t) * edges[g.edge].cost, edges: [g.edge] }
    if (mark[g.edge] !== 2 * run + 1) return null
    const path = [g.edge]
    let i = via[g.edge]
    while (i !== start.edge) {
      path.push(i)
      i = via[i]
    }
    path.push(start.edge)
    return { cost: dist[g.edge] - (1 - g.t) * edges[g.edge].cost, edges: path.reverse() }
  })
}

// stops: [{ code, lat, lng }] -> for each leg [[x, y], ...] along the roads, or null.
export function followRoads(roads, stops) {
  const { xs, ys, edges } = roads
  const places = (s) => roads.places.get(s.code) ?? roads.places.set(s.code, placesOf(roads, s)).get(s.code)
  const between = (a, b) => {
    const key = `${a.code}>${b.code}`
    if (!roads.legs.has(key)) {
      const limit = Math.hypot(...[0, 1].map((k) => project(a.lat, a.lng)[k] - project(b.lat, b.lng)[k])) * 3 + 3000
      roads.legs.set(key, places(a).map((p) => waysFrom(roads, p, places(b), limit)))
    }
    return roads.legs.get(key)
  }
  // Best choice of places for the whole line (Viterbi); starts afresh after a gap.
  let state = places(stops[0]).map((p) => ({ cost: p.cost, before: null, place: p }))
  const ends = [state]
  for (let k = 1; k < stops.length; k++) {
    const ways = between(stops[k - 1], stops[k])
    let next = places(stops[k]).map((p, j) => {
      let best = null
      state.forEach((s, i) => {
        const way = ways[i]?.[j]
        if (way && s && (!best || s.cost + way.cost < best.cost)) best = { cost: s.cost + way.cost, before: s, way, place: p }
      })
      return best && { ...best, cost: best.cost + p.cost }
    })
    if (!next.some(Boolean)) next = places(stops[k]).map((p) => ({ cost: p.cost, before: null, place: p }))
    ends.push((state = next))
  }
  const legs = Array(stops.length - 1).fill(null)
  let at = null
  const pick = (list) => list.filter(Boolean).reduce((a, b) => (!a || b.cost < a.cost ? b : a), null)
  const point = ({ edge, t }) => {
    const e = edges[edge]
    return [xs[e.from] + t * (xs[e.to] - xs[e.from]), ys[e.from] + t * (ys[e.to] - ys[e.from])]
  }
  for (let k = stops.length - 1; k > 0; k--) {
    at ??= pick(ends[k])
    if (at?.before) legs[k - 1] = [point(at.before.place), ...at.way.edges.slice(0, -1).map((i) => [xs[edges[i].to], ys[edges[i].to]]), point(at.place)]
    at = at?.before ?? null
  }
  return legs
}

export const lengthOf = (path) => path.reduce((sum, p, i) => (i ? sum + Math.hypot(p[0] - path[i - 1][0], p[1] - path[i - 1][1]) : 0), 0)

// Leaves out points that lie within `metres` of the line without them.
export function simplify(path, metres = 2) {
  if (path.length < 3) return path
  const [a, b] = [path[0], path[path.length - 1]]
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
  let far = 0
  let at = 0
  for (let i = 1; i < path.length - 1; i++) {
    const [px, py] = [path[i][0] - a[0], path[i][1] - a[1]]
    const t = Math.max(0, Math.min(1, (px * dx + py * dy) / (dx * dx + dy * dy || 1)))
    const d = Math.hypot(px - t * dx, py - t * dy)
    if (d > far) [far, at] = [d, i]
  }
  return far <= metres ? [a, b] : [...simplify(path.slice(0, at + 1), metres).slice(0, -1), ...simplify(path.slice(at), metres)]
}

export const toLatLng = (path) => path.map(([x, y]) => unproject(x, y))
