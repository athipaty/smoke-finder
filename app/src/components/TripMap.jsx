import { CircleMarker, Polyline } from 'react-leaflet'
import { decodePolyline } from '../../../src/polyline.js'
import { LINES, lineOf } from '../railLogic.js'
import SgMap, { ExitMarker, PinMarker, YouMarker } from './SgMap.jsx'

const point = (p) => [p.lat, p.lng]
const pathOf = (leg) => leg.points ?? (leg.path ? decodePolyline(leg.path) : [point(leg.from), point(leg.to)])

// A whole trip: walks dotted, buses green, trains in the colour of their line.
export default function TripMap({ trip, from, to, exits = [] }) {
  const legs = trip.legs.map((leg) => ({ leg, path: pathOf(leg) }))
  const all = legs.flatMap((l) => l.path).map(([lat, lng]) => ({ lat, lng }))
  return (
    <SgMap center={from} fit={[from, to, ...all]} className="isolate h-[45dvh] w-full" options={{ zoomSnap: 0.25, scrollWheelZoom: false }}>
      {legs.map(({ leg, path }, i) =>
        leg.mode === 'walk' ? (
          <Polyline key={i} positions={path} interactive={false} weight={5} dashArray="1 9" className="stroke-stone-700 dark:stroke-stone-200" />
        ) : (
          <Polyline key={i} positions={path} interactive={false} weight={6} pathOptions={leg.mode === 'rail' ? { color: LINES[lineOf(leg.no)]?.colour ?? '#5b6a62' } : {}} className={leg.mode === 'bus' ? 'stroke-go dark:stroke-go-dark' : ''} />
        ),
      )}
      {legs
        .filter(({ leg }) => leg.mode !== 'walk')
        .flatMap(({ leg }, i) => [leg.from, leg.to].map((p, k) => <CircleMarker key={`${i}/${k}`} center={point(p)} radius={6} interactive={false} weight={3} fillOpacity={1} className="fill-white stroke-stone-900" />))}
      {exits.map((e, i) => e && <ExitMarker key={`exit${i}`} position={point(e)} code={e.code} />)}
      <YouMarker position={point(from)} />
      <PinMarker position={point(to)} colour="#c0392b" label={to.name} selected />
    </SgMap>
  )
}
