import { useEffect, useState } from 'react'
import { keptList } from './keptList.js'

// Every station exit (scripts/build-exits.js), kept on the phone.
export const loadExits = keptList({
  key: '/station-exits',
  freshMs: 30 * 86_400_000,
  get: async () => {
    const res = await fetch('/exits.json')
    if (!res.ok || !res.headers.get('content-type')?.includes('json')) throw new Error('No exits')
    return res.json()
  },
  ready: (raw) => raw,
})

// All exits, or null while they aren't there; the app works without them.
export function useExits() {
  const [exits, setExits] = useState(null)
  useEffect(() => {
    let cancelled = false
    loadExits().then((list) => !cancelled && setExits(list), () => {})
    return () => {
      cancelled = true
    }
  }, [])
  return exits
}
