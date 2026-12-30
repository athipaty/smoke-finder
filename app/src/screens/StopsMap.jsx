import { useCallback, useEffect, useMemo, useState } from 'react'
import { useMap, useMapEvents } from 'react-leaflet'
import { BusBoard, usePins, useQuickPosition, useSavedStops, useStops } from '../components/busKit.jsx'
import Icon from '../components/Icon.jsx'
import SgMap, { StopMarker, YouMarker } from '../components/SgMap.jsx'
import { useGeo } from '../geo.jsx'
import { useI18n } from '../i18n/index.jsx'
import { load, KEYS } from '../storage.js'

const MIN_ZOOM = 15
const MAX_SHOWN = 120
const ORCHARD = { lat: 1.3039, lng: 103.8318 } // where the map starts without a position
let lastView = null // { lat, lng, zoom }: still there after looking at a bus
let centred = false // moved to the user's position once

function Watch({ onView }) {
  const report = (map) => {
    const c = map.getCenter()
    lastView = { lat: c.lat, lng: c.lng, zoom: map.getZoom() }
    onView({ bounds: map.getBounds().pad(0.1), zoom: map.getZoom() })
  }
  const map = useMapEvents({ moveend: () => report(map), resize: () => report(map) })
  useEffect(() => {
    if (lastView) map.setView([lastView.lat, lastView.lng], lastView.zoom, { animate: false })
    report(map)
  }, [])
  return null
}
function GoTo({ point }) {
  const map = useMap()
  useEffect(() => {
    if (point) map.setView([point.lat, point.lng], 17, { animate: false })
  }, [point])
  return null
}

// Every bus stop on the map; tapping one shows its live times.
export default function StopsMap() {
  const { geo, locate } = useGeo()
  const { t } = useI18n()
  const position = useQuickPosition(geo.coords)
  const { stops, failed, nameOf } = useStops(geo.at)
  const saved = useSavedStops()
  const pins = usePins()
  const [view, setView] = useState(null)
  const [selected, setSelected] = useState(null)
  const [goTo, setGoTo] = useState(null)
  const [asked, setAsked] = useState(false)

  useEffect(() => {
    if (geo.status === 'idle' && load(KEYS.locationAllowed)) locate()
  }, [geo.status, locate])
  // To the user's position: when first known, and after the button.
  useEffect(() => {
    if (position && (!centred || asked)) {
      setGoTo({ ...position })
      setAsked(false)
      centred = true
    }
  }, [position])

  const onView = useCallback((v) => setView(v), [])
  const shown = useMemo(() => {
    if (!stops || !view || view.zoom < MIN_ZOOM) return []
    return stops.filter((s) => view.bounds.contains([s.lat, s.lng])).slice(0, MAX_SHOWN)
  }, [stops, view])

  return (
    <main className="relative h-[calc(100dvh-4rem-env(safe-area-inset-bottom))] overflow-hidden" style={{ '--map-covered': selected ? '45%' : '0px' }}>
      <h1 className="sr-only">{t('tab.map')}</h1>
      <div className="absolute inset-0 isolate">
        <SgMap center={position ?? ORCHARD} className="h-full w-full">
          <Watch onView={onView} />
          <GoTo point={goTo} />
          {position && <YouMarker position={[position.lat, position.lng]} />}
          {shown.map((s) => (
            <StopMarker key={s.code} position={[s.lat, s.lng]} label={s.name} selected={s.code === selected?.code} onClick={() => setSelected(s)} />
          ))}
        </SgMap>
      </div>
      <button
        type="button"
        onClick={() => {
          setAsked(true)
          if (position) setGoTo({ ...position })
          locate()
        }}
        aria-label={t('common.useLocation')}
        className="btn-round absolute right-3 top-[calc(0.75rem+env(safe-area-inset-top))] z-10 h-12 w-12"
      >
        <Icon name="locate" className={`h-6 w-6 text-blue-600 dark:text-blue-400 ${geo.status === 'locating' ? 'animate-pulse' : ''}`} />
      </button>
      {(failed && !stops) || geo.error || (view && view.zoom < MIN_ZOOM) ? (
        <p className="absolute left-3 right-20 top-[calc(0.75rem+env(safe-area-inset-top))] z-10 w-fit rounded-3xl bg-white px-4 py-3 text-sm font-bold shadow-float dark:bg-stone-900" role="status">
          {failed && !stops ? t('bus.stopsFailed') : view?.zoom < MIN_ZOOM ? t('bus.zoomIn') : t(`geo.${geo.error}`)}
        </p>
      ) : null}
      {selected && (
        <section className="absolute inset-x-0 bottom-0 z-10 max-h-[55%] overflow-y-auto overscroll-contain rounded-t-[1.75rem] bg-stone-100 px-3 pb-3 shadow-[0_-8px_30px_-10px_rgb(20_58_41/0.35)] motion-safe:animate-rise dark:bg-stone-950">
          <button type="button" onClick={() => setSelected(null)} aria-label={t('common.close')} className="btn-round absolute right-3 top-1.5 h-9 w-9 shadow-card">
            <Icon name="close" className="h-4 w-4" strokeWidth={2.5} />
          </button>
          <BusBoard key={selected.code} id={`map/${selected.code}`} sections={[{ stops: [selected] }]} position={position} nameOf={nameOf} saved={saved} pins={pins} />
        </section>
      )}
    </main>
  )
}
