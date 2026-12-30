import { transport } from './api.js'
import { keptList } from './keptList.js'
import { toNetwork } from './railLogic.js'

// Every MRT and LRT station and LTA's timetable, kept on the phone.
export const loadNetwork = keptList({
  key: '/rail-network',
  freshMs: 2 * 86_400_000,
  get: transport.railNetwork,
  ready: (raw) => {
    if (!raw?.stations?.length) throw new Error('Empty train timetable')
    return toNetwork(raw)
  },
})
