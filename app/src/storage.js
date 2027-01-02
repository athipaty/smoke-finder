// localStorage can throw (private mode, blocked storage); the app works without it.
export function load(key) {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

export function save(key, value) {
  try {
    localStorage.setItem(key, value)
  } catch {
    // ignore
  }
}

export const KEYS = {
  ageConfirmed: 'sf.ageConfirmed',
  locationAllowed: 'sf.locationAllowed',
  deviceId: 'sf.deviceId',
  shelteredOnly: 'sf.shelteredOnly',
  needs: 'sf.needs', // Nearby feature filters, e.g. ["hasAshtray"]
  lastPing: 'sf.lastPing',
  installSnoozed: 'sf.installSnoozed',
  lastNearby: 'sf.lastNearby', // last Nearby results, for use without signal
  places: 'sf.places', // places looked up in "Where to?"
  home: 'sf.home', // where home and work are, for one tap to get there
  work: 'sf.work',
  wheelchair: 'sf.wheelchair', // '1': show what is known for wheelchairs
  mapPinned: 'sf.mapPinned', // '1' once a pin was put on the map: no hint any more
  planExact: 'sf.planExact', // '1': to a bus stop only with buses that stop there itself
  planBusOnly: 'sf.planBusOnly', // '1': "Where to?" without trains
  busStops: 'sf.busStops', // saved bus stops
  busPins: 'sf.busPins', // pinned buses: one number at one stop
  busAlerts: 'sf.busAlerts', // '1' once a bus alert was set
  offlineAreas: 'sf.offlineAreas', // map data around recent checks (offline.js)
}

// Random id so the server can count one vote per phone. It identifies nothing
// else, and the server only keeps a hash of it.
let deviceId = null
export function getDeviceId() {
  deviceId ??= load(KEYS.deviceId)
  if (!deviceId) {
    deviceId = crypto.randomUUID()
    save(KEYS.deviceId, deviceId)
  }
  return deviceId
}
