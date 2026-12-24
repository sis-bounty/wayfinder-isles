# Wayfinder Isles — the tide redraws your route

[![make.fun · best-open-world-game-20261224-0000](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![rank](https://make.fun/badge/best-open-world-game-20261224-0000/sis-bounty/wayfinder-isles/rank.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![reward](https://make.fun/badge/best-open-world-game-20261224-0000/sis-bounty/wayfinder-isles/reward.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)

An open-world courier game for the make.fun bounty
[Make the best open world game](https://make.fun/bounty/best-open-world-game-20261224-0000).

**Twist:** twice a day the sea floods the causeway to Old Fort Isle and the
marsh shortcut, and the dashed route on your map genuinely redraws itself
(A* over the island, re-planned when the tide turns). Sail the bay, detour
over the bridges, or wait for the ebb.

- **World:** 6 districts (Pinewood, Observatory Hill, Windmill Fields,
  Harborlight Port, Sunmarket, Crystal Quarry), 12 named landmarks, a river
  with 3 bridges, a bay, a southern sea, 18 wandering islanders.
- **Tasks:** 9 delivery quests with givers, parcels, speed bonuses and coins,
  ending at the Sunmarket festival. 12 landmarks × 9 tasks × 4 rides =
  432 courier journeys.
- **Rides:** on foot (sprint + stamina), courier bike, port scooter, horse
  cart, and a tide boat for open water. Roads are faster than grass.
- **Collect:** a passport stamp at every landmark, 30 shells, 9 feats.
- **Controls:** WASD/arrows move, Shift sprint, E collect/deliver/ride,
  click to set a waypoint and auto-follow the route, M full map, Q courier
  log, Space bell.

Static files, no network: serve `game/` with any static server
(`node serve.ts`, then http://localhost:8080) and play in desktop Chrome.
`?test=1` runs a scripted autopilot playthrough of all 9 deliveries plus
tide/route checks and reports PASS/FAIL in the page title.
`?shot=cover|boat|pickup|map` stages the screenshot states.

`main.ts` (Node 22) hands in `game/`, `screenshots/` and `dossier.json`
via the vendored `vendor/makefun-game.ts`, unchanged from the kit.
