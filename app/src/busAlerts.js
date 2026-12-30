// "Tell me when my bus is close": the server watches the bus and sends one push.
import { useCallback, useEffect, useState } from 'react'
import { alertsSupported, needsHomeScreen, subscription } from './alerts.js'
import { transport } from './api.js'
import { load, save, KEYS } from './storage.js'

const same = (a, b) => a.stop === b.stop && a.no === b.no

export function useBusAlerts() {
  const [alerts, setAlerts] = useState([])
  const refresh = useCallback(() => {
    if (load(KEYS.busAlerts) !== '1' || document.visibilityState === 'hidden') return // never set one: nothing to ask
    transport.alerts().then(
      (r) => {
        setAlerts(r.alerts)
        if (!r.alerts.length) save(KEYS.busAlerts, '0')
      },
      () => {},
    )
  }, [])
  useEffect(() => {
    refresh()
    const timer = setInterval(refresh, 60_000)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [refresh])

  // Throws an error with an i18n key in `key` when it can't be set.
  const turnOn = async ({ stop, stopName, no, minutes, lang }) => {
    const fail = (key) => Object.assign(new Error(key), { key })
    if (needsHomeScreen()) throw fail('alerts.iosHint')
    if (!alertsSupported()) throw fail('alerts.unsupported')
    if ((await Notification.requestPermission()) !== 'granted') throw fail('alerts.denied')
    try {
      const alert = await transport.alertOn({ stop, stopName, no, minutes, lang, subscription: (await subscription()).toJSON() })
      save(KEYS.busAlerts, '1')
      setAlerts((list) => [alert, ...list.filter((a) => !same(a, alert))])
    } catch (err) {
      const code = err.body?.code
      throw fail(code === 'no_bus' || code === 'too_many' ? `bus.alert.${code}` : 'bus.alert.failed')
    }
  }
  const turnOff = async (alert) => {
    await transport.alertOff(alert.stop, alert.no)
    setAlerts((list) => list.filter((a) => !same(a, alert)))
  }
  return { alerts, turnOn, turnOff }
}
