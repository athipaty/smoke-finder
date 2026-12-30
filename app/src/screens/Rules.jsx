import { RULES, NEA_SOURCE, RULES_CHECKED, PARKS_WITH_DSAS } from '../../../src/rules.js'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { fetchMeta } from '../api.js'
import Icon from '../components/Icon.jsx'
import { LanguagePicker, useI18n } from '../i18n/index.jsx'

// Same rules the checker uses, so the guide and the answers never disagree.
const BANNED = RULES.filter((r) => r.inside === 'red' && r.id !== 'orchard_nsz')
const CHECK_SIGNS = RULES.filter((r) => r.inside === 'amber')
// From NEA's "List of Areas where Smoking is Allowed".
const ALLOWED = [1, 2, 3, 4, 5, 6, 7].map((n) => `rules.allowed.${n}`)

// One picture per kind of place, so the list can be scanned at a glance.
const ICONS = {
  bus_stop: '🚏',
  bus_interchange: '🚌',
  taxi_stand: '🚕',
  education: '🏫',
  hospital: '🏥',
  community_club: '🏘️',
  stadium: '🏟️',
  park: '🌳',
  playground_exercise: '🛝',
  swimming_pool: '🏊',
  reservoir: '💧',
  beach: '🏖️',
  covered_walkway: '🌉',
  ferry_terminal: '⛴️',
  toilets: '🚻',
  hawker_centre: '🍜',
  building: '🏢',
  shelter: '⛱️',
  carpark_building: '🅿️',
  orchard_nsz: '🛍️',
}

// Section colours: the same red / amber / green as the check answers.
const TONES = {
  red: { icon: 'close', solid: 'bg-stop text-white dark:bg-stop-dark dark:text-stone-950', tile: 'bg-stop-tint text-stop dark:bg-stop-deep dark:text-stop-dark' },
  amber: { icon: 'alert', solid: 'bg-[#ffc24a] text-[#3a2500]', tile: 'bg-maybe-tint text-maybe dark:bg-maybe-deep dark:text-maybe-dark' },
  green: { icon: 'check', solid: 'bg-go text-white dark:bg-go-dark dark:text-stone-950', tile: 'bg-go-tint text-go dark:bg-go-deep dark:text-go-dark' },
}

function Section({ id, title, tone, count, children }) {
  return (
    <section id={id} className="mt-7 scroll-mt-4">
      <h2 className="section flex items-center gap-2.5">
        <span className={`flex h-7 w-7 items-center justify-center rounded-full ${TONES[tone].solid}`}>
          <Icon name={TONES[tone].icon} className="h-4 w-4" strokeWidth={3.5} />
        </span>
        {title}
        {count != null && <span className="muted font-bold">{count}</span>}
      </h2>
      <div className="card mt-3 overflow-hidden">{children}</div>
    </section>
  )
}

// Tap a place to read why; keeps the page short.
function RuleRow({ rule }) {
  const { t, ruleLabel, ruleReason } = useI18n()
  return (
    <li>
      <details className="group">
        <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 active:bg-stone-100 dark:active:bg-stone-800 [&::-webkit-details-marker]:hidden">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-stone-100 text-xl dark:bg-stone-800" aria-hidden="true">
            {ICONS[rule.id] ?? '•'}
          </span>
          <span className="min-w-0 flex-1 font-bold">{ruleLabel(rule.id)}</span>
          {rule.bufferM > 0 && (
            <span className="shrink-0 rounded-full bg-stone-100 px-2 py-0.5 text-xs font-medium text-stone-600 dark:bg-stone-800 dark:text-stone-300">
              {t('rules.around', { m: rule.bufferM })}
            </span>
          )}
          <svg viewBox="0 0 20 20" className="h-4 w-4 shrink-0 text-stone-400 transition-transform group-open:rotate-180" aria-hidden="true">
            <path d="M5 8l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </summary>
        <p className="px-4 pb-3 pl-[4.5rem] text-sm text-stone-600 dark:text-stone-300">{ruleReason(rule.id)}</p>
        {rule.id === 'park' && (
          <p className="px-4 pb-3 pl-[4.5rem] text-sm text-stone-600 dark:text-stone-300">
            🌳 {t('park.listIntro')} {PARKS_WITH_DSAS.join(', ')}.
          </p>
        )}
      </details>
    </li>
  )
}

