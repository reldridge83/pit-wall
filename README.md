# Pit Wall v1.1.1

A personal, independent Formula 1 race dashboard with real historical data. No account, back end, login, subscription, or build process is required for this version.


## Upgrade from v1.0 (existing Vercel deployment)
You do not need to create a new repository or redeploy manually. In the existing Pit Wall GitHub repository, upload and replace **only these five root files**:
- index.html
- app.js
- styles.css
- sw.js
- README.md

Keep the existing data/ and icons/ folders in place. Their contents are unchanged. Commit the files; Vercel should build the new version automatically. Refresh with Ctrl+F5 on PC. On iPad refresh Safari or fully close and reopen the home-screen app; the service worker cache has a new version. The app footer in dashboard mode reports v1.1.1. A full source archive is included for fresh deployments.

## What's new in v1.1.1
- Persistent whole-screen amber/yellow tint during safety car, virtual safety car or whole-track yellow; red during a red flag; neutral during green, chequered and season/off-session screens. Uses the replay's current recorded track status (including when paused or seeking), not just a temporary alert. Sector-only yellow flags remain temporary alerts. Both dashboard and dedicated display modes use the theme.

## What's new in v1.1
- **Display** button toggles a glanceable dedicated-screen view without losing playback position. Return via **Dashboard**.
- Race replay and qualifying: large leaderboard (5, 8 or 10 rows), favourite-team view, and race-control messages. Season: countdown, drivers and constructors standings, and latest completed race.
- Use previous/next chevrons to manually change screens or the Auto/Manual button to switch rotation on/off. Rotation is on by default, every 15 seconds, with 10/15/20/30/60 second choices in Settings. Rotation pauses while settings is open.
- Flag / safety-car notices and selected recorded position changes appear briefly during forward playback (not when seeking). The full-track status badge is separate from sector-yellow messages; position changes are not labelled overtakes.
- Configurable automatic night dimming defaults to 22:00–07:00, 35% screen brightness using the device's local clock. Effective brightness cannot exceed the manual setting. It is an in-app dimmer, not a hardware brightness controller. It can be switched off.
- Existing favourite team, replay delay, speed and dashboard settings still work. Dedicated display settings and last mode are remembered locally. For permanent display use Keep screen awake where supported, ideally with the PWA installed.
- All race and season data remain historical/snapshots. Live timing is not connected.


## Deploy (Vercel)
1. Extract the ZIP.
2. Create a new GitHub repository, e.g. `pit-wall`.
3. Upload the **contents** of the extracted root (index.html, app.js, styles.css, data/, icons/, sw.js, manifest.webmanifest, vercel.json).
4. In Vercel, Add New → Project → import the repository. Select **Other** as the framework, leave Build Command empty and use the repository root as the output directory. Deploy.
5. Open the deployed HTTPS URL on your iPad. In Safari tap Share → Add to Home Screen. Launch Pit Wall from its icon for a clean, landscape-friendly display. The browser may require you to open it once online before offline operation is available.
6. Settings → Keep screen awake (availability depends on iPadOS / browser). Alternatively adjust iPad Auto-Lock manually while using it. Use fullscreen where supported.

For a local preview, from the folder containing index.html run `python3 -m http.server 8000`, then open http://localhost:8000. Double-clicking index.html directly is not supported because the app fetches JSON over HTTP.

## Features
- 2025 British Grand Prix race replay: real recorded running positions, leader gaps, intervals, stops, tyre compounds, weather and timed race-control messages.
- 2025 British Grand Prix qualifying replay: best completed laps reconstructed by phase, with actual final classification.
- Replay controls: play/pause, restart, seek, +/- 30 seconds, 1–60× speeds, configurable display delay (0–120 seconds).
- Focus on McLaren or another selected team. Favourite-team cards, 5/10/20 driver rows and local brightness setting.
- 2027 race calendar snapshot, countdown, and end-of-2026 driver/constructors’ standings and last race results.
- Offline service worker and manifest; app icon; responsive portrait and landscape views.
- Optional automatic cycling through championship / constructors / results while on Season mode.

## Data provenance and limitations
OpenF1 (https://openf1.org/), historical API data downloaded on 20 December 2026: Silverstone race session 9947 and qualifying session 9943, meeting 1277. Calendar snapshots from the 2026 and 2027 seasons. Championship and season result snapshots from the 2026 Abu Dhabi race (session 11436). Calendar dates are shown in Europe/London and may be revised by organisers.

The replay is a reconstruction of recorded timing events in timestamp order, not an original video broadcast, official timing service or exact archived TV graphics. Gaps can be stale/absent, overlapping position changes can briefly produce duplicate ranks, and qualifying best times during replay may differ from official classification (deleted laps and timing corrections). Final classification is from the published session results. Tyre ages are inferred using the recorded stint and current driver lap; pit count uses recorded stops. Before a timing record arrives, the UI displays a dash. Sector yellow flags are shown as race-control messages, not as a whole-track yellow flag. No live session, automatic live detection or data refresh is connected; the 0–120-second delay is implemented for replay only. Calendar and championship data are dated snapshots. The prototype does not use official F1 graphics, logos or affiliation.

## Future live timing
OpenF1's real-time access is a paid tier. If you decide to add it, create a server-side adapter with credentials exclusively in environment secrets (not in web client code), cache results and relay a delayed timeline to the display. Live session status and dependable auto-switching must be tested during a genuine 2027 session. The historical mode can remain offline even then.

## Rebuilding the bundled snapshots
The included data files are compact, transformed JSON based on OpenF1 responses. `tools/prepare_data.py` is provided for reproducibility; it takes a directory of raw JSON inputs and writes data/ in place. Retrieve /v1/sessions?meeting_key=1277 as silverstone-2025-sessions.json; race / qualifying endpoints with session_key=9947 and 9943 respectively as race- and qual- prefixed files. Both types require drivers, laps, race_control, weather, session_result; race also requires position, intervals, stints, pit, championship_drivers, championship_teams. For season snapshots retrieve sessions?year=2026 and sessions?year=2027 to sessions-2026.json and sessions-2027.json, and drivers, session_result, championship_drivers, championship_teams for session 11436 to latest- prefixed files. Then run `python3 tools/prepare_data.py raw_directory`. Respect the API limits and personal-use terms.

Data source: OpenF1 independent community project (https://openf1.org/docs/). Pit Wall is an independent, non-commercial personal fan project, not endorsed by Formula 1, FIA, or any team.

## Testing
Run `node tests/replay-test.cjs` for dependency-free data and render-logic smoke checks. It verifies Silverstone race replay and final winner, Q3 and final pole, favourite-team / leaderboard settings, calendar and standings views. v1.1 adds automated dedicated-display, rotation, alert and night-dimming regression tests. The browser binary was unavailable in the build environment, so visual fit on actual iPad/Safari and compact displays, and the updated offline installation, still need an on-device check.
