import { useCallback, useEffect, useMemo, useState } from 'react'
import { useMap, useMapEvents } from 'react-leaflet'
import { Link, useLocation } from 'react-router-dom'
import { stopsNear } from '../busLogic.js'
import { BusBoard, stopPlace, usePins, useQuickPosition, useSavedStops, useStops } from '../components/busKit.jsx'
import Icon from '../components/Icon.jsx'
import SgMap, { PinMarker, StopMarker, ToiletMarker, YouMarker } from '../components/SgMap.jsx'
import { distanceText, metresBetween } from '../format.js'
import { useGeo } from '../geo.jsx'
import { useI18n } from '../i18n/index.jsx'
import { toiletPlace } from '../toilets.js'
import { useWheelchair } from '../access.js'
import { rememberPlace } from '../places.js'
import { load, save, KEYS } from '../storage.js'

const MIN_ZOOM = 15
const MAX_SHOWN = 120
const ORCHARD = { lat: 1.3039, lng: 103.8318 } // where the map starts without a position
let lastView = null // { lat, lng, zoom }: still there after looking at a bus
let lastPin = null // { lat, lng }: too
let chosenKey = null // the visit that started without the old pin
const NEAR_STOP_M = 500 // a pin is called after a stop this close
const ON_STOP_M = 30 // this close, the stop itself is meant
const PIN_ROOM = { paddingTopLeft: [40, 90], paddingBottomRight: [40, 190] } // keeps it clear of the button and the panel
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
// Holding a finger on the map (or a right click) puts a pin there; with `tap`, so does a tap.
function Hold({ tap, onPin }) {
  const put = ({ latlng }) => {
    // Where the server can plan trips; the map shows a bit of Malaysia too.
    if (latlng.lat <= 1.15 || latlng.lat >= 1.48 || latlng.lng <= 103.59 || latlng.lng >= 104.1) return
    onPin({ lat: latlng.lat, lng: latlng.lng })
    map.panInside(latlng, PIN_ROOM)
  }
  const map = useMapEvents({ contextmenu: put, click: (e) => tap && put(e) })
  return null
}
function GoTo({ point }) {
  const map = useMap()
  useEffect(() => {
    if (point) map.setView([point.lat, point.lng], 17, { animate: false })
  }, [point])
  return null
}

// Every bus stop on the map; tapping one shows its live times. Holding anywhere else: the way there.
// Opened with "Choose on the map", a tap is enough, also on a stop.
export default function StopsMap() {
  const { key, state } = useLocation()
  const choose = Boolean(state?.choose)
  const { geo, locate } = useGeo()
  const { t } = useI18n()
  const position = useQuickPosition(geo.coords)
  const { stops, failed, nameOf } = useStops(geo.at)
  const saved = useSavedStops()
  const pins = usePins()
  const [view, setView] = useState(null)
  const [selected, setSelected] = useState(null)
  const [pin, setPin] = useState(() => {
    if (choose && chosenKey !== key) lastPin = null
    chosenKey = key
    return lastPin
  })
  const [hint, setHint] = useState(() => !load(KEYS.mapPinned))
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

  const putPin = (point) => {
    lastPin = point
    setPin(point)
    if (!point) return
    setSelected(null)
    save(KEYS.mapPinned, '1')
    setHint(false)
  }
  const pinPlace = useMemo(() => {
    if (!pin) return null
    if (pin.toilet) return toiletPlace(pin.toilet, stops, t)
    const [stop] = stops ? stopsNear(stops, pin, NEAR_STOP_M, 1) : []
    if (stop?.distanceM <= ON_STOP_M) return stopPlace(stop)
    return { ...pin, name: stop ? t('plan.nearStop', { place: stop.name }) : t('map.pin'), detail: stop ? t('map.pin') : undefined }
  }, [pin, stops, t])

  const onView = useCallback((v) => setView(v), [])
  const shown = useMemo(() => {
    if (!stops || !view || view.zoom < MIN_ZOOM) return []
    return stops.filter((s) => view.bounds.contains([s.lat, s.lng])).slice(0, MAX_SHOWN)
  }, [stops, view])

  const { data } = useWheelchair()
  const toilets = useMemo(() => (data && view && view.zoom >= MIN_ZOOM ? data.toilets.filter((w) => view.bounds.contains([w.lat, w.lng])) : []), [data, view])

  return (
    <main className="relative h-[calc(100dvh-4rem-env(safe-area-inset-bottom))] overflow-hidden" style={{ '--map-covered': selected ? '45%' : pin ? '9.5rem' : '0px' }}>
      <h1 className="sr-only">{t('tab.map')}</h1>
      <div className="absolute inset-0 isolate">
        <SgMap center={position ?? ORCHARD} className="h-full w-full">
          <Watch onView={onView} />
          <GoTo point={goTo} />
          <Hold tap={choose} onPin={putPin} />
          {pin && <PinMarker position={[pin.lat, pin.lng]} colour="#dc2626" label={t('map.pin')} selected />}
          {position && <YouMarker position={[position.lat, position.lng]} />}
          {toilets.map((w) => (
            <ToiletMarker key={`${w.lat}/${w.lng}/${w.name}`} position={[w.lat, w.lng]} label={toiletPlace(w, null, t).name} onClick={() => putPin({ lat: w.lat, lng: w.lng, toilet: w })} />
          ))}
          {shown.map((s) => (
            <StopMarker key={s.code} position={[s.lat, s.lng]} label={s.name} selected={s.code === selected?.code} onClick={() => (choose ? putPin({ lat: s.lat, lng: s.lng }) : (putPin(null), setSelected(s)))} />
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
      ) : (choose ? !pin : hint && !selected && stops) ? (
        <p className="absolute left-3 right-20 top-[calc(0.75rem+env(safe-area-inset-top))] z-10 w-fit rounded-3xl bg-white px-4 py-3 text-sm font-bold shadow-float dark:bg-stone-900">{t(choose ? 'map.tap' : 'map.hold')}</p>
      ) : null}
      {pinPlace && (
        <section className="absolute inset-x-0 bottom-0 z-10 rounded-t-[1.75rem] bg-white px-4 pb-4 pt-4 shadow-[0_-8px_30px_-10px_rgb(20_58_41/0.35)] motion-safe:animate-rise dark:bg-stone-900">
          <button type="button" onClick={() => putPin(null)} aria-label={t('common.close')} className="btn-round absolute right-3 top-3 shadow-card dark:bg-stone-800">
            <Icon name="close" className="h-4 w-4" strokeWidth={2.5} />
          </button>
          <p className="truncate pr-14 font-extrabold leading-snug" role="status">{pinPlace.name}</p>
          <p className="muted truncate pr-14 text-sm font-semibold leading-snug">{[pinPlace.detail, position && distanceText(metresBetween(position, pin))].filter(Boolean).join(' · ')}</p>
          <Link to="/plan" state={{ to: pinPlace }} onClick={() => rememberPlace(pinPlace)} className="btn-main mt-3 w-full">
            <Icon name="directions" />
            {t('go.fastest')}
          </Link>
        </section>
      )}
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
