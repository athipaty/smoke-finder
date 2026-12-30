import { useEffect, useState } from 'react'
import { CircleMarker, Polyline, Tooltip, useMap, useMapEvents } from 'react-leaflet'
import { useArrivals } from '../arrivals.js'
import { msLeft } from '../busLogic.js'
import { lineThrough, useBusLines } from '../busLines.js'
import { useI18n } from '../i18n/index.jsx'
import { timeLabel } from './busKit.jsx'
import Icon from './Icon.jsx'
import SgMap, { PinMarker, YouMarker } from './SgMap.jsx'

const TAP_PX = 32 // a tap this close to a stop means that stop
const STILL = { dragging: false, touchZoom: false, doubleClickZoom: false, scrollWheelZoom: false, boxZoom: false, keyboard: false }
const point = (s) => [s.lat, s.lng]

// The stop nearest to the tap: the dots themselves are too small for a finger.
function PickStop({ stops, onPick }) {
  const map = useMapEvents({
    click: (e) => {
      const near = stops.map((s) => ({ s, px: map.latLngToContainerPoint(point(s)).distanceTo(e.containerPoint) })).sort((a, b) => a.px - b.px)[0]
      if (near?.px <= TAP_PX) onPick(near.s)
    },
  })
  return null
}

const Name = ({ children }) => (
  <Tooltip permanent direction="auto" offset={[8, 0]} className="route-name">
    {children}
  </Tooltip>
)

// The way from stop to stop. Past `selected` it's strong; what the bus did before is pale.
function RouteLine({ stops, selected, legs }) {
  const map = useMap()
  const [zoom, setZoom] = useState(map.getZoom())
  useMapEvents({ zoomend: () => setZoom(map.getZoom()) })
  useEffect(() => setZoom(map.getZoom()), [map]) // the line was fitted before the listener was there
  const at = Math.max(0, stops.findIndex((s) => s.code === selected))
  const last = stops[stops.length - 1]
  const mine = stops.find((s) => s.code === selected)
  return (
    <>
      <Polyline positions={lineThrough(stops, legs).line} interactive={false} weight={9} className="stroke-white dark:stroke-stone-950" />
      <Polyline positions={lineThrough(stops.slice(0, at + 1), legs).line} interactive={false} weight={5} className="stroke-stone-500 dark:stroke-stone-400" />
      <Polyline positions={lineThrough(stops.slice(at), legs).line} interactive={false} weight={5} className="stroke-go dark:stroke-go-dark" />
      {stops.map((s, i) => (
        <CircleMarker
          key={`${s.code}/${i}`}
          center={point(s)}
          radius={i === stops.length - 1 ? 7 : zoom < 13 ? 1.5 : zoom < 15 ? 4 : 6}
          interactive={false}
          weight={2}
          fillOpacity={1}
          className={`fill-white dark:fill-stone-950 ${i < at ? 'stroke-stone-500 dark:stroke-stone-400' : 'stroke-go dark:stroke-go-dark'}`}
        >
          {i === stops.length - 1 && last.code !== selected && <Name>{s.name}</Name>}
        </CircleMarker>
      ))}
      {mine && (
        <>
          <PinMarker key={mine.code} position={point(mine)} colour="#177a45" label={mine.name} selected />
          <CircleMarker center={point(mine)} radius={1} interactive={false} opacity={0} fillOpacity={0}>
            <Name>{mine.name}</Name>
          </CircleMarker>
        </>
      )}
    </>
  )
}

// The whole line, small enough to fit: a picture that opens the big map, so it
// never catches a finger that only wants to scroll the page.
export default function RouteMap({ no, stops, selected, position, onOpen }) {
  const { t } = useI18n()
  const legs = useBusLines(no)
  return (
    <div className="card relative mt-2 h-[60dvh] overflow-hidden">
      <div className="absolute inset-0 isolate" inert="">
        <SgMap center={stops[0]} fit={stops} className="h-full w-full" options={{ ...STILL, zoomSnap: 0.25 }}>
          <RouteLine stops={stops} selected={selected} legs={legs} />
          {position && <YouMarker position={point(position)} />}
        </SgMap>
      </div>
      <button type="button" onClick={onOpen} className="absolute inset-0 z-10 flex items-end justify-center pb-7 active:bg-black/5">
        <span className="flex items-center gap-2 rounded-full bg-white px-4 py-2.5 text-sm font-extrabold shadow-float dark:bg-stone-900">
          <Icon name="search" className="h-4 w-4" strokeWidth={2.5} />
          {t('bus.mapOpen')}
        </span>
      </button>
    </div>
  )
}

