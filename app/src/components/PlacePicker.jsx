import { useEffect, useMemo, useState } from 'react'
import { searchPlaces } from '../api.js'
import { searchStops } from '../busLogic.js'
import { loadStops } from '../busStops.js'
import { distanceText, metresBetween } from '../format.js'
import { useI18n } from '../i18n/index.jsx'
import { searchStations } from '../railLogic.js'
import { loadNetwork } from '../railNetwork.js'
import Icon from './Icon.jsx'
import { StationInput } from './railKit.jsx'

const WAIT_MS = 350 // after the last letter, before the server is asked
const MIN_LETTERS = 3

// A place by name, address or postcode; stations and bus stops are found on the phone.
export default function PlacePicker({ label, position, recent, here, onPick }) {
  const { t } = useI18n()
  const [query, setQuery] = useState('')
  const [lists, setLists] = useState({ stations: [], stops: [] })
  const [places, setPlaces] = useState({ q: '', list: [], failed: false })
  useEffect(() => {
    let cancelled = false
    loadNetwork().then((net) => !cancelled && setLists((l) => ({ ...l, stations: net.stations })), () => {})
    loadStops().then((stops) => !cancelled && setLists((l) => ({ ...l, stops })), () => {})
    return () => {
      cancelled = true
    }
  }, [])
  const text = query.trim()
  useEffect(() => {
    if (text.length < MIN_LETTERS) return
    let cancelled = false
    const timer = setTimeout(
      () =>
        searchPlaces(text).then(
          (r) => !cancelled && setPlaces({ q: text, list: r.results, failed: false }),
          () => !cancelled && setPlaces({ q: text, list: [], failed: true }),
        ),
      WAIT_MS,
    )
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [text])

  const found = useMemo(() => {
    if (!text) return recent.map((p) => ({ ...p, icon: 'clock' }))
    return [
      ...searchStations(lists.stations, text, 2).map((s) => ({ name: s.name, detail: `MRT · ${s.codes.join(' / ')}`, icon: 'train', lat: s.lat, lng: s.lng })),
      ...(text.length >= MIN_LETTERS ? places.list : []).map((p) => ({ name: p.name, detail: p.address, icon: 'pin', lat: p.lat, lng: p.lng })),
      ...searchStops(lists.stops, text, position, 3).map((s) => ({ name: s.name, detail: `${s.road} · ${s.code}`, icon: 'bus', lat: s.lat, lng: s.lng })),
    ]
  }, [text, lists, places, recent, position])
  const waiting = text.length >= MIN_LETTERS && places.q !== text

  return (
    <>
      <StationInput value={query} onChange={setQuery} label={label} autoFocus />
      <ul className="card mt-3 overflow-hidden empty:hidden">
        {here && !text && (
          <Row icon="locate" name={t('plan.here')} onClick={() => onPick(null)} />
        )}
        {found.map((p, i) => (
          <Row key={`${p.name}/${i}`} icon={p.icon} name={p.name} detail={p.detail} far={position && distanceText(metresBetween(position, p))} onClick={() => onPick({ name: p.name, detail: p.detail, lat: p.lat, lng: p.lng })} />
        ))}
      </ul>
      {waiting && !found.length && (
        <p className="muted mt-4 font-semibold" role="status">
          {t('near.loading')}
        </p>
      )}
      {!waiting && text.length >= MIN_LETTERS && !found.length && (
        <p className="muted mt-4 font-semibold" role="status">
          {t(places.failed ? 'plan.searchFailed' : 'plan.noPlace')}
        </p>
      )}
    </>
  )
}

function Row({ icon, name, detail, far, onClick }) {
  return (
    <li className="border-t border-stone-100 first:border-t-0 dark:border-stone-800">
      <button type="button" onClick={onClick} className="flex w-full items-center gap-3 px-4 py-3 text-left active:opacity-70">
        <Icon name={icon} className="h-5 w-5 text-go dark:text-go-dark" />
        <span className="min-w-0 flex-1">
          <span className="block font-extrabold leading-snug">{name}</span>
          {detail && <span className="muted block truncate text-sm font-semibold leading-snug">{detail}</span>}
        </span>
        {far && <span className="muted shrink-0 text-sm font-semibold">{far}</span>}
      </button>
    </li>
  )
}
