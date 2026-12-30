import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Screen, useQuickPosition } from '../components/busKit.jsx'
import { Badge, NextTrains, RailWait, StationInput, StationNow, StationRow, TrainStatus, stationUrl, tripUrl, useRail, useRailStatus } from '../components/railKit.jsx'
import Icon from '../components/Icon.jsx'
import { useGeo } from '../geo.jsx'
import { useI18n } from '../i18n/index.jsx'
import { LINES, disrupted, lineOf, searchStations, stationsNear } from '../railLogic.js'

let lastLine = null // still open after looking at a station

// MRT and LRT: where you can go, the stations near you, and every line.
export default function Mrt() {
  const { geo, locate } = useGeo()
  const { t } = useI18n()
  const position = useQuickPosition(geo.coords)
  const rail = useRail()
  const status = useRailStatus()
  const [query, setQuery] = useState('')
  const [line, setLine] = useState(lastLine)
  const { net } = rail
  const near = useMemo(() => (net && position ? stationsNear(net.stations, position) : []), [net, position])
  const found = net && query.trim() ? searchStations(net.stations, query) : null
  const lines = useMemo(() => net && Object.keys(LINES).filter((l) => net.stations.some((s) => s.codes.some((c) => lineOf(c) === l))), [net])
  const onLine = useMemo(() => {
    if (!net || !line) return []
    const own = (s) => s.codes.find((c) => lineOf(c) === line)
    return net.stations.filter(own).sort((a, b) => own(a).localeCompare(own(b), 'en', { numeric: true }))
  }, [net, line])

  return (
    <Screen title={t('tab.mrt')}>
      <TrainStatus status={status} />
      <StationInput value={query} onChange={setQuery} label={t('rail.where')} />
      {!net && <RailWait rail={rail} />}
      {found &&
        (found.length ? (
          <ul className="card mt-3 overflow-hidden">
            {found.map((s) => (
              <StationRow key={s.i} station={s} to={tripUrl(s)} status={status} />
            ))}
          </ul>
        ) : (
          <p className="muted mt-5 font-semibold">{t('rail.unknown')}</p>
        ))}
      {net && !found && (
        <>
          <h2 className="section mt-5">{t('rail.near')}</h2>
          {near.length > 0 ? (
            <ul className="mt-2 space-y-3">
              {near.map((s, i) => (
                <li key={s.i} className="card overflow-hidden">
                  <Link to={stationUrl(s)} className="flex items-center gap-3 px-4 py-3 active:opacity-70">
                    <span className="min-w-0 flex-1">
                      <span className="block font-extrabold leading-snug">{s.name}</span>
                      <StationNow station={s} status={status} distance={s.distanceM} />
                    </span>
                    <Icon name="next" className="h-5 w-5 text-stone-400" />
                  </Link>
                  {i === 0 && <NextTrains rail={rail} station={s} />}
                </li>
              ))}
            </ul>
          ) : position ? (
            <p className="muted mt-2 font-semibold">{t('rail.none')}</p>
          ) : (
            <button type="button" onClick={locate} className="btn-soft mt-2 w-full">
              <Icon name="locate" />
              {t('rail.needsPosition')}
            </button>
          )}
          <h2 className="section mt-6">{t('rail.lines')}</h2>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {lines.map((l) => (
              <button
                key={l}
                type="button"
                aria-expanded={line === l}
                onClick={() => setLine((lastLine = line === l ? null : l))}
                className={`card flex min-h-[3.25rem] items-center gap-2 px-3 py-2 text-left text-sm font-bold leading-tight active:opacity-70 ${line === l ? 'ring-2 ring-go dark:ring-go-dark' : ''}`}
              >
                <Badge line={l} />
                <span className="min-w-0 flex-1" lang="en">
                  {LINES[l].name}
                  {disrupted(l, status?.trains) && ' ⚠️'}
                </span>
              </button>
            ))}
          </div>
          {onLine.length > 0 && (
            <ul className="card mt-3 overflow-hidden" key={line}>
              {onLine.map((s) => (
                <StationRow key={s.i} station={s} to={stationUrl(s)} status={status} />
              ))}
            </ul>
          )}
          <p className="muted mt-5 text-sm">{t('rail.note')}</p>
        </>
      )}
    </Screen>
  )
}
