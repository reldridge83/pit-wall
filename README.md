# Pit Wall v1.4.6

Independent personal F1 timing display. Three bundled historical races, 2025 British qualifying and the saved calendar work offline after initial installation. Other recorded races are downloaded on demand and cached locally when browser storage is available. The new **Auto / Live** mode is designed for optional paid OpenF1 live data.

## v1.4.6 — distinct compact N
- The small uppercase N now has a conventional descending diagonal between two vertical stems. It is four pixels wide instead of three, with the same five-pixel height and one-pixel letter gap. NOR, RAIN, GREEN and other labels are distinct from words containing M.
- Compact alignment, clipping and message wrapping now measure actual pixel widths, so the new letter stays within existing panel boundaries and long race-control messages remain paginated. No other glyphs or display sizes have changed.
- **Upgrade from v1.4.5:** extract and replace **led.js, index.html, sw.js and README.md**. Commit, allow Vercel to redeploy and hard-refresh. The dashboard footer should show **v1.4.6**.

## v1.4.5 — balanced labels and clear pit-stop counts
- The leaderboard's DRY / RAIN / N/A indicator now uses the same 3 × 5 pixel font and baseline as the adjacent track temperature. White and blue colours are unchanged.
- The Following page now labels counts explicitly, e.g. **PIT STOPS 1**. The ambiguous single-letter tyre indicator has been removed from this page only; tyre information remains in the detailed display/dashboard. Unknown stop counts remain a dash; qualifying still shows BEST LAP. Race control is unchanged.
- **Upgrade from v1.4.4:** extract and replace **led.js, index.html, sw.js and README.md**. Commit, allow Vercel to redeploy and hard-refresh. The dashboard footer should show **v1.4.5**.

## v1.4.4 — clearer conditions
- The small leaderboard weather status now reads **DRY** or **RAIN** in the more conventional 5 × 7 font, with white for dry and blue for rain. It fits in the existing conditions panel, alongside the temperatures. No data is shown as N/A, not falsely as dry.
- The separate Conditions screen and detailed Display / Dashboard use the same simple labels. Dry means no rainfall reported; it does not assert that the track surface has dried. The feed provides rainfall, not measured surface wetness.
- **Upgrade from v1.4.3:** extract and replace **led.js, app.js, index.html, sw.js and README.md**. Commit, allow Vercel to redeploy and hard-refresh. The dashboard footer should show **v1.4.4**.

## v1.4.3 — conventional LED typography
- Large positions, driver initials, timing gaps, temperatures, countdowns and alert headlines use an independent, original 5 × 7 pixel typeface. The P has a full rounded bowl, the 2 has a diagonal stroke, numerals use conventional outlines, and the large degree sign is a small hollow ring.
- Medium and large labels are fitted to available native matrix pixels, retaining the established panel bounds and complete three-decimal gaps; no browser font or additional screen resolution is involved. The dense leaderboard/header retain their compact 3 × 5 font, with improved P, R, 2 and degree glyphs.
- Timing, flags, alerts, control messages and dashboard behavior are unchanged. This remains a browser pixel-matrix preview; physical hardware has not been tested.
- **Upgrade from v1.4.2:** extract and replace **led.js, index.html, sw.js and README.md** in the existing repository. Commit, let Vercel redeploy, and hard-refresh. The dashboard footer should show **v1.4.3**.

## v1.4.2 — compact leaderboard flag badge
- The filled track-status box is now 25 × 7 pixels (previously 37 × 9), with the same 3 × 5 lettering as the leaderboard header. The entire box fits within the original header, leaving the divider and the followed-driver panel untouched.
- The status box appears only on the race/qualifying leaderboard. Following, Conditions, Race control and season pages no longer display a redundant badge. Full-screen alerts retain their existing coloured borders and large text, with the source label centred across the complete screen.
- Status detection, alert duration, race-control filtering, and all dashboard/live behaviour are unchanged.
- **Upgrade from v1.4.1:** extract and replace **led.js, index.html, sw.js and README.md** in the GitHub repository. Commit, let Vercel redeploy, and hard-refresh the browser. Confirm the dashboard footer says **v1.4.2**.

