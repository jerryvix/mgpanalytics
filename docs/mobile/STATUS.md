# Status

**Updated:** 2026-11-24 · **Phase:** Building the app (D-079: downloadable first) · **Target:** first TestFlight build ~Dec 2, App Store submit ~Dec 9

## Blocked on owner

- Email: Resend and support@ forwarding (OWNER_ACTIONS 9 and 11). Until then, password reset emails don't reach people and sign-up confirmation stays off.
- Anthropic monthly spend limit (OWNER_ACTIONS 10). LLC filing, then its name and state for the policies (OWNER_ACTIONS 12).

- App Store Connect API key added to Expo (Nov 24). Signing certificate and profile created (D-083).
- **First TestFlight build uploaded Nov 24** (1.0.0, build 3; App Store Connect app 6838568637, internal group "Team (Expo)"). Build 2 failed at the release bundle step (`web.output: server` loaded Supabase storage in Node); fixed. Ahead of the ~Dec 2 target.

## Live (Nov 24)

- Website: Takes page (D-074), no dashes anywhere (D-073); merged in jerryvix/mgpanalytics#24.
- Takes pipeline twice daily (12:17 PM and 5:47 PM ET) and the one line per game twice daily (9:23 AM and 3:23 PM ET) for NFL, college football and NBA (D-075); merged in jerryvix/mgpanalytics#25. Claude merges its own PRs once checks are green (D-078).
- Player lines (D-105, D-106): one fact against the game's DraftKings player prop under the one line on the game page, NFL and NBA, picked and polished by a Haiku judge calibrated to the owner's taste test, with a gray ticker (tonight's opponent's rank) and the prop under it. v2 merged Nov 24 (jerryvix/mgpanalytics#32) with the Top-10 wording (D-107).
- App updates apply on the first open (D-108).
- Spend backstop: the Analyst pauses for the day after 300 questions from everyone together (D-109).
- Privacy Policy, Terms of Use and Support live at mgp-analytics.com/privacy, /terms and /support (D-110). Named "MGP Analytics" until the LLC is filed.
- Agent lanes with Grok Bot in `AGENTS.md` (D-111).
- Game lines picked per day for variety, with many more NBA and college angles (D-115). The 400-angle catalog (`docs/mobile/research/angle-catalog.json`) is up for the owner's vote at https://claude.ai/artifact/NAirhaX7UN3vWLjAZMU2DF (private; votes in its `votes` collection, Love / Fine / Never per angle id). The votes decide what gets built next and how angles are weighted.

## Done

- Nov 23: Expo account `jerryvix` connected (token in the mgpanalytics environment's network secrets); project created as @jerryvix/mgp-analytics (ID e2931e03-8ca1-450e-a95e-82cafa55c651, in `mobile/app.json`). Apple Developer Program approved (owner).

- Plan, decisions, compliance checklist, reference teardown (`docs/mobile/`).
- Current web app captured at iPhone size (`docs/mobile/design/current/`).
- Design tokens for the app, light and dark, contrast-checked (`packages/shared/design-tokens/`).
- Review board published: page 1 current app + design system + findings, page 2 Stocks.News comparison with 23 numbered notes.
- App Store name "MGP Analytics" checked available.
- Owner's Stocks.News screen recording analyzed: guest browsing, module Home, soft notification asks, detail layout. Board updated (notes 24 to 33); decisions D-014 to D-018. Owner confirmed guest browsing and the guest, free, Pro ladder (D-019), one-tap sign-up (D-020), Insiders from X (D-021).
- Expo app scaffolded in `mobile/`: five native tabs (Today, Games, Alerts, Insiders, Analyst), theme wired to shared tokens, iPhone only, bundle ID set. Typecheck, lint and iOS bundle pass.

- 2026-11-21 owner direction applied: headline "Bet Smarter, Not Harder"; Title Case labels (app + website visible labels, shared `titleCase()` with tests); sports-first personalization; alerts on from the start; "The Analyst"; Pro direction; Manrope in the app (5 weights); black rank badges (app tokens + website). Website: 1,040 tests pass, build passes, lint unchanged. App: typecheck, lint, iOS bundle pass. Decisions D-027 to D-033.

## In progress

- **Overnight Dec 23 (branch `claude/exciting-euler-w6d8uw`, waiting for the owner's go):** faster streaming Analyst (D-134), fewer steps from a pass to the app (D-135), shared links that let friends in (D-136), all 10 avatars visible in Pick Your Look, and a plan for the screenshot share prompt (`proposals/2026-12-23-screenshot-share.md`, needs a new build). Everything ships with one command once approved: `scripts/ops/ship-2026-12-23.sh` (both migrations, the owner's test link, gemini-chat, merge, app update).
- **Invite only (D-131 to D-133), Dec 23:** passes, the waitlist with its hidden 24-hour door, You're In, Send 5 Passes, Pick Your Look (a photo or one of 10 sports avatars), the link page `mgp-analytics.com/i/<code>`, its iMessage preview card, and the admin panel's Invites numbers (the A/B of the two messages). Ships by over-the-air update and the website; the database migration `20261223060000_invite_passes.sql` needs the owner's go-ahead to apply. Next app build: a contacts list and the Messages compose sheet (expo-contacts, expo-sms). App Review signs in from the waitlist's "Already a member? Sign In" with the review account.
- Men's college basketball (D-116), built and **off** until the owner says go, on `claude/ncaab-groundwork`: ESPN history with lines since 2012-13 (82,527 games), every NCAA tournament game since 1985 with seeds (lines since 2013), the one-line engine with seed matchups and coaches' tournament records, and two switches named `ENABLE_NCAAB` (the workflow and `app-feed`; `RUNBOOK.md`). The app now takes its sport list from the feed, so nothing changes on screen until it's on. Research: `research/ncaab-data.md`.
- Supabase client and sign-in in the app.
- X posts as a free Takes source (picks in Takes, market notes next to Betting Splits) through `ingest-x-takes`. No paid X API. In progress on `grokbot/x-takes-ingest`. Jerry merges.

## Next

1. Splits parser fix deployed Nov 23 (`sync-betting-splits` v12; Claude now deploys with the owner's token, D-054). Confirmed Nov 23 22:00 UTC: first successful run since Nov 2 (934 records; NFL 88, college football 250, NBA 60, college basketball 20 rows). College basketball stays thin until `sync-ncaab-games` stores every Division I game. Health check probes split freshness directly.
2. NBA and college basketball splits: built and tested (D-056), go live with the same deploy. College basketball covers only the ranked games `ncaab_games` stores until `sync-ncaab-games` keeps every Division I game. MLB when DraftKings lists it in spring.
3. Splits-first mockups done with real data (canvas page "Splits First · Pulse"): Today rows with bets and money, a Pulse tab (Betting Splits, Takes, Trends, Team Records; D-067, D-068) replacing Insiders, approved with Insiders inside it (D-059), and a game page that opens on Betting Splits then Trends. Proposal pending owner review (D-055, `proposals/2026-11-23-pulse.md`). Leaders view (ATS and over/under tables) added after the owner's college football example (D-057); needs a one-time CollegeFootballData backfill of Weeks 0 to 3.
4. Backend for trends: ATS and over/under from results plus closing lines (football and MLB first), `odds_history` ID fix for basketball, injuries for NFL, college football and MLB, The Analyst game_id support.
5. Build the game page in the app by Nov 27/28.

## Open decisions (owner, later)

- Website: move the remaining amber (ranked game card outlines, "View All Odds" buttons) to neutral too? (D-033)

- X API spend for in-app insider posts: on hold by owner (D-023).
- Game-first proposal aligned (D-035 to D-038). Mockups for owner review: https://claude.ai/artifact/7ZWWFemMUESwBoLiFsEk3i (game page top, sections, dark; welcome; what do you bet on; Today with first-launch arrow). Mockups revised Nov 21 with team logos, sportsbook-standard odds and no trailing periods (D-039 to D-041). Nov 21 (later): owner found the look generic; three directions (A Scoreboard, B Terminal, C Editorial) and three matching landing heroes added to the canvas; ranks now plain "#12" text in mockups and on the website (D-042 to D-044). Landing decided (C Game Tickets; B for ads). Round 2 directions D, E, F on the canvas (D-045, D-046). Direction G, Night Game, built from the owner's Sleeper and ESPN references, with live header-font and accent tweaks (D-047). Nov 23: owner liked G's clarity but found it too close to Sleeper; Direction H, MGP's own look (serif headers, game tickets, neutral night and day modes, pulsing MGP green), added to the canvas (D-048). Nov 23 (later): owner sent an events app and Instagram as references and moved the editorial serif to ads; Direction I, Night List (true black, one sans, list rows, beating pulse for moved lines), added to the canvas (D-049). Owner picked I (D-050): tokens now carry I (true black and white, MGP green, Geist in the app, serif for marketing only); app typecheck, lint and iOS bundle pass. Stories mocked on the canvas (D-051), then parked for v1 (D-052): circles open the game page, the game page gets a plain Share button with tap counts, and the owner tests line-move posts on social first. Next: build the full game page by Nov 27/28.
- Odds sources: football and MLB are DraftKings only; faster alerts or more books need a paid feed (D-034).

- Faster odds polling plan for real-time line-move alerts (cost quote coming).
- Data licensing review before any paywall (see `APP_STORE_COMPLIANCE.md`).
