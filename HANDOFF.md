# RideSoon handoff notes (30 December 2026)

For the owner, or a new Claude account, to carry on. This repository is public: never write keys or
personal details here.

**To continue, tell the new Claude:**
> Read HANDOFF.md on branch claude/elegant-darwin-ccnxe1 in athipaty/smoke-finder and carry on from "What is next".

## Setting up the new account

1. Connect GitHub to the new Claude account, with access to `athipaty/smoke-finder` (this app) and
   `athipaty/center-kitchen-backend` (its server).
2. Start a session with both repositories.
3. Keys need no moving. They are in Render (`LTA_ACCOUNT_KEY`, VAPID keys, MongoDB) and in GitHub
   Actions secrets (`RENDER_DEPLOY_HOOK`). Never paste a key in a chat.
4. For real map pictures in tests, allow the host `www.onemap.gov.sg` in the cloud environment.

## What the owner asked for

- Focus on **buses**; leave the smoking finder for now.
- Think like a commuter in Singapore and fix what people complain about in other bus apps.
- As fast as possible, with few LTA calls, also when many people use it at once.
- Every tab is for buses; smoking icons hidden.
- Changes go live only after the owner says yes, several together rather than one by one.
- The owner uses an Android phone and prefers short, plain English.

## Where things stand

RideSoon went **live on 30 December 2026** with the owner's OK, server and app.

Everything built so far is live: first bus on top, "Double deck" in words, the bus line on a map
(`components/RouteMap.jsx`).

Vercel's free plan limits how many builds it does: it once answered "rate limited, retry in 24 hours"
(it worked again about 2 hours later). Every push, on any branch, may use a build, so push rarely.

Both on branch `claude/elegant-darwin-ccnxe1`. Live app: https://smoke-finder-eight.vercel.app

### Built

- **Nearby** `/`: stops within 500 m, nearest one open. Asks for location only after a tap.
- **My buses** `/my`: pinned buses, saved stops, alerts that are on.
- **Map** `/stops`: every bus stop; tap one for its times.
- **Search** `/search` (from the box on Nearby and MRT): a place to go to, a bus number, or a stop by name, road or 5-digit code. Runs on the phone.
- **Bus page** `/bus?no=143&stop=09023`: next buses, first and last bus, whole route, and
  "Tell me 3 / 5 / 10 min before" (one notification, works with the phone locked).
- **Buses to** `/go?to=22222`: buses from near you straight to a stop, first to arrive on top. Opened from
  a stop's card or the saved-stop buttons on Nearby. Without changing bus only.
- **Where to?** `/plan` (live), opened from the top of Nearby: from anywhere to anywhere,
  the 3 fastest ways by bus, MRT and on foot, with fare, map and the live wait for the first bus. The ways
  come from OneMap (`planTrips` in `routes/smoke/onemap.js`), shared for 2 minutes; the phone puts them in
  order (`planLogic.js`). Places are never in the web address.
- **Bus lines along the roads** (live): `app/public/lines/<bus>.json`, made by
  `npm run lines` (`src/roads.js`) from OpenStreetMap roads. The GitHub job "Bus lines" runs it on a work
  branch and saves the files there. A leg without a file is drawn straight.
- **MRT** `/mrt`, `/mrt/station?code=EW24`, `/mrt/trip?to=EW14&from=NS16` (live): stations
  near you, next trains, first and last trains, crowds, lifts under repair, disruptions, and trips with
  up to 3 changes, with the last train that still gets there. Train times are LTA's timetable, not live.
- **Settings** `/settings`: language, MRT/LRT status, report a problem, privacy, add to home screen.
- Honest times: how old they are, "timetable only", "still far away, may come later", last bus warning.
- Five languages (en, zh, ms, ta, th), light and dark. Chinese, Malay, Tamil and Thai were not
  checked by native speakers.
- **Smoking part is hidden, not deleted.** `/check /map /spot /add /rules /admin` still open by
  address and ask for age 21+. To bring it back, add its tabs in `app/src/components/TabBar.jsx`.

### How it stays fast