## v1.4.1 — clearer LED race control and persistent flag box
- **Track status:** original filled, high-contrast top-right box (now compact and leaderboard-only in v1.4.2): green GREEN, yellow YELLOW / SC / VSC, red RED, white FINISH, grey STALE/WAIT. Sector yellows persist until the matching sector clears. The live adapter and historical replay also handle abbreviated VSC messages.
- **Short alerts, not stuck screens:** major red/SC/VSC/finish transitions override the LED matrix for three seconds, green after a major condition for two seconds. Afterward the previous page resumes with the persistent box. Ordinary sector yellow/clear updates change the box without a full-screen interruption. Position changes update the LED timing board without stealing the screen; the detailed view retains position alerts. Scrubbing directly to a flagged period shows the board and badge immediately. The alert setting controls the temporary alerts, not the status box.
- **Race control:** the small right panel shows the latest useful incident, penalty, decision or restart with lap/time and a compact headline, for example PIA 10S PEN / SC INFRINGE. Race lap-time deletions, routine blue flags and sector clear chatter do not overwrite these decisions. Qualifying lap deletions are retained. Longer compact penalty reasons cycle every four seconds, preserving the driver/penalty. The separate Race control page cycles through the latest four meaningful updates in seven-second pages with the message text and elapsed time, including continuations for long messages. In manual screen mode it continues rotating messages even when replay is paused. A separate live history field keeps significant notices from being displaced by blue flags. Existing Dashboard and detailed Display remain unchanged except recognition of abbreviated VSC messages in live and newly downloaded replays.
- **Upgrade from v1.4.0:** extract this ZIP and replace **index.html, app.js, led.js, archive.js, sw.js, README.md and api/live.mjs** in the existing GitHub repository. The full ZIP contents can also be uploaded, preserving folders. No change to bundled race data. Commit, allow Vercel to redeploy, then hard-refresh (PC Ctrl+F5 or reopen the iPad home-screen app). Confirm the dashboard footer says **v1.4.1**. The Pi preview remains a browser simulation; physical hardware and a paid live feed have not been tested.

## v1.4.0 — Raspberry Pi LED preview
- **Display** now defaults to the Pi preview: a genuine 128 × 64 RGB framebuffer (8,192 pixels), displayed as a scalable 2:1 matrix with simulated LED dots. It uses the existing recorded timing or configured live feed, without introducing simulated timing in live mode.
- Pages: compact 5/8/10-place timing board with followed drivers, weather and race control; dedicated Following, Conditions and Race control; next-race countdown, driver and constructor standings and latest race results. The ten-row mode is necessarily denser. Long race-control messages are abbreviated on the compact board; the standalone page shows more text.
- The original v1.4.0 alert timings have been superseded by v1.4.1 above. Existing brightness and night scheduling apply to the preview.
- Choose **Settings → Dedicated display → Display appearance → Detailed display** to return to the previous large layout. Dashboard remains the full-grid interface. Follow, manual/automatic rotation, replay speed and timeline controls remain outside the simulated LED frame.
- This is a desktop/tablet digital preview, not Raspberry Pi firmware. No car-location map is included because the existing archive and live frame formats do not contain track coordinates. Hardware brightness and pixel behaviour still need validation on the actual LED panel.
- **Upgrade from v1.3.4:** extract the ZIP and replace **index.html, app.js, styles.css, sw.js, README.md**, plus add **led.js** at the repository root. Keep all existing folders, including api and data, intact. Commit to GitHub and let Vercel redeploy; reload the page. The dashboard footer should show **v1.4.0**. Do not upload the ZIP itself.
- Tests: `node tests/led-test.cjs`, `node tests/replay-test.cjs`, `node tests/archive-test.cjs`, `node tests/live-adapter-test.mjs`, `node tests/sw-test.cjs`.

