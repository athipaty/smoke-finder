import { titleCase } from '../format.js'
import { useI18n } from '../i18n/index.jsx'
import Icon from './Icon.jsx'

const STYLE = {
  green: { hero: 'bg-go text-white', dot: 'bg-go dark:bg-go-dark', icon: 'check' },
  amber: { hero: 'bg-[#ffc24a] text-[#3a2500]', dot: 'bg-maybe dark:bg-maybe-dark', icon: 'alert' },
  red: { hero: 'bg-stop text-white', dot: 'bg-stop dark:bg-stop-dark', icon: 'close' },
}

// The server words its answer in English; build it here from the structured
// result instead, so every language gets the full sentence. Mirrors the
// engine's summarise() in src/engine.js.
function summaryText(r, { t, ruleLabel, ruleReason }) {
  if (r.designatedArea) {
    const where = t('summary.dsa', { name: titleCase(r.designatedArea.name) })
    return r.verdict === 'green' ? where : `${where}. ${t('summary.gps', { m: Math.round(r.accuracyM) })}`
  }
  const top = r.reasons[0]
  if (r.verdict === 'green') return t('summary.green')
  if (!top) return t('summary.gps', { m: Math.round(r.accuracyM) })
  if (r.verdict === 'amber' && top.how === 'near') {
    return t('summary.near', { m: Math.round(top.distanceM), place: ruleLabel(top.rule).toLowerCase() })
  }
  return ruleReason(top.rule)
}

// The answer, across the top of the screen in its own colour. An icon says the
// same as the colour (tick, exclamation, cross), for colour-blind users.
export function VerdictHero({ result }) {
  const i18n = useI18n()
  const { t } = i18n
  const style = STYLE[result.verdict]
  return (
    <section aria-live="polite" className={`-mx-4 rounded-b-[2.25rem] px-6 pb-14 pt-[calc(1.75rem+env(safe-area-inset-top))] text-center ${style.hero}`}>
      <span className="mx-auto flex h-20 w-20 items-center short:h-14 short:w-14 justify-center rounded-full bg-white/25 ring-8 ring-white/15 motion-safe:animate-pop">
        <Icon name={style.icon} className="h-11 w-11 short:h-8 short:w-8" strokeWidth={3} />
      </span>
      <h1 className="mt-5 text-balance text-[2rem] short:mt-4 short:text-[1.6rem] font-black leading-tight tracking-tight">{t(`verdict.${result.verdict}`)}</h1>
      <p className="mx-auto mt-2 max-w-sm text-pretty text-base font-semibold leading-snug">{summaryText(result, i18n)}</p>
      {result.verdict !== 'green' && <p className={`mx-auto mt-4 w-fit rounded-full px-4 py-1.5 text-sm font-bold ${result.verdict === 'red' ? 'bg-black/20' : 'bg-black/10'}`}>{t('fine')}</p>}
    </section>
  )
}

// The details behind the answer: folded away, but always there with the source.
export function VerdictDetails({ result, children }) {
  const { t, ruleLabel } = useI18n()
  const reasons = result.reasons.slice(0, 4)
  return (
    <section className="card mt-3 px-5 py-4">
      {reasons.length > 0 && (
        <details className="group">
          <summary className="flex cursor-pointer list-none items-center justify-between py-1 font-bold [&::-webkit-details-marker]:hidden">
            {t('check.why')}
            <Icon name="down" className="h-5 w-5 text-stone-400 transition-transform group-open:rotate-180" />
          </summary>
          <ul className="mb-3 mt-2 space-y-3 text-sm">
            {reasons.map((r) => (
              <li key={r.rule} className="flex items-start gap-3">
                <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${STYLE[r.verdict].dot}`} aria-hidden="true" />
                <span>
                  <span className="block font-bold">{ruleLabel(r.rule)}</span>
                  <span className="muted">
                    {r.name && r.rule !== 'orchard_nsz' && `${r.name} · `}
                    {r.distanceM === 0 ? t('reason.inside') : t('reason.away', { m: Math.round(r.distanceM) })}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}
      <p className="muted mt-1 text-xs leading-relaxed">
        {t('disclaimer')}{' '}
        <a href={result.source} target="_blank" rel="noopener noreferrer" className="underline">
          {t('neaRules')}
        </a>
        {result.accuracyM > 0 && <> · {t('gps', { m: Math.round(result.accuracyM) })}</>}
      </p>
      {children}
    </section>
  )
}
