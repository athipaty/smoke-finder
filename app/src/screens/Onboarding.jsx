import { useState } from 'react'
import { LanguagePicker, useI18n } from '../i18n/index.jsx'
import Icon from '../components/Icon.jsx'
import { Privacy } from './Privacy.jsx'

const POINTS = [
  { key: 'onb.p1', icon: 'pinCheck' },
  { key: 'onb.p2', icon: 'walk' },
  { key: 'onb.p3', icon: 'lock' },
]

// A small street map with the three answers the app gives.
function Picture() {
  const pin = (x, y, size, colour, mark, ink = '#fff') => (
    <g transform={`translate(${x} ${y}) scale(${size})`}>
      <ellipse cx="0" cy="1" rx="9" ry="3" fill="#000" opacity=".12" />
      <path d="M0 0S20-17.500 20-32A20 20 0 1 0-20-32C-20-17.500 0 0 0 0z" fill={colour} stroke="#fff" strokeWidth="3" />
      <path d={mark} fill="none" stroke={ink} strokeWidth="4.500" strokeLinecap="round" strokeLinejoin="round" />
    </g>
  )
  return (
    <svg viewBox="0 0 390 230" className="h-full w-full" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="390" height="230" className="fill-[#cdebd8] dark:fill-[#17402d]" />
      <g className="fill-[#b3dfc3] dark:fill-[#1f5239]">
        <rect x="-20" y="-10" width="120" height="84" rx="16" />
        <rect x="236" y="116" width="190" height="130" rx="18" />
        <rect x="126" y="-20" width="92" height="82" rx="14" />
      </g>
      <g fill="none" className="stroke-[#f8faf7] dark:stroke-[#2b6549]" strokeWidth="17" strokeLinecap="round">
        <path d="M-20 92C90 80 170 112 410 82M112-20c6 92-10 170 12 270M228-20c-12 90 6 180-6 270" />
      </g>
      {pin(66, 176, 1, '#c0392b', 'M-7-39 7-25M7-39-7-25')}
      {pin(322, 160, 1, '#ffc24a', 'M0-41v11M0-23v.01', '#3a2500')}
      {pin(196, 190, 1.9, '#177a45', 'M-8-32l6 6L9-38')}
    </svg>
  )
}

export default function Onboarding({ onConfirm }) {
  const { t } = useI18n()
  const [underAge, setUnderAge] = useState(false)
  const [showPrivacy, setShowPrivacy] = useState(false)

  if (showPrivacy) {
    return (
      <div className="mx-auto max-w-lg">
        <Privacy onBack={() => setShowPrivacy(false)} />
      </div>
    )
  }

  if (underAge) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-lg flex-col items-center justify-center px-6 text-center">
        <span className="flex h-24 w-24 items-center justify-center rounded-full bg-go-tint text-go dark:bg-go-deep dark:text-go-dark">
          <Icon name="heart" className="h-12 w-12" />
        </span>
        <h1 className="title mt-5">{t('onb.adultsTitle')}</h1>
        <p className="mt-3 font-semibold text-stone-600 dark:text-stone-300">
          {t('onb.adultsBody')}{' '}
          <a href="https://www.healthhub.sg/programmes/iquit" target="_blank" rel="noopener noreferrer" className="link underline">
            {t('onb.iquit')}
          </a>
        </p>
      </main>
    )
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col">
      <div className="relative h-[27dvh] min-h-36 shrink-0 overflow-hidden rounded-b-[2.25rem]">
        <Picture />
        <LanguagePicker className="!absolute right-4 top-[calc(0.75rem+env(safe-area-inset-top))]" />
      </div>

      <div className="px-6 pt-5">
        <h1 className="text-3xl font-black tracking-tight">{t('onb.title')}</h1>
        <p className="muted mt-1 font-semibold leading-snug">{t('onb.tagline')}</p>
        <ul className="mt-5 space-y-4">
          {POINTS.map((p) => (
            <li key={p.key} className="flex gap-4">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-go-tint text-go dark:bg-go-deep dark:text-go-dark">
                <Icon name={p.icon} className="h-6 w-6" />
              </span>
              <span>
                <span className="block font-extrabold">{t(`${p.key}.title`)}</span>
                <span className="muted block text-sm leading-snug">{t(`${p.key}.body`)}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>

      {/* The buttons stay in view, however small the phone. */}
      <div className="sticky bottom-0 mt-auto bg-stone-100 px-6 before:absolute before:inset-x-0 before:bottom-full before:h-8 before:bg-gradient-to-t before:from-stone-100 before:to-transparent dark:before:from-stone-950 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-4 dark:bg-stone-950">
        <button type="button" onClick={onConfirm} className="btn-main w-full text-lg">
          {t('onb.over21')}
        </button>
        <button type="button" onClick={() => setUnderAge(true)} className="muted w-full py-3 font-bold active:opacity-70">
          {t('onb.under21')}
        </button>
        <p className="muted text-center text-xs leading-snug">
          {t('onb.guidance')}{' '}
          <button type="button" onClick={() => setShowPrivacy(true)} className="underline">
            {t('privacy.link')}
          </button>
        </p>
      </div>
    </main>
  )
}