- Everyone looking at a stop shares one LTA answer for 20 seconds, with at most 40 LTA calls at once.
- The stop list is saved on the phone; routes and stops are saved in MongoDB and refreshed daily.
- The train timetable (LTA's `GTFSScheduleTrain`) is fetched once every 2 days, packed by the server and
  kept on the phone, which works out next trains and trips itself. Crowds: one LTA call per line every
  5 minutes for everyone; lifts every 30 minutes; both only while somebody is looking.
- If LTA fails, the last times stay for 3 minutes, marked with their age.
- Local test: 20,000 requests over 200 stops made 199 LTA calls with no failures, about 4,000 a second.
  Render's own speed was not measured.

## What is next

1. Done: live with the owner's OK. Ask again before each new release.
2. **Name: RideSoon**, chosen by the owner on 30 December 2026. It fits buses and MRT, which the owner
   wants to add later. A web search found no app with this name; trademarks and web addresses were
   not checked. It is in `app/src/appName.js`, `app/index.html`, `app/public/manifest.webmanifest`,
   `app/public/sw.js`, and the picture made by `dev-checks/icons.cjs`. The web address is still
   smoke-finder-eight.vercel.app; changing it is for the owner to decide, in Vercel.
3. **MRT is built but not live.** It was tested only with a made-up timetable: LTA can't be reached from the
   work container. After the server deploy, before the app, look at the real answers of
   `/api/smoke/transport/rail/network` (about 140 MRT and 40 LRT stations, right names, no station twice,
   lines NS EW NE CC DT TE BP SK PG) and `/api/smoke/transport/rail/status` (crowd and lifts not null).
   If wrong, fix `routes/smoke/rail.js` first. Also try `POST /api/smoke/transport/plan` with
   `{"from":{"lat":1.3509,"lng":103.8485},"to":{"lat":1.3249,"lng":103.9295}}`: OneMap's real answer was
   not seen yet either.
4. Then check on a real Android phone: location, a real alert with the phone locked, and times
   against a real bus stop. Alerts were only tested with pretend buses and a pretend phone.

Other ideas: crowding by time of day.

### Going live (only after the owner says yes)

```sh
# 1. Server. This also restarts the Embervale game's server for a moment.
cd center-kitchen-backend && git push origin HEAD:main
gh api -X POST repos/athipaty/center-kitchen-backend/actions/workflows/render-deploy.yml/dispatches \
  -f ref=main -f 'inputs[reason]=Bus routes and alerts'
# 2. When the server answers with the new routes, the app. Vercel publishes main in about a minute.
cd smoke-finder && git push origin HEAD:main
```

Check after step 1: `POST /api/smoke/transport/route` with `{"no":"143"}` returns the stops of bus 143.

## Where the code is

- App, `app/src/`: `App.jsx` (addresses), `components/busKit.jsx` (rows, stop cards, pins),
  `components/railKit.jsx`, `railLogic.js` (trains and trips, no screen code), `railNetwork.js`,
  `busLogic.js` (rules, no screen code), `busStops.js`, `arrivals.js`, `busAlerts.js`,
  `screens/{Nearby,Go,MyBuses,StopsMap,Search,BusPage,Settings,Mrt,Station,Trip}.jsx`.
- Server, `routes/smoke/`: `lta.js` (all LTA calls), `rail.js` (MRT), `transport.js` (addresses), `busAlerts.js`
  (watches buses, sends alerts), `models/smoke/SmokeBusAlert.js`.

## Checks

```sh
npm test                                   # 59 tests
cd app && npm install && npx vite build && npx vite preview --port 4199 --strictPort
node dev-checks/screens.cjs shots light en # pictures of each screen, made-up bus times (also: dark, zh ms ta th)
node dev-checks/route-map.cjs shots light 143 09023   # the map of a bus line, real data
node dev-checks/alert.cjs shots            # setting and cancelling an alert
sh dev-checks/server/setup.sh ../center-kitchen-backend
cd dev-checks/server && node t2.cjs && node t3.cjs   # bus times; routes and alerts
node t5.cjs && node ../plan.cjs shots light en # "Where to?", with a pretend OneMap
node t4.cjs && node trips.mjs             # MRT, with a made-up timetable; trips against every train
node ../rail.cjs shots light en           # pictures of the MRT screens (last word: width, 320)
node srv.cjs & node load.cjs               # many users at once
```

Use build + preview, not the dev server, for pictures: it showed old files.

## Good to know

- Public holidays run on Sunday times. The list is in `app/src/busLogic.js`; 2028 must be added.
  The 2027 dates match the list published on data.gov.sg.
- LTA writes express buses with a small e ("14e"); `busNumbers` in `busLogic.js` handles both.
- New text needs all five language files, or a test fails.
- `app/src/screens/Privacy.jsx` must match what the app really does.
- LTA is reported to allow 10 million calls a day; its terms page could not be opened to confirm.
  The server slows down by itself after 7 million.
- iPhones only allow alerts after the app is added to the Home Screen.

### Next times and suggestions in "Where to?"
- Every ride of a trip shows the next three buses or trains you can still catch (`nextRides` in `planLogic.js`): buses live from `/arrivals`, trains from LTA's timetable (LTA gives no live train times). The big bus map shows the next buses of a tapped stop.
- Suggestions: recent places, saved stops and `popularPlaces.js` before typing; stations, stops and places while typing (`places.js`, `PlacePicker.jsx`), also in the Search tab.
- `dev-checks/plan.cjs` runs as if it is 8:10 in the morning, with a made-up train timetable.

### "Bus only" in "Where to?" (live since 1 January 2027)
- Two buttons under From and To; the choice stays on the phone. `/transport/plan` takes `busOnly: true` and asks
  OneMap once, for buses only. With an older server the app leaves out the trips with a train itself.
- OneMap's real answers were checked: Raffles Place to Bishan gives 57+88, 167+166+54 and 54.
- Tests run on GitHub before the app's packages are installed: a file that `test/` uses must not import React.

### "Fastest way here" at a bus stop (live since 1 January 2027)
- On every open stop more than 300 m away (map, Search, Nearby, My buses): opens "Where to?" with that stop filled in.
  App only, no server change. Each tap searches again; coming back from a bus page doesn't (`usedKey` in `Plan.jsx`).

### Easier to use (live since 1 January 2027)
- **Home and Work** on the first screen (`Goals.jsx`, `/place?set=home`): set once, then one tap to the fastest ways. Kept on the
  phone (`sf.home`, `sf.work`), changed or removed in Settings.
- **One search** (`/search`), opened from the same box on Nearby and MRT; no Search tab, four tabs left. "Go to" on top,
  "Bus and train times" under it. Postcodes work too.
- At a bus stop only "Fastest way here". `/go` (direct buses only) still opens by address, but no button leads there.

### NEA's smoking rules (2 January 2027)
- NEA's new site has no dates, and its robots.txt and firewall keep programs out (Singapore Statutes Online refuses them too): **don't
  read either with a script**. The server sends a reminder on the 1st of each month (`jobs/smokeDigest.js`); a person compares the list
  with `src/rules.js` and sets `RULES_CHECKED`. Last compared 2 January 2027: nothing new.

### Wheelchair, step 1 (live since 2 January 2027)
- Settings has a "Wheelchair" switch (`sf.wheelchair`, on the phone only). On: friendly places first and every place marked in the
  search, "Wheelchair toilets" (`/toilets`, a row on Nearby, WC on the map), station exits marked, broken lifts first on a station,
  trips use a friendly exit when one is known, and buses say whether they take wheelchairs (`wab` from LTA's `Feature`).
- Data: the GitHub job "Wheelchair access" (`scripts/build-access.js`, work branches only) packs OpenStreetMap's wheelchair tags into
  `app/public/access.json`. Run it every month or so. Only phones with the switch on fetch it.
- **Never guess**: another branch of a shop, or a name that only looks alike, stays "Not known yet" (`src/access.js`, 15 m; 250 m for
  malls and the like). Two answers: the worse one. Never call a trip wheelchair-friendly: OneMap has no step-free routes for other apps.
- BCA's list on data.gov.sg was taken down. Next steps, when the owner asks: 2. people vote "Can a wheelchair get in?"; 3. step-free routes.
- Check: `dev-checks/wheelchair.cjs`. Release the server first (`wab`).

### Choose on the map (live since 2 January 2027)
- "Where to?" (`Search.jsx`, and `Plan.jsx` when changing "To") has `OnMap`, a link to `/stops` with `state.choose`: there one tap
  puts the pin, also on a stop. From the Map tab itself a tap on a stop still shows its times and a pin needs a hold.

### Get off at this stop only (live since 2 January 2027)
- To a bus stop, `Plan.jsx` has a second choice, "Any stop nearby" or "This stop only" (`sf.planExact`): only ways whose last bus
  stops there itself, so no road to cross. The app sends `stop` to `/plan`; the server's `routes/smoke/toStop.js` finds them.
- OneMap has no such option: the server keeps its trips that end there, puts others right with LTA's routes, adds direct buses, and
  if there are fewer than 3, goes through a station or interchange on the way (at most 3 more OneMap calls).
- `approx` trips show "~": 7 minutes' wait for the last bus and the timetable's ride are guesses. Check: `dev-checks/server/t6.cjs`.
- Release the server first. With an older server the app only filters what OneMap gives.

### Hold on the map to go anywhere (live since 1 January 2027)
- `Hold` in `StopsMap.jsx`: a long press (or right click) puts a red pin, named after the nearest bus stop within 500 m, with
  "Fastest way here". The hint on the map goes away after the first pin (`sf.mapPinned`). Not outside the server's limits for trips.

### Station exits
- `npm run exits` (GitHub job "Station exits", work branches only) turns LTA's exit list on data.gov.sg into `app/public/exits.json`. Run it again when a station opens.
- Trips say which exit to go in and take: the one nearest in a straight line (`app/src/exitLogic.js`). The station page lists every exit with the bus stop next to it.

### Learned from the real data (30 Dec 2026)
- OneMap names trains that no longer run late at night. `nextRides`/`trainsGone` check every train with LTA's timetable; such trips go last with a warning.
- LTA cuts the Circle Line loop in pieces at Promenade and Prince Edward Road ("Clockwise"/"Anticlockwise"); the train goes on. See `goesOn` in `railLogic.js`.
- MRT, "Where to?", exits and road lines went live on 30 Dec 2026.
- Vercel's free plan allows a limited number of builds a day. `vercel.json` skips builds for `claude/**` branches, so only `main` uses them.

### Shops in the search
- `npm run shops` (GitHub job "Shops", work branches only) collects ~24,000 named shops, food places, clinics, schools and sights from OpenStreetMap into `app/public/shops/<two letters>.json`, with the mall or street. The phone fetches only the files for the typed letters (`src/shops.js`, `useShops` in `places.js`), so there are no server calls. Run it every month or so for new shops.
- OneMap still finds buildings, addresses and postcodes.
