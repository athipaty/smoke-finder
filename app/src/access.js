import { useEffect, useState } from 'react'
import { indexAccess } from '../../src/access.js'
import { keptList } from './keptList.js'
import { load, KEYS } from './storage.js'

// Where a wheelchair can go (scripts/build-access.js), kept on the phone.
// Only fetched by those who turned "Wheelchair" on in Settings.
const loadAccess = keptList({
  key: '/wheelchair-access',
  freshMs: 7 * 86_400_000,
  get: async () => {
    const res = await fetch('/access.json')
    if (!res.ok || !res.headers.get('content-type')?.includes('json')) throw new Error('No access list')
    return res.json()
  },
  ready: indexAccess,
})

export const wheelchairOn = () => load(KEYS.wheelchair) === '1'

// { on, data, failed }: `data` is null until it's there, and when the setting is off.
export function useWheelchair() {
  const [on] = useState(wheelchairOn)
  const [state, setState] = useState({ data: null, failed: false })
  useEffect(() => {
    if (!on) return
    let cancelled = false
    loadAccess().then(
      (data) => !cancelled && setState({ data, failed: false }),
      () => !cancelled && setState({ data: null, failed: true }),
    )
    return () => {
      cancelled = true
    }
  }, [on])
  return { on, ...state }
}
