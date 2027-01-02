import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { searchStops } from '../busLogic.js'
import { loadStops } from '../busStops.js'
import { distanceText, metresBetween } from '../format.js'
import { useI18n } from '../i18n/index.jsx'
import { onlyOnce, samePlace, suggest } from '../planLogic.js'
import { MIN_LETTERS, OWN, ownPlace, shopsAndPlaces, usePlaces, useShops } from '../places.js'
import { POPULAR } from '../popularPlaces.js'
import { searchStations } from '../railLogic.js'
import { loadNetwork } from '../railNetwork.js'
import { stopPlace, useSavedStops } from './busKit.jsx'
import Icon from './Icon.jsx'
import { Access } from './Wheelchair.jsx'
import { YES, accessOf, friendlyExits, friendlyFirst } from '../../../src/access.js'
import { useWheelchair } from '../access.js'
import { StationInput } from './railKit.jsx'

const withIcon = (name) => (p) => ({ ...p, icon: name })
const asStop = (s) => ({ ...stopPlace(s), icon: 'bus' })
export const asStation = (s) => ({ name: s.name, detail: `MRT · ${s.codes.join(' / ')}`, icon: 'train', lat: s.lat, lng: s.lng })

// What is known for wheelchairs about places in a list (`access`: null is not
// known); nothing when the setting is off. A station: by its exits. Not for bus
// stops, and not for home and work.
export function withAccess(list, data, t) {
  if (!data) return list
  return list.map((p) => {
    if (p.label || p.icon === 'bus') return p
    const exits = p.detail?.startsWith('MRT · ') ? friendlyExits(data, p.name) : null
    return exits ? { ...p, access: exits.length ? YES : null, exits: exits.join(', ') } : { ...p, access: accessOf(data, p) }
  })
}

// Before typing: home and work, the last places, saved stops, popular places.
export function firstIdeas(recent, saved, t, own = true) {
  const mine = own ? OWN.map((which) => ({ which, place: ownPlace(which) })).filter((x) => x.place) : []
  return [
    { list: mine.map(({ which, place }) => ({ ...place, icon: which, label: t(`place.${which}`) })) },
    { title: 'plan.recent', list: recent.filter((p) => !mine.some((x) => samePlace(x.place, p))).map(withIcon('clock')) },
    { title: 'bus.saved', list: saved.slice(0, 5).map(asStop) },
    { title: 'plan.popular', list: POPULAR.slice(0, 8).map(withIcon('star')) },
  ].filter((s) => s.list.length)
}

// To the map, where one tap chooses the place to go to.
export function OnMap() {
  const { t } = useI18n()
  return (
    <Link to="/stops" state={{ choose: true }} className="card mt-3 flex items-center gap-3 px-4 py-3.5 font-extrabold active:opacity-70">
      <Icon name="map" className="h-5 w-5 text-go dark:text-go-dark" />
      <span className="min-w-0 flex-1">{t('plan.onMap')}</span>
      <Icon name="next" className="h-5 w-5 text-stone-400" />
    </Link>
  )
}

// Lists of places to choose from, each with its own heading.
export function PlaceSections({ sections, typed, position, onPick }) {
  const { t } = useI18n()
  return sections.map((section, k) => (
    <section key={section.title ?? k}>
      {section.title && <h2 className="section mt-5">{t(section.title)}</h2>}
      <ul className="card mt-3 overflow-hidden">
        {section.list.map((p, i) => (
          <PlaceRow key={`${p.name}/${i}`} icon={p.icon} name={p.label ?? p.name} detail={p.label ? p.name : p.detail} typed={typed} far={position && distanceText(metresBetween(position, p))} access={p.access} accessText={p.exits && t('wheel.exits', { list: p.exits })} onClick={() => onPick({ name: p.name, detail: p.detail, lat: p.lat, lng: p.lng })} />
        ))}
      </ul>
    </section>
  ))
}

// Suggestions before and while typing. A place by name, address or postcode; stations, bus stops and shops are found on the phone.
export default function PlacePicker({ label, position, recent, here, own, onMap, onPick }) {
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
  const wheelchair = useWheelchair()
  const shops = useShops(text, position, wheelchair.data)
  const saved = useSavedStops().items

  const sections = useMemo(() => {
    const { data } = wheelchair
    if (!text) return firstIdeas(recent, saved, t, own).map((s) => ({ ...s, list: withAccess(s.list, data, t) }))
    const list = onlyOnce([
      ...suggest(recent, text, 2).map(withIcon('clock')),
      ...searchStations(lists.stations, text, 2).map(asStation),
      ...suggest(POPULAR, text, 2).map(withIcon('star')),
      ...shopsAndPlaces(shops.list, places.list).map(withIcon('pin')),
      ...searchStops(lists.stops, text, position, 3).map(asStop),
    ])
    return list.length ? [{ list: data ? friendlyFirst(withAccess(list, data, t)) : list }] : []
  }, [text, lists, places.list, shops.list, recent, saved, position, t, own, wheelchair.data])

  return (
    <>
      <StationInput value={query} onChange={setQuery} label={label} autoFocus />
      {here && !text && (
        <ul className="card mt-3 overflow-hidden">
          <PlaceRow icon="locate" name={t('plan.here')} onClick={() => onPick(null)} />
        </ul>
      )}
      {onMap && !text && <OnMap />}
      <PlaceSections sections={sections} typed={text} position={position} onPick={onPick} />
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

export function PlaceRow({ icon, name, detail, far, typed, access, accessText, onClick }) {
  return (
    <li className="border-t border-stone-100 first:border-t-0 dark:border-stone-800">
      <button type="button" onClick={onClick} className="flex w-full items-center gap-3 px-4 py-3 text-left active:opacity-70">
        <Icon name={icon} className="h-5 w-5 text-go dark:text-go-dark" />
        <span className="min-w-0 flex-1">
          <span className="block font-extrabold leading-snug"><Marked name={name} typed={typed} /></span>
          {detail && <span className="muted block truncate text-sm font-semibold leading-snug">{detail}</span>}
          {access !== undefined && <Access value={access} text={accessText || undefined} />}
        </span>
        {far && <span className="muted shrink-0 text-sm font-semibold">{far}</span>}
      </button>
    </li>
  )
}