// Full screen: move, zoom, and tap a stop to choose it.
// `times`: the page's own live times of the selected stop, so they aren't asked for twice.
export function BigRouteMap({ no, to, stops, selected, times, position, onClose, onChoose }) {
  const { t } = useI18n()
  const legs = useBusLines(no)
  const [picked, setPicked] = useState(selected)
  const stop = stops.find((s) => s.code === picked)
  const other = useArrivals(stop && stop.code !== selected ? [stop.code] : [])
  const { byStop, nowMs } = stop?.code === selected ? times : other
  // The same number can pass a stop both ways: the one going where this map goes.
  const services = (byStop[stop?.code]?.services ?? []).filter((s) => s.no === no)
  const service = services.find((s) => s.to === stops[stops.length - 1].code) ?? services[0]
  const next = (service?.buses ?? []).filter((b) => msLeft(b, nowMs) > -30_000)
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose()
    const before = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = before
      window.removeEventListener('keydown', onKey)
    }
  }, [])
  return (
    <div role="dialog" aria-modal="true" aria-label={t('bus.number', { no })} className="fixed inset-0 z-30 bg-stone-100 dark:bg-stone-950">
      <div className="absolute inset-0 isolate">
        <SgMap center={stops[0]} fit={stops} cover={{ top: 56, bottom: 110 }} className="h-full w-full" options={{ zoomSnap: 0.25 }}>
          <RouteLine stops={stops} selected={picked} legs={legs} />
          {position && <YouMarker position={point(position)} />}
          <PickStop stops={stops} onPick={(s) => setPicked(s.code)} />
        </SgMap>
      </div>
      <div className="pointer-events-none absolute inset-x-3 top-[calc(0.75rem+env(safe-area-inset-top))] z-10 flex items-center gap-2">
        <button type="button" autoFocus onClick={onClose} aria-label={t('common.close')} className="btn-round pointer-events-auto h-12 w-12 shrink-0">
          <Icon name="close" className="h-5 w-5" strokeWidth={2.5} />
        </button>
        <p className="flex min-w-0 items-center gap-2 rounded-full bg-white py-1.5 pl-1.5 pr-4 font-extrabold leading-tight shadow-float dark:bg-stone-900">
          <span className="rounded-full bg-go px-3 py-1.5 text-white dark:bg-go-deep dark:text-go-dark">{no}</span>
          <span className="truncate">{t('bus.to', { place: to })}</span>
        </p>
      </div>
      <div className="absolute inset-x-3 bottom-[calc(1.5rem+env(safe-area-inset-bottom))] z-10 mx-auto max-w-lg rounded-3xl bg-white p-3 pl-4 shadow-float dark:bg-stone-900" aria-live="polite">
        {stop ? (
          <div className="flex items-center gap-3">
            <p className="min-w-0 flex-1 leading-snug">
              <span className="block font-extrabold">{stop.name}</span>
              <span className="muted block text-sm font-semibold">
                {stop.road} · {stop.code}
              </span>
              {next.length > 0 && <span className="block font-bold tabular-nums text-go dark:text-go-dark">{t('plan.nextBus', { times: next.map((b) => timeLabel(b, nowMs, t)).join(', ') })}</span>}
            </p>
            {stop.code !== selected && (
              <button type="button" onClick={() => onChoose(stop.code)} className="btn-main shrink-0 px-4 py-3 text-sm">
                {t('bus.seeTimes')}
              </button>
            )}
          </div>
        ) : (
          <p className="font-bold">{t('bus.mapTap')}</p>
        )}
        <p className="muted mt-1 text-xs">{t(lineThrough(stops, legs).straight ? 'bus.mapNote' : 'bus.mapRoads')}</p>
      </div>
    </div>
  )
}