## Earlier full-project installation instructions (v1.3.4)
1. Extract this v1.3.4 ZIP into a **new** folder, not over an older extraction.
2. In your existing pit-wall GitHub repository replace **index.html, app.js, styles.css, sw.js, README.md** and add the new root **archive.js**.
3. Upload the entire **data** folder, preserving the folder structure. It adds **data/archive.json** and **data/replays/11326.json**, **data/replays/9636.json**; the previous data files are unchanged. Check GitHub shows these exact paths. Do not flatten folders.
4. Leave the existing **api** folder and icons in place. If upgrading straight from v1.1.1, upload the api folder from this ZIP as well; GitHub must show **api/live.mjs**. Tests and tools are optional for serving the app. The full ZIP can also be uploaded preserving every folder, rather than choosing changed files.
5. Commit the changes to the main branch. Vercel should automatically redeploy the existing project. Refresh with Ctrl+F5 on PC, or close/reopen the iPad home-screen app. Dashboard footer says **v1.3.4**.
6. Open **Race replay** and select a race from the Historical race dropdown. Press Play or move the timeline. For automatic switching/testing, open **Auto / Live**, choose a Test drive race, then press Test drive. Choose the race in dashboard mode before entering dedicated Display; Display does not add scroll or a race-selector control.

## v1.3.4 dedicated Display panels
- During race, qualifying and Auto / Live timing, the Display leaderboard now has three right-hand panels: followed team/drivers plus fastest lap; air and track temperature with rainfall conditions; latest race-control updates. The compact bottom panel shows the latest two messages (one on very short screens); the rotating Race control page still shows four messages with their full text.
- Follow from either the leaderboard or the large Following page. The selection and timing highlights are shared with Dashboard and saved on the device. The global favourite still governs position-alert preference and season standings.
- Fixed 5/8/10 leader rows, playback, flags, rotation, between-race countdown and season pages are retained. Automatic rotation pauses while choosing a team or driver. Upgrade from v1.3.0–v1.3.3 by replacing **app.js, styles.css, index.html and sw.js** and hard-refreshing to confirm v1.3.4.

## v1.3.3 dashboard follow controls
- Select **Follow** in the top-right dashboard panel to follow the saved favourite team, any team in the current session, or one or two drivers from any teams. Select **Follow** again in the dialog to apply. Selections persist on this device and highlight matching rows in the dashboard. If a selected driver is not in the session or qualifying phase, their selection remains saved and the card shows no timing.
- The saved favourite team and position-alert preference are unchanged. Dashboard selections are independent of those preferences; v1.3.4 extends them to dedicated Display mode. The weather and race-control panels stay in position.
- To upgrade from v1.3.0–v1.3.2, replace **app.js, styles.css, index.html and sw.js** at the repository root and commit. Hard-refresh after deployment; the footer should show v1.3.3.

## v1.3.2 dashboard right-side panels
- Race replay, qualifying and Auto / Live dashboard timing use exactly three right-hand panels: team focus with fastest lap (or fastest lap alone with no favourite team), track and air temperature plus rainfall conditions, and the latest race-control messages including any recorded penalties. The dedicated Display layout is unchanged.
- To upgrade from v1.3.0 or v1.3.1, replace **app.js, styles.css, index.html and sw.js** at the repository root and commit. This release also includes the v1.3.1 archive loading fix below.
- After deploying, hard-refresh and confirm the footer says v1.3.2.

## v1.3.1 archive loading fix
- The complete 30-race catalogue is now embedded in **app.js**, so both race selection and Auto / Live test drive populate even if the separate archive index is missing from the deployed site. The source manifest remains at data/archive.json; run `python3 tools/sync_archive.py` when updating it, then run the tests.
- If upgrading from v1.3.0, only **app.js, index.html, sw.js** need replacing. However, if the archive index was missing because the data folder was uploaded incorrectly, verify both **data/replays/11326.json** and **data/replays/9636.json** exist in GitHub as well; upload any absent files with their correct folder paths. The race list is independent of the actual recorded timing files, which are still needed for the bundled replays.
- Bumped the offline cache version and made the supplementary bundled replay downloads optional during service-worker installation, so a missing extra asset no longer prevents caching the base application. The other 27 races still require OpenF1 for their first download.
- After deploying, open the site online and hard-refresh. Check the footer says v1.3.1.

