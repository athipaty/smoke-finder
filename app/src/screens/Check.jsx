import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useGeo } from '../geo.jsx'
import { checkSpot } from '../api.js'
import { keepAreaAround, offlineCheck } from '../offline.js'
import { load, KEYS } from '../storage.js'
import { useI18n } from '../i18n/index.jsx'
import { sinceText } from '../format.js'
import { VerdictDetails, VerdictHero } from '../components/VerdictCard.jsx'
import Icon from '../components/Icon.jsx'
import ChangiCard from '../components/ChangiCard.jsx'
import NearestSpot from '../components/NearestSpot.jsx'
import InstallCard from '../components/InstallCard.jsx'
import { terminalFor } from '../../../src/changi.js'
import { parkWithDsas } from '../../../src/rules.js'

const SLOW_MS = 3000 // the backend can take a while to wake up

export default function Check() {
  const { geo, locate } = useGeo()
  const { t } = useI18n()
  const [state, setState] = useState({ status: 'idle', result: null, error: null })
  const [slow, setSlow] = useState(false)

  // Check straight away on open if the user has allowed location before.
  useEffect(() => {
    if (geo.status === 'idle' && load(KEYS.locationAllowed) === '1') locate()
  }, [geo.status, locate])

  useEffect(() => {
    if (geo.status !== 'ready') return
    let cancelled = false
    setState((s) => ({ ...s, status: 'loading', error: null }))
    setSlow(false)
    const timer = setTimeout(() => setSlow(true), SLOW_MS)
    checkSpot(geo.coords)
      .then((result) => {
        if (cancelled) return
        setState({ status: 'done', result, error: null })
        // Keep the map data around here for checks without signal (in the background).
        const idle = window.requestIdleCallback ?? ((fn) => setTimeout(fn, 1500))
        idle(() => keepAreaAround(geo.coords))
      })
      .catch(async (err) => {
        // No signal: answer from map data saved on an earlier check nearby, if any.
        const offline = err.offline ? await offlineCheck(geo.coords).catch(() => null) : null
        if (cancelled) return
        if (offline) setState({ status: 'done', result: offline, error: null })
        else setState({ status: 'error', result: null, error: err.message })
      })
      .finally(() => clearTimeout(timer))
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [geo.status, geo.at, geo.coords])

  const busy = geo.status === 'locating' || state.status === 'loading'
  const result = state.status === 'done' ? state.result : null
  const error = geo.error ? t(`geo.${geo.error}`) : state.error
  const terminal = result && geo.coords ? terminalFor({ ...geo.coords, reasons: result.reasons }) : null

  if (!result) {
    return (
      <main className="screen">
        <h1 className="title mt-2 text-center">{t('check.title')}</h1>
        <p className="muted mt-1 text-center font-semibold">{t('check.subtitle')}</p>

        {/* Before the first answer: one big button in the middle of the screen. */}
        <div className="flex flex-1 flex-col items-center justify-center py-8 text-center short:py-6">
          <div className="relative">
            {/* Soft rings; still when the phone asks for less motion. */}
            <span className="absolute -inset-4 rounded-full bg-go/10 dark:bg-go-dark/10" aria-hidden="true" />
            <span className="absolute inset-0 rounded-full bg-go/30 motion-safe:animate-ripple dark:bg-go-dark/30" aria-hidden="true" />
          <button
            type="button"
            onClick={locate}
            disabled={busy}
            className="relative flex h-56 w-56 flex-col items-center justify-center rounded-full bg-go px-8 short:h-44 short:w-44 short:px-5 text-white shadow-float transition active:scale-95 dark:bg-go-dark dark:text-stone-950"
          >
            {busy ? (
              <span className="h-14 w-14 animate-spin rounded-full border-[5px] border-white/30 border-t-white dark:border-stone-950/20 dark:border-t-stone-950" aria-hidden="true" />
            ) : (
              <Icon name="pinCheck" className="h-16 w-16 short:h-11 short:w-11" />
            )}
            <span className="mt-3 text-xl font-extrabold leading-tight short:mt-2 short:text-lg">
              {busy ? (geo.status === 'locating' ? t('common.locating') : t('check.checking')) : t('check.mine')}
            </span>
          </button>
          </div>
          <div className="mt-10 max-w-xs short:mt-7" role={busy ? 'status' : undefined}>
            {busy && slow ? (
              <p className="muted font-semibold">{t('check.slow')}</p>
            ) : error && !busy ? (
              <p className="rounded-2xl bg-stop-tint px-4 py-3 text-sm font-semibold text-stop dark:bg-stop-deep dark:text-stop-dark" role="alert">
                {error}
              </p>
            ) : (
              <p className="muted font-semibold">{t('check.tap')}</p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          {[
            { to: '/map', icon: 'map', label: 'near.title', tint: 'bg-go-tint text-go dark:bg-go-deep dark:text-go-dark' },
            { to: '/buses', icon: 'bus', label: 'bus.title', tint: 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300' },
          ].map((tile) => (
            <Link key={tile.to} to={tile.to} className="card flex flex-col gap-3 p-4 font-bold leading-tight short:flex-row short:items-center short:p-3 short:text-sm transition active:scale-[.98]">
              <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${tile.tint}`}>
                <Icon name={tile.icon} className="h-6 w-6" />
              </span>
              {t(tile.label)}
            </Link>
          ))}
        </div>
      </main>
    )
  }

  const green = result.verdict === 'green'
  return (
    <main className="flex flex-1 flex-col px-4 pb-6">
      <VerdictHero result={result} />

      {!green && (
        <NearestSpot key={geo.at} from={geo.coords} inOrchardZone={result.reasons.some((r) => r.rule === 'orchard_nsz' && r.distanceM === 0)} />
      )}
      {green && !result.designatedArea && (
        <Link to="/add" className="card relative -mt-8 flex items-center gap-3 p-4 font-bold active:opacity-80">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300">
            <Icon name="plus" className="h-6 w-6" />
          </span>
          <span className="flex-1">{t('check.addHere')}</span>
          <Icon name="next" className="h-5 w-5 text-stone-400" />
        </Link>
      )}

      {result.offline && (
        <p className="mt-3 rounded-2xl bg-maybe-tint px-4 py-3 text-sm font-semibold text-maybe dark:bg-maybe-deep dark:text-maybe-dark" role="status">
          {t('check.offlineAnswer', { when: sinceText(result.offline.savedAt, t) })}
        </p>
      )}
      {error && !busy && (
        <p className="mt-3 rounded-2xl bg-stop-tint px-4 py-3 text-sm font-semibold text-stop dark:bg-stop-deep dark:text-stop-dark" role="alert">
          {error}
        </p>
      )}
      {terminal && <ChangiCard key={terminal} terminal={terminal} />}
      {parkWithDsas(result) && (
        <p className="mt-3 flex gap-3 rounded-2xl bg-go-tint px-4 py-3 text-sm font-semibold text-go dark:bg-go-deep dark:text-go-dark">
          <span aria-hidden="true">🌳</span>
          {t('park.hasDsas', { park: parkWithDsas(result) })}
        </p>
      )}

      <VerdictDetails result={result}>
        <Link
          to="/report"
          state={{ kind: 'wrong_answer', result, coords: geo.coords }}
          className="muted mt-3 flex items-center gap-2 border-t border-stone-100 pt-3 text-sm font-bold dark:border-stone-800"
        >
          <Icon name="flag" className="h-4 w-4" />
          {t('check.wrongAnswer')}
        </Link>
      </VerdictDetails>

      <button type="button" onClick={locate} disabled={busy} className={`mt-3 w-full ${green ? 'btn-main' : 'btn-soft'}`}>
        <Icon name="refresh" className={`h-5 w-5 ${busy ? 'animate-spin' : ''}`} />
        {busy ? t('common.locating') : t('check.again')}
      </button>

      {/* Offered once the app has been useful, below the main buttons. */}
      <InstallCard />
    </main>
  )
}
