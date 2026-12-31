import { useEffect, useMemo, useState } from 'react'
import { searchStops } from '../busLogic.js'
import { loadStops } from '../busStops.js'
import { distanceText, metresBetween } from '../format.js'
import { useI18n } from '../i18n/index.jsx'
import { onlyOnce, suggest } from '../planLogic.js'
import { MIN_LETTERS, shopsAndPlaces, usePlaces, useShops } from '../places.js'
import { POPULAR } from '../popularPlaces.js'
import { searchStations } from '../railLogic.js'
import { loadNetwork } from '../railNetwork.js'
import { useSavedStops } from './busKit.jsx'
import Icon from './Icon.jsx'
import { StationInput } from './railKit.jsx'

// Suggestions before and while typing. A place by name, address or postcode; stations, bus stops and shops are found on the phone.
export default function PlacePicker({ label, position, recent, here, onPick }) {
  const { t } = useI18n()
  const [query, setQuery] = useState('')
  const [lists, setLists] = useState({ stations: [], stops: [] })
  useEffect(() => {
    let cancelled = false
    loadNetwork().then((net) => !cancelled && setLists((l) => ({ ...l, stations: net.stations })), () => {})
    loadStops().then((stops) => !cancelled && setLists((l) => ({ ...l, stops })), () => {})
    return () => {
      cancelled = true
    }
  }, [])
  const text = query.trim()
  const places = usePlaces(text)
  const shops = useShops(text, position)
  const saved = useSavedStops().items

  const sections = useMemo(() => {
    const asStop = (s) => ({ name: s.name, detail: `${s.road} · ${s.code}`, icon: 'bus', lat: s.lat, lng: s.lng })
    const icon = (name) => (p) => ({ ...p, icon: name })
    if (!text)
      return [
        { title: 'plan.recent', list: recent.map(icon('clock')) },
        { title: 'bus.saved', list: saved.slice(0, 5).map(asStop) },
        { title: 'plan.popular', list: POPULAR.slice(0, 8).map(icon('star')) },
      ].filter((s) => s.list.length)
    const list = onlyOnce([
      ...suggest(recent, text, 2).map(icon('clock')),
      ...searchStations(lists.stations, text, 2).map((s) => ({ name: s.name, detail: `MRT · ${s.codes.join(' / ')}`, icon: 'train', lat: s.lat, lng: s.lng })),
      ...suggest(POPULAR, text, 2).map(icon('star')),
      ...shopsAndPlaces(shops.list, places.list).map(icon('pin')),
      ...searchStops(lists.stops, text, position, 3).map(asStop),
    ])
    return list.length ? [{ list }] : []
  }, [text, lists, places.list, shops.list, recent, saved, position])

  return (
    <>
      <StationInput value={query} onChange={setQuery} label={label} autoFocus />
      {here && !text && (
        <ul className="card mt-3 overflow-hidden">
          <PlaceRow icon="locate" name={t('plan.here')} onClick={() => onPick(null)} />
        </ul>
      )}
      {sections.map((section, k) => (
        <section key={section.title ?? k}>
          {section.title && <h2 className="section mt-5">{t(section.title)}</h2>}
          <ul className="card mt-3 overflow-hidden">
            {section.list.map((p, i) => (
              <PlaceRow key={`${p.name}/${i}`} icon={p.icon} name={p.name} detail={p.detail} typed={text} far={position && distanceText(metresBetween(position, p))} onClick={() => onPick({ name: p.name, detail: p.detail, lat: p.lat, lng: p.lng })} />
            ))}
          </ul>
        </section>
      ))}
      {!sections.length && (places.waiting || shops.waiting || text.length < MIN_LETTERS) && (
        <p className="muted mt-4 font-semibold" role="status">
          {t('near.loading')}
        </p>
      )}
      {!sections.length && !places.waiting && !shops.waiting && text.length >= MIN_LETTERS && (
        <p className="muted mt-4 font-semibold" role="status">
          {t(places.failed ? 'plan.searchFailed' : 'plan.noPlace')}
        </p>
      )}
    </>
  )
}

// The typed letters stand out, so the right one is quickly found.
function Marked({ name, typed }) {
  const at = typed ? name.toLowerCase().indexOf(typed.toLowerCase()) : -1
  if (at < 0) return name
  return (
    <>
      {name.slice(0, at)}
      <span className="text-go dark:text-go-dark">{name.slice(at, at + typed.length)}</span>
      {name.slice(at + typed.length)}
    </>
  )
}

export function PlaceRow({ icon, name, detail, far, typed, onClick }) {
  return (
    <li className="border-t border-stone-100 first:border-t-0 dark:border-stone-800">
      <button type="button" onClick={onClick} className="flex w-full items-center gap-3 px-4 py-3 text-left active:opacity-70">
        <Icon name={icon} className="h-5 w-5 text-go dark:text-go-dark" />
        <span className="min-w-0 flex-1">
          <span className="block font-extrabold leading-snug"><Marked name={name} typed={typed} /></span>
          {detail && <span className="muted block truncate text-sm font-semibold leading-snug">{detail}</span>}
        </span>
        {far && <span className="muted shrink-0 text-sm font-semibold">{far}</span>}
      </button>
    </li>
  )
}