function RuleList({ rules }) {
  return (
    <ul className="divide-y divide-stone-100 dark:divide-stone-800">
      {rules.map((r) => (
        <RuleRow key={r.id} rule={r} />
      ))}
    </ul>
  )
}

// Opens the phone's share sheet (WhatsApp, Telegram...), or copies the link.
function ShareApp() {
  const { t } = useI18n()
  const [copied, setCopied] = useState(false)
  const share = async () => {
    const url = window.location.origin
    try {
      if (navigator.share) return await navigator.share({ title: 'Smoke Finder SG', text: t('shareApp.text'), url })
      await navigator.clipboard.writeText(url)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // share sheet closed, or clipboard blocked: nothing to do
    }
  }
  return (
    <button
      type="button"
      onClick={share}
      className="btn-main mt-7 w-full"
    >
      <Icon name="share" />
      {copied ? t('detail.copied') : t('shareApp.button')}
    </button>
  )
}

// Data date (from the server), boundary source and app version.
function AboutData() {
  const { t, lang } = useI18n()
  const [meta, setMeta] = useState(null)
  useEffect(() => {
    fetchMeta()
      .then(setMeta)
      .catch(() => {}) // the section still shows sources and version
  }, [])
  const date = meta?.importedAt
    ? new Date(meta.importedAt).toLocaleDateString(lang === 'th' ? 'th-TH' : `${lang}-SG`, {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'Asia/Singapore',
      })
    : null
  return (
    <section className="mt-7">
      <h2 className="section">{t('about.title')}</h2>
      <ul className="card mt-3 space-y-2 p-4 text-sm">
        {date && (
          <li className="flex gap-2">
            <span aria-hidden="true">🗓️</span>
            {t('about.updated', { date })}
          </li>
        )}
        <li className="flex gap-2">
          <span aria-hidden="true">🛍️</span>
          {t('about.orchard')}
        </li>
        <li className="flex gap-2">
          <span aria-hidden="true">🗺️</span>
          {t('about.sources')}
        </li>
        <li className="pl-6 text-stone-500 dark:text-stone-400">{t('about.version', { v: __APP_VERSION__ })}</li>
      </ul>
    </section>
  )
}

// Three tiles that jump to their section.
function Summary() {
  const { t } = useI18n()
  const jump = (id) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  const tiles = [
    { id: 'never', tone: 'red', label: t('rules.never'), n: BANNED.length },
    { id: 'signs', tone: 'amber', label: t('rules.checkSigns'), n: CHECK_SIGNS.length },
    { id: 'allowed', tone: 'green', label: t('rules.usually'), n: ALLOWED.length },
  ]
  return (
    <div className="mt-4 grid grid-cols-3 gap-2">
      {tiles.map((tile) => (
        <button
          key={tile.id}
          type="button"
          onClick={() => jump(tile.id)}
          className={`flex flex-col items-start rounded-3xl p-3.5 text-left transition active:scale-[.97] ${TONES[tile.tone].tile}`}
        >
          <span className={`flex h-9 w-9 items-center justify-center rounded-full ${TONES[tile.tone].solid}`}>
            <Icon name={TONES[tile.tone].icon} strokeWidth={3} />
          </span>
          <span className="mt-3 text-3xl font-black leading-none">{tile.n}</span>
          <span className="mt-1 text-sm font-bold leading-tight">{tile.label}</span>
        </button>
      ))}
    </div>
  )
}