## v1.3 historical archive and dashboard
- All **23 completed 2026 Grands Prix** from the OpenF1 archive (canceled scheduled events excluded), plus seven selected races: Singapore 2023, Miami/British/São Paulo 2024, Australian/British/Abu Dhabi 2025. OpenF1 historical timing starts in 2023; no older races are simulated or fabricated. Race names follow the provider's meeting records, including the rescheduled Bahrain event at Kuala Lumpur in its 2026 archive.
- Three races are bundled for immediate offline playback: **2025 British, 2026 British, 2024 São Paulo**. The other 27 use the free historical API directly from the browser on first selection, no account or Vercel secrets required. This avoids bundling or redistributing the entire public archive. A first download needs an internet connection; timing is assembled from nine recorded datasets. Browser request starts are spaced, with a maximum of 28 per rolling minute in a single tab. OpenF1 may impose shared network limits; retry after a minute if rate-limited.
- Successfully assembled downloaded races are saved to IndexedDB on the device for repeat and offline playback, unless browser storage is denied/cleared/evicted. A different device needs its own first download. The application and three bundled races are precached by the service worker; archive data requests are never sent through the private live API. Free historical data is subject to OpenF1 availability and personal-use terms. If a complete replay cannot be assembled, the app reports an error and allows another selection or retry.
- The dashboard race and Auto / Live timing boards include **every recorded driver**, not just the first 10 or 20. The running order scrolls vertically with a sticky header; updates retain scroll position. Qualifying shows all eligible drivers in the current phase and the full final classification. The saved season-table row setting is separate. The dedicated Display retains its fixed 5/8/10 rows and existing optional rotation; it does not show the full-field scroll or race selector.
- The selected race is remembered locally. Changing it starts a separate replay at the beginning. Switching between dashboard and Display does not reset playback. Race metadata, event names, dates and demo labels follow the selected race. The original British qualifying recording is retained; additional qualifying and sprint sessions are not part of this Grand Prix archive.

## What's new
- In **Auto / Live**, the display shows the next session/season information while no session is active, switches to race/sprint/qualifying/practice timing when the provider confirms activity, shows a brief finishing view and returns to the season screen.
- **Test drive** demonstrates automatic switching using the selected recorded race at 60× speed; it begins after a four-second wait, and returns to the season view after the chequered flag. It is clearly marked DEMO and uses no live API or credentials (non-bundled races need a one-time historical download). It bypasses intentional broadcast delay for quicker testing.
- The same race-control alerts, persistent amber/yellow safety-car and red-flag colour themes, favourite team, display rotation, large timing and night dimming apply to live timing. Sector-only yellows trigger temporary alerts, not the full-track background.
- Live adapter uses the documented OpenF1 REST API with approximately 15-second timing polling on demand; auxiliary data refresh at longer intervals. Live session detection uses the current provider schedule plus race-control events, not a guessed schedule alone. Between sessions the client checks approximately every minute. Actual timing speed depends on provider and connection.
- Configurable 0–120 second live buffer uses local snapshot arrival timestamps. An initial buffering state prevents displaying unbuffered timing. At 15-second polling granularity the visible delay may be a little longer than selected. A failure/stale snapshot is labelled and goes neutral rather than leaving a misleading flag status.
- Existing Race replay, Qualifying, Season and Display buttons are retained. Settings are migrated locally. Live total race laps may be unavailable (the app displays the current lap, does not invent a total). Live qualifying/practice sorting uses best recorded completed laps, not an official adjudicated classification. Season championship results and standings remain the dated bundled snapshot; the authenticated Auto screen uses the provider's refreshed schedule for the next session.

## Optional live configuration, only when you want it
OpenF1 offers free historical access and a paid personal-use live-data tier (documented as EUR 9.90/month when prepared; check current terms). There is no need to subscribe during the off-season to test the application.

1. Obtain your personal OpenF1 live credentials at https://openf1.org/ when you choose.
2. In Vercel, open your existing pit-wall project → Settings → Environment Variables.
3. Add **OPENF1_USERNAME** (your OpenF1 account username), **OPENF1_PASSWORD** (the account password for its token interface), and **PITWALL_ACCESS_KEY** (create your own long, random private access key, at least 16 characters; preferably 24+). Set these for Production and mark sensitive where available. Never paste any of these values into GitHub, front-end files, or share them with anyone.
4. Redeploy the latest commit after adding environment variables (changes apply to new deployments).
5. Open Pit Wall → Auto / Live → Live setup. Select Recheck configuration if needed. Enter your **PITWALL_ACCESS_KEY** (not the OpenF1 account password) and click Unlock display. Click Test OpenF1 connection to verify authentication against an authenticated historical request.
6. During a real 2027 session, keep Auto / Live open on one dedicated display. It will perform authenticated live requests when the provider schedule indicates a possible session, then switch only when timing activity is confirmed. No API token is ever returned to your browser. The unlock grants a signed, Secure, HttpOnly, SameSite=Strict device cookie valid for 30 days; lock this display to remove it. Rotate the access key and redeploy to revoke all devices.
7. Feed status must be verified during a real session; a historical authentication check cannot prove live entitlement. Paid access may be withdrawn, rate-limited, unavailable or change. Live access is restricted to the private unlocked display. Refer to OpenF1's personal-use terms, and do not redistribute public live data.

