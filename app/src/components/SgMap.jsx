import { useEffect, useMemo, useRef, useState } from 'react'
import L from 'leaflet'
import { MapContainer, Marker, TileLayer, useMap } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'

// OneMap (Singapore Land Authority) base tiles; Night style in dark mode.
const TILES = (style) => `https://www.onemap.gov.sg/maps/tiles/${style}/{z}/{x}/{y}.png`
const ATTRIBUTION =
  '© <a href="https://www.onemap.gov.sg/" target="_blank" rel="noopener noreferrer">OneMap</a> SLA · data © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OSM</a>'
const SG_BOUNDS = [
  [1.144, 103.535],
  [1.494, 104.502],
]
const NO_COVER = { top: 0, bottom: 0 }

function usePrefersDark() {
  const query = '(prefers-color-scheme: dark)'
  const [dark, setDark] = useState(() => window.matchMedia?.(query).matches ?? false)
  useEffect(() => {
    const mq = window.matchMedia?.(query)
    if (!mq) return
    const onChange = (e) => setDark(e.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])
  return dark
}

// Keeps every given point in view whenever the list of points changes, inside
// the part of the map that isn't covered by a search box or panel.
function FitPoints({ points, cover }) {
  const map = useMap()
  const covered = useRef(cover)
  covered.current = cover
  const key = points.map((p) => `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`).join('|')
  useEffect(() => {
    if (!points.length) return
    const { top, bottom } = covered.current
    // No animation: a fit that arrives while the previous one is still animating gets dropped.
    // Padding allows for marker size; extra at the bottom keeps markers clear of the attribution line.
    if (points.length === 1) {
      map.setView([points[0].lat, points[0].lng], 18, { animate: false })
      if (top || bottom) map.panBy([0, (bottom - top) / 2], { animate: false })
    } else {
      map.fitBounds(points.map((p) => [p.lat, p.lng]), {
        paddingTopLeft: [28, 44 + top],
        paddingBottomRight: [28, 16 + bottom],
        maxZoom: 18,
        animate: false,
      })
    }
  }, [key, map]) // `key` stands in for `points`, which is a new array every render
  return null
}

// The map can be created before its box has its final size, or the box can change.
function KeepSize() {
  const map = useMap()
  useEffect(() => {
    map.attributionControl?.setPrefix(false)
    const watch = new ResizeObserver(() => map.invalidateSize({ pan: false }))
    watch.observe(map.getContainer())
    return () => watch.disconnect()
  }, [map])
  return null
}

// A drop-shaped pin with a number or a dot. `label` is read by screen readers.
export function PinMarker({ position, colour, n, label, selected = false, onClick }) {
  const icon = useMemo(() => {
    const w = selected ? 44 : 32
    const h = w * 1.25
    const inner = n != null ? `<text x="16" y="21" text-anchor="middle" font-size="14" font-weight="800" fill="#fff">${Number(n)}</text>` : '<circle cx="16" cy="16" r="5" fill="#fff"/>'
    return L.divIcon({
      className: '',
      iconSize: [w, h],
      iconAnchor: [w / 2, h],
      html: `<svg viewBox="0 0 32 40" width="${w}" height="${h}" style="display:block;filter:drop-shadow(0 2px 3px rgb(0 0 0/.3))"><path d="M16 39S30 26.500 30 16A14 14 0 1 0 2 16c0 10.500 14 23 14 23z" fill="${colour}" stroke="#fff" stroke-width="2.500"/>${inner}</svg>`,
    })
  }, [colour, n, selected])
  return (
    <Marker
      position={position}
      icon={icon}
      title={label}
      alt={label}
      interactive={Boolean(onClick)}
      keyboard={Boolean(onClick)}
      zIndexOffset={selected ? 1000 : n != null ? -n : 0}
      // Leaflet lets a marker take the keyboard focus but doesn't click it on Enter.
      eventHandlers={onClick ? { click: onClick, keypress: (e) => e.originalEvent.key === 'Enter' && onClick() } : undefined}
    />
  )
}

// Where the user is, above every pin. `place`: a searched place instead, as a
// hollow ring so it doesn't look like "you are here".
const YOU = ['border-[3px] border-white bg-blue-600', 'border-4 border-blue-600 bg-white'].map((look) =>
  L.divIcon({ className: '', iconSize: [22, 22], html: `<span class="block h-[22px] w-[22px] rounded-full shadow-float ${look}"></span>` }),
)
export const YouMarker = ({ position, place = false }) => <Marker position={position} icon={YOU[place ? 1 : 0]} interactive={false} keyboard={false} zIndexOffset={2000} />

// A bus stop: a round bus sign, big enough to tap.
const STOP_ICONS = [30, 42].map((size) =>
  L.divIcon({
    className: '',
    iconSize: [size, size],
    html: `<span class="flex h-full w-full items-center justify-center rounded-xl border-2 border-white shadow-float ${size > 30 ? 'bg-go' : 'bg-sky-700'} text-white"><svg viewBox="0 0 24 24" width="62%" height="62%" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 17V6.5A2.5 2.5 0 0 1 7.5 4h9A2.500 2.500 0 0 1 19 6.500V17zM5 11.500h14M7.500 17v2.500m9-2.500v2.500"/></svg></span>`,
  }),
)
export const StopMarker = ({ position, label, selected = false, onClick }) => (
  <Marker
    position={position}
    icon={STOP_ICONS[selected ? 1 : 0]}
    title={label}
    alt={label}
    zIndexOffset={selected ? 1000 : 0}
    eventHandlers={{ click: onClick, keypress: (e) => e.originalEvent.key === 'Enter' && onClick() }}
  />
)

// A toilet for wheelchairs.
const TOILET = L.divIcon({ className: '', iconSize: [30, 30], html: '<span class="flex h-full w-full items-center justify-center rounded-full border-2 border-white bg-violet-700 text-xs font-black text-white shadow-float">WC</span>' })
export const ToiletMarker = ({ position, label, onClick }) => <Marker position={position} icon={TOILET} title={label} alt={label} eventHandlers={{ click: onClick, keypress: (e) => e.originalEvent.key === 'Enter' && onClick() }} />

// `options`: Leaflet's own. `cover`: pixels at the top and bottom of the map hidden under other things.
export default function SgMap({ center, fit = [], cover = NO_COVER, className = '', options, children }) {
  const dark = usePrefersDark()
  return (
    // Pinch or double-tap to zoom, and + / - on a keyboard: no buttons needed.
    <MapContainer center={[center.lat, center.lng]} zoom={17} minZoom={11} maxZoom={19} maxBounds={SG_BOUNDS} zoomControl={false} className={className} attributionControl {...options}>
      {/* No detectRetina: it lowers the layer's maxZoom by one, which left close-up maps blank. */}
      <TileLayer key={dark ? 'night' : 'day'} url={TILES(dark ? 'Night' : 'Default')} attribution={ATTRIBUTION} minZoom={11} maxZoom={19} maxNativeZoom={19} />
      <KeepSize />
      <FitPoints points={fit} cover={cover} />
      {children}
    </MapContainer>
  )
}

// A station exit, like the yellow sign above it.
export function ExitMarker({ position, code }) {
  const icon = useMemo(
    () => L.divIcon({ className: '', iconSize: [26, 26], iconAnchor: [13, 13], html: `<span style="display:grid;place-items:center;height:26px;border-radius:7px;background:#ffd23f;color:#19231e;border:2px solid #19231e;font:800 13px/1 Nunito,sans-serif">${String(code).replace(/[^A-Z0-9]/g, '')}</span>` }),
    [code],
  )
  return <Marker position={position} icon={icon} title={`Exit ${code}`} alt={`Exit ${code}`} interactive={false} keyboard={false} zIndexOffset={500} />
}