export default function Rules() {
  const { t, lang, ruleLabel, ruleReason } = useI18n()
  const day = (iso) =>
    new Date(`${iso}T12:00:00+08:00`).toLocaleDateString(lang === 'th' ? 'th-TH' : `${lang}-SG`, { day: 'numeric', month: 'short', year: 'numeric' })
  return (
    <main className="screen block">
      <LanguagePicker className="!flex ml-auto w-fit" />
      <h1 className="title mt-2">{t('rules.title')}</h1>
      <p className="mt-2 text-pretty font-semibold leading-relaxed text-stone-600 dark:text-stone-300">{t('rules.intro')}</p>
      {t('rules.translationNote') && <p className="mt-2 text-xs text-stone-500 dark:text-stone-400">{t('rules.translationNote')}</p>}

      <Summary />

      <Section id="never" title={t('rules.never')} tone="red" count={BANNED.length}>
        <RuleList rules={BANNED} />
      </Section>

      <Section id="orchard" title={t('rules.orchard')} tone="red">
        <div className="flex gap-3 px-4 py-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-stone-100 text-xl dark:bg-stone-800" aria-hidden="true">
            {ICONS.orchard_nsz}
          </span>
          <div>
            <p className="font-bold">{ruleLabel('orchard_nsz')}</p>
            <p className="mt-0.5 text-sm text-stone-600 dark:text-stone-300">{ruleReason('orchard_nsz')}</p>
            <Link to="/map" className="link mt-2 inline-block text-sm">
              {t('rules.orchardExtra')}
            </Link>
          </div>
        </div>
      </Section>

      <Section id="signs" title={t('rules.checkSigns')} tone="amber" count={CHECK_SIGNS.length}>
        <RuleList rules={CHECK_SIGNS} />
      </Section>

      <Section id="allowed" title={t('rules.usually')} tone="green" count={ALLOWED.length}>
        <ul className="divide-y divide-stone-100 dark:divide-stone-800">
          {ALLOWED.map((key) => (
            <li key={key} className="flex items-start gap-3 px-4 py-3 text-sm">
              <svg viewBox="0 0 20 20" className="mt-0.5 h-4 w-4 shrink-0 text-go dark:text-go-dark" aria-hidden="true">
                <path d="M4 10.5l4 4 8-9" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              {t(key)}
            </li>
          ))}
        </ul>
      </Section>

      <ShareApp />

      <AboutData />

      <div className="muted mt-7 space-y-3 px-1 text-xs leading-relaxed">
        <p>
          {t('disclaimer')} {t('rules.source')}{' '}
          <a href={NEA_SOURCE} target="_blank" rel="noopener noreferrer" className="underline">
            {t('rules.sourceLink')}
          </a>
          . {t('rules.owners')} {t('rules.checked', { on: day(RULES_CHECKED.on), nea: day(RULES_CHECKED.neaPageUpdated) })}
        </p>
        <p>
          <a href={lang === 'en' ? '/guide/where-can-i-smoke-in-singapore.html' : `/guide/${lang}/where-can-i-smoke-in-singapore.html`} className="underline">
            {t('rules.guide')}
          </a>
        </p>
        <p>
          {t('rules.privacy')}{' '}
          <Link to="/privacy" className="underline">
            {t('privacy.link')}
          </Link>
        </p>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3 text-sm">
        <Link to="/report" className="card flex flex-col gap-2 p-4 font-bold leading-snug active:opacity-80">
          <Icon name="flag" className="h-6 w-6 text-go dark:text-go-dark" />
          {t('rules.report')}
        </Link>
        <a
          href="https://www.healthhub.sg/programmes/iquit"
          target="_blank"
          rel="noopener noreferrer"
          className="card flex flex-col gap-2 p-4 font-bold leading-snug active:opacity-80"
        >
          <Icon name="heart" className="h-6 w-6 text-go dark:text-go-dark" />
          <span>
            <span className="block text-xs font-normal text-stone-500 dark:text-stone-400">{t('rules.quit')}</span>
            {t('onb.iquit')}
          </span>
        </a>
      </div>
    </main>
  )
}
