import { transport } from './api.js'
import { toStops } from './busLogic.js'
import { keptList } from './keptList.js'

// Every bus stop in Singapore, kept on the phone: nearby stops and search then
// need no server at all, also without signal.
export const loadStops = keptList({
  key: '/bus-stops',
  freshMs: 3 * 86_400_000,
  get: transport.stopList,
  ready: (rows) => {
    if (!Array.isArray(rows) || !rows.length) throw new Error('Empty bus stop list')
    return toStops(rows)
  },
})