Vercel deployment uses its Node.js Functions support in api/live.mjs, with no npm dependencies. Private snapshots use POST and private/no-store responses; the service worker deliberately bypasses API routes. The adapter coalesces and caches requests per running function instance and conservatively spaces upstream requests under the stated API limits. These safeguards are best-effort per instance, not a global rate limiter; begin with one live display. REST is intentionally used here to fit Vercel's request/response lifecycle; a continuously hosted MQTT/WebSocket adapter is a future upgrade for lower latency. No OpenF1 credentials, tokens or access keys are included in this archive.

## Fresh deployment
Create a GitHub repository and upload the contents of the extracted root, including folders with their original names. Import it into Vercel using the Other framework preset, default build settings, and root directory './'. Deploy. Open the HTTPS URL on an iPad, use Safari Share → Add to Home Screen. Optionally enable Keep screen awake where supported. For offline/static replay locally, run python3 -m http.server 8000 from the project root. The private API needs the Vercel Node function runtime; a plain local static server won't run it.

## Previous features
- Real historical timing from 2025 Silverstone race (OpenF1 session 9947) and qualifying (9943), including position, gaps, tyres, pits, weather and recorded control messages.
- Race and qualifying replay with play/pause, seek, acceleration, delay and team focus.
- 2027 race-calendar / end-of-2026 championship and latest-race snapshots.
- Dedicated Display mode, 5/8/10-row timing, automatic rotation, alerts, configurable night dimming default 22:00–07:00 at 35%, and persistent whole-screen amber/red/neutral track-status themes.
- Original dashboard, PWA manifest, local settings, and offline static replay.
- Live mode works with an authenticated subscribed provider only after setup; Auto idle / demo and archive work without subscription.

## Data provenance / limits
Historical and calendar data were downloaded from OpenF1 on 20 December 2026; the qualifying/race historical session IDs and data-preparation tool remain in the project. Replay is an approximate reconstruction of recorded events, not official timing or exact archived broadcast. Race position updates can briefly overlap, and lap deletions/corrections may affect qualifying until final result. Future session schedules may change. Screen dimming is an in-app treatment, not hardware backlighting. Current season snapshot results are not automatically refreshed in this release. No official F1 graphics or affiliation.

OpenF1 documentation:
- https://openf1.org/docs/
- https://openf1.org/auth.html
Vercel Node.js Functions: https://vercel.com/docs/functions/runtimes/node-js

## Verification
Run node tests/replay-test.cjs, node tests/archive-test.cjs, node tests/sw-test.cjs, and node tests/live-adapter-test.mjs. They cover the original replay layouts, status colour transitions, automatic demo switching, snapshot buffering/stale status, actual historical OpenF1 control message fixtures, session/qualifying phase detection, and mocked authorised server requests including protected login, OAuth response handling, private no-store snapshots and request reuse. Date-filtered interval requests were also checked against OpenF1's real historical API. For v1.3, all 23 2026 race results contain 22 drivers and have recorded SESSION STARTED / SESSION FINISHED messages, as checked against OpenF1. The 2026 British and 2024 São Paulo race files were built from nine real historical datasets each; the actual on-demand loader also successfully downloaded the 2026 Australian Grand Prix. All catalogue entries have recorded session IDs, but each non-bundled race has not been individually downloaded and replayed. Full-field row counts, scroll preservation, race selection, demo labels and flag transitions are exercised in automated tests. No paid credentials were supplied and no live session was available. Chromium could not launch in the development environment, so visual iPad/PC browser layout, persistent storage in Safari and Vercel production routing still need a device check. 
