import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { sendReport } from '../api.js'
import Icon from '../components/Icon.jsx'
import { useI18n } from '../i18n/index.jsx'

const KINDS = ['app', 'other']
const KIND_ICONS = { wrong_answer: 'pinCheck', spot: 'pin', app: 'phone', other: 'chat' }

// "Report a problem". From the Check screen it arrives with the answer and
// position, so "the answer looks wrong" can say where and what was shown.
export default function Report() {
  const { state } = useLocation()
  const navigate = useNavigate()
  const { t, lang } = useI18n()
  // The two about smoking spots only when coming from a smoking screen.
  const kinds = state?.result || state?.kind === 'spot' ? ['wrong_answer', 'spot', ...KINDS] : KINDS
  const coords = state?.coords ?? null
  const result = state?.result ?? null
  const [kind, setKind] = useState(state?.kind ?? (result ? 'wrong_answer' : 'app'))
  const [message, setMessage] = useState('')
  const [withLocation, setWithLocation] = useState(Boolean(coords))
  const [send, setSend] = useState({ status: 'idle', error: null })

  const needsText = kind !== 'wrong_answer'
  const canSend = send.status !== 'sending' && (!needsText || message.trim())

  const submit = async (e) => {
    e.preventDefault()
    if (!canSend) return
    setSend({ status: 'sending', error: null })
    try {
      await sendReport({
        kind,
        message: message.trim(),
        lang,
        ...(withLocation && coords && { lat: coords.lat, lng: coords.lng }),
        ...(kind === 'wrong_answer' && result && { verdict: result.verdict, rules: result.reasons.map((r) => r.rule) }),
      })
      setSend({ status: 'sent', error: null })
    } catch (err) {
      setSend({ status: 'error', error: err.message })
    }
  }

  if (send.status === 'sent') {
    return (
      <main className="flex flex-1 flex-col items-center justify-center px-6 text-center">
        <span className="mb-5 flex h-24 w-24 items-center justify-center rounded-full bg-go-tint text-go motion-safe:animate-pop dark:bg-go-deep dark:text-go-dark">
          <Icon name="check" className="h-12 w-12" strokeWidth={3} />
        </span>
        <p className="title">{t('report.thanks')}</p>
        <Link to="/" className="btn-main mt-6">
          {t('report.backToApp')}
        </Link>
      </main>
    )
  }

  return (
    <main className="screen">
      <button type="button" onClick={() => navigate(-1)} className="link self-start py-2 pr-4">
        {t('common.back')}
      </button>
      <h1 className="title mt-1">{t('report.title')}</h1>

      <form onSubmit={submit} className="flex flex-1 flex-col">
        <fieldset className="mt-4">
          <legend className="font-extrabold">{t('report.kind')}</legend>
          <div className="mt-2 grid grid-cols-2 gap-3">
            {kinds.map((k) => (
              <label
                key={k}
                className={`flex cursor-pointer flex-col gap-3 rounded-3xl p-4 text-sm font-bold leading-snug shadow-card transition active:scale-[.97] ${
                  kind === k ? 'bg-go text-white dark:bg-go-dark dark:text-stone-950' : 'bg-white dark:bg-stone-900'
                }`}
              >
                <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => setKind(k)} className="sr-only" />
                <Icon name={KIND_ICONS[k]} className="h-7 w-7" />
                {t(`report.k.${k}`)}
              </label>
            ))}
          </div>
        </fieldset>

        {kind === 'wrong_answer' && result && (
          <p className="mt-3 text-sm text-stone-600 dark:text-stone-300">{t('report.answerWas', { verdict: t(`verdict.${result.verdict}`) })}</p>
        )}

        <label className="mt-4 block text-sm">
          <span className="text-base font-extrabold">{t('report.message')}</span>
          <textarea
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            maxLength={1000}
            rows={4}
            placeholder={t('report.messageHint')}
            className="field mt-2"
          />
        </label>

        {coords && (
          <label className="mt-3 flex items-start gap-3 text-sm">
            <input type="checkbox" checked={withLocation} onChange={(e) => setWithLocation(e.target.checked)} className="mt-0.5 h-5 w-5 accent-go" />
            <span>
              <span className="font-medium">{t('report.includeLocation', { lat: coords.lat.toFixed(5), lng: coords.lng.toFixed(5) })}</span>
              <span className="block text-stone-500 dark:text-stone-400">{t('report.locationNote')}</span>
            </span>
          </label>
        )}

        {send.error && (
          <p className="mt-3 text-sm text-stop dark:text-stop-dark" role="alert">
            {send.error}
          </p>
        )}

        <div className="mt-auto pb-4 pt-6">
          <button
            type="submit"
            disabled={!canSend}
            className="btn-main w-full text-lg"
          >
            {send.status === 'sending' ? t('report.sending') : t('report.send')}
          </button>
        </div>
      </form>
    </main>
  )
}
