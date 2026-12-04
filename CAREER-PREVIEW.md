# bitballerz v0.45 career preview

This branch adds a real server-authoritative career prototype alongside the v44 exhibition preview. Production v0.43 and the original account, profile, kit and artwork files are unchanged. The career API intentionally refuses production hosts. Open `/career-preview.html` on the authenticated Netlify deploy preview and create or restore a **preview** club using the existing preview account flow. Preview accounts and career state are not production accounts. Do not share a preview with untrusted users; database preview branches may include production data if a project later has a production database.

## Rules (proposed, to calibrate)
- Start: 500.000 Elo, zero gold, 18 fictional players, 11 legal 4-3-3 starters, approximate starter OVR 42-48. Seven divisions: 500, 650, 800, 1000, 1200, 1400, 1600 Elo entry thresholds. Lower three divisions use deterministic fictional NPC clubs; four higher divisions use the 92-club catalogue. Opponents are NPCs, not other human accounts.
- Slot duration 180 seconds; UTC day 480 slots. Career starts at the next slot boundary. The existing V38 engine calculates results; the result is never selected using Elo or a client-provided score. Gold W/D/L: 100/50/20. Elo K=0.25 with 400-point expected-score scale, stored as integer thousandths, floor 500. Opponent Elo is derived from the division and opponent strength and locked into the fixture.
- The 10-minute shop has one diamond, three legendary, six rare players. Fixed Buy Now prices: rare 30,000-65,000; legendary 160,000-260,000; diamond 1,400,000 upwards depending on OVR. The base pack costs 6,000 gold; two base cards and a guaranteed hit: 92% rare, 7.5% legendary, 0.5% diamond. Purchases are duplicate-protected. An exhausted tier causes a no-charge error; probabilities are not calibrated for a nearly complete collection. Choose eleven distinct owned players; exact role or broad bench group only. A changed XI takes effect at the next unstarted fixture; no mid-match substitutions.

## Persistence and security
- `netlify/database/migrations/20261203204500_career.sql` creates independent career, fixture ledger and command receipt tables. `@netlify/database` provides a branch-aware PostgreSQL pool. Its presence triggers Netlify database provisioning where available; active databases and preview branches can consume plan credits. No paid-plan upgrade is included. The existing account service remains unchanged and validates the session server-side. Preview API uses only the isolated preview account store. The account UUID is obtained from the authenticated session, never from a body parameter.
- Every career operation uses a row lock and one database transaction. The unique `(account_id, slot)` key protects reward settlement, while unique `(account_id, command_id)` protects repeated purchase and lineup commands. Gold, Elo, lineup, ownership, result and receipt are committed together. Failed commands roll back. The current fixture contains the full ordered XI, seed, slot, rule/engine version, opponent rating and team identities. The ledger saves the exact recipe with the final score and reward. Server time governs settlement, not device time. All API responses are private/no-store.
- Offline catch-up is lazy and exact: every completed slot after career creation is processed in order on return, up to six per request and a soft 12-second simulation budget. The browser automatically requests subsequent batches. No completed slots are discarded. No continuous background worker is enabled; a long absence may take many batches to catch up. The 480-slot test uses a deterministic stub result to exercise the ledger, not 480 real simulations. Real engine replay is separately tested. A scheduled worker, efficient fixture storage and throughput/cost testing are required before public scale. Per-user 480 actual simulations a day is compute-intensive; do not claim live scheduling or unlimited scalability.
- `career-preview.html` shows the actual saved gold/Elo, current seeded match, original guide recoloured by possession, squad collection, division thresholds, shop and packs. The original website and exhibition preview are accessible separately.

## Validation
Run `npm test` (Node >=22). `tests/career.test.mjs` tests the pure rules and handler with a serialized in-memory transaction repository; it is not a live PostgreSQL test. The original preview tests are also retained. Use a Netlify deploy preview to verify the hosted migration, database, browser rendering, multi-device persistence and account separation. The V38 engine is unchanged; 1,645 catalogue player attributes and the fictional starter/NPC ratings remain provisional. Exact 27/8/65 benchmark and cross-division balance are not yet achieved/verified.

Before release, run real database and browser integration tests, benchmark lower-tier gameplay and promotion times, add background scheduling or formally approve on-return settlement, and review data/likeness licensing. No production merge or migration is authorised by this preview.

## v0.47 starter journey, rewards and statistics

New careers begin with a deliberately weak approximately 15 OVR fictional XI. The introductory player attributes are scaled down, and fictional opponent tiers have progressively higher reference ratings (55, 58, 60). The original V38 match engine remains unchanged. A deterministic 32-match untreated-XI sample on 2026-12-04 produced 0 wins, 3 draws, 29 losses (90.625% losses); the intended approximately 96% loss rate is a tuning target, not a guaranteed result.

One-time welcome claim grants 10 free three-player packs. The first eleven secondary welcome card slots cover the formation roles, preserving rarity roll probabilities: each secondary slot is 85% base / 15% rare; guaranteed slot 92% rare, 7.5% legendary, 0.5% diamond. Once opened, save a valid XI (or use the optional best-XI picker). All future fixtures use that saved XI until changed, while a kicked-off match keeps its frozen roster. The shop and regular gold rewards remain as in v0.45.

| Tier | Qualifying matches | Wins | Minimum XI OVR | New starters |
|---|---:|---:|---:|---:|
| National League 3 | 18 | 3 | 40 | 3 |
| National League 2 | 18 | 4 | 52 | 5 |
| National League 1 | 18 | 5 | 62 | 7 |

Qualification checks the frozen match lineup, so watching or collecting cards without selecting an improved squad cannot advance the journey. Only actual engine wins count. Once the starter journey is complete, ordinary fractional Elo resumes. A full test with seeded welcome-pack draws (seed 2177), best-XI selection and promotion-reward claims reached League Two in 54 matches (162 minutes of fixture time; less than one additional three-minute wait for first kickoff). That run produced 32 wins, 6 draws and 16 losses. This is one successful test path, not a universal guarantee across random packs, lineups and fixture seeds. Existing preview careers preserve their starter rosters and recorded results; new career weakness applies to new careers only.

Promotion bonuses (gold/packs): NL2 1,500/1, NL1 3,000/2, League Two 6,000/3, League One 10,000/2, Championship 20,000/3, Premier League 50,000/5. Each is claimable once, in the separate Rewards screen, with a promotion dialog on detection. Welcome and win milestones are also claimable. The Stats page reports actual V38 match/player statistics including appearances, goals, assists, shooting, passing, defending, xG, saves and clean sheets. Detailed stats are collected from v0.47 onward; old career totals remain intact. Preview only; no production account changes.

Local checks: 26 automated tests passed, including real-engine replay and player statistics, welcome-pack role coverage, no idle-only promotion, promotion rewards and claims, and fixture settlement and purchase idempotency. Hosted authenticated browser verification is still needed.

## v0.48 unified progression and player calibration

The original V38 match engine, current account API, immutable fixture snapshots, 3-minute slots, gold rewards (100/50/20) and 10-minute fixed-price shop are unchanged. Existing owned IDs, starter rosters and historical records are preserved. A preview career that previously received strong welcome cards keeps them. Future matches and purchases use the revised catalogue and rules; completed or kicked-off fixtures keep their frozen starting attributes and Elo adjustment parameters.

Beginner packs are distinct from the standard pack. Each contains two base recruitment cards in the indicated range and a third upgrade card. The first eleven welcome secondary-card positions provide formation coverage, with a +2 OVR fallback for a depleted positional pool. Promotion and win rewards carry their original pack type into the free pack queue. All cards have fixed IDs/OVR; the engine receives the exact underlying attributes, not an invented match outcome.

| Pack | Cost (gold) | Base pool | Typical upgrade card floor | Hit rare | Hit legendary | Hit diamond |
|---|---:|---|---:|---:|---:|---:|
| Welcome (10 free) | 0 | 50-57 | 54 | 1.70% | 0.25% | 0.05% |
| NL3 recruitment | 900 | 50-57 | 54 | 1.70% | 0.25% | 0.05% |
| NL2 recruitment | 1,500 | 61-66 | 64 | 3.40% | 0.50% | 0.10% |
| NL1 recruitment | 2,400 | 65-70 | 68 | 6.00% | 0.80% | 0.20% |
| Standard (League Two onward) | 6,000 | 50-76 or rare | 77+ | 92.00% | 7.50% | 0.50% |

The beginner upgrade card is usually another blue base player (98%, 96%, 93% respectively), not a guaranteed orange. This is a deliberate balancing change to the earlier starter reward. Standard pack secondary slots retain the 15% orange chance each. Exhausted pools can reject an opening without spending gold; odds are not certified for a near-complete collection.

Each starter promotion now requires 16 qualifying three-minute fixtures, actual wins (3/4/4), frozen XI OVR (52/57/60) and at least 3/5/7 catalogue signings in the XI. The minimum fixture time to League Two is 144 minutes; decisions and initial kickoff may add time. Above League Two, promotion requires both fractional Elo (1200/1400/1600) and XI quality (65/71/77), with strength-based opponent Elo and nearby opponents within the current division. New upper-division fixtures use K=0.75; previously frozen fixtures retain K=0.25. The Elo move is still computed from real simulated results, not chosen from OVR. Match rewards, promotion bonuses and claim-once behavior are preserved. No universal three-hour guarantee is asserted.

Catalogue audit: 508 unique name-and-club matches against the unofficial 11 October 2026 research dataset; 11 original Mersey benchmark players stay locked, leaving 497 reference-informed draft records. 251 OVRs were adjusted using bounded independent game-rating corrections; qualitative relative skill bands inform profile-based attributes, without copying exact source rating arrays. The other 1,148 records are provisional. Preferred and secondary positions are separated from assigned game slots; previous slot eligibility is retained to protect saved squads. Global best-XI assignment handles cross-group alternate positions without duplicating a player. Card details now expose attributes, position eligibility and earned performance. Source: https://github.com/mattabelhom/fc-27-players-dataset (blob 09b215b6867338a48da105ea8a10a7ff85661f92). This is a research cross-check, not a licensed or empirically verified football database. Review permissions and likeness issues before commercial use. The previous spreadsheet snapshot has not been updated to these new values.

Run `npm test` and `node benchmark-v48.mjs 2177 real`. The latter uses V38 outcomes; `stub` mode deliberately uses wins to isolate recruitment and bookkeeping. 100 fixed-seed stub trials reached League Two after 48-49 fixtures with 55-59 OVR best welcome XIs. These are not actual win-rate tests. Hosted mobile rendering, authenticated database integration, exact 96% untouched loss target, full player validation, long-term economy calibration and continuous background scheduling remain outstanding.

## v0.49 recruitment ladder

All matches still run on the seeded V38 engine, in 180-second slots. A new, unreinforced starting XI initially plays assessment fixtures against stronger first teams. Put a signing in the saved XI to enter the regular National League 3 fixtures from the next available kick-off. Opening a pack alone does not change the scheduled XI. An in-progress fixture keeps its original recipe.

The ten welcome packs still guarantee role coverage across the first eleven secondary slots wherever the unowned positional pool allows it. A welcome card has a 0.25% legendary or 0.05% diamond chance in the featured slot. Ordinary welcome cards remain in the starter range. The home screen links to the next action and the league screen shows the specific OVR and match requirements.

| Current league | Paid pack | Base OVR | Featured rare / legendary / diamond odds | Promotion requirements |
|---|---:|---:|---:|---|
| National League 3 | 900 | 50–57 | 1.70% / 0.25% / 0.05% | 52 OVR, 3 signings, 15 qualifying fixtures, 3 wins |
| National League 2 | 1,500 | 61–66 | 3.40% / 0.50% / 0.10% | 58 OVR, 5 signings, 15 qualifying fixtures, 3 wins |
| National League 1 | 2,400 | 65–70 | 6.00% / 0.80% / 0.20% | 62 OVR, 7 signings, 15 qualifying fixtures, 4 wins |
| League Two | 3,600 | 68–73 | 16.65% / 1.10% / 0.25% | 68 OVR, 1,200 Elo |
| League One | 5,200 | 71–76 | 37.65% / 2.00% / 0.35% | 73 OVR, 1,400 Elo |
| Championship | 7,500 | 73–76 | 94.55% / 5.00% / 0.45% | 78 OVR, 1,600 Elo |
| Premier League | 6,000 | 50–76 or rare | 92.00% / 7.50% / 0.50% | Top division |

Featured rare pools are capped at 79 OVR in League Two and 81 in League One. Recruitment packs target upgrades for the weakest eligible positions. The Premier League has the broader standard pack for collecting. Depleted rarity pools fall back to lower tiers. A paid pack with too few eligible players leaves gold untouched. A free pack in that situation can be redeemed for its gold value. Existing rewards and queued free packs retain their recorded tiers.

Upper-division opponents are seeded from the eight nearest clubs by strength-based Elo, derived from their current starting players' ratings. New upper-division fixtures use K=1.5. Their results still come from the individual player attributes and the match engine. Existing fixture recipes retain their teams, seed, stats and Elo parameters.

The catalogue has 1,515 reference-informed drafts, 11 locked original benchmark players and 130 provisional players. The expanded matching used the editorial workbook and the 12 September 2026 [FC 27 ratings snapshot](https://github.com/LakshmiKanth11/EA_FC_ANALYSIS/tree/c0b2542), using exact normalized name and club, or a globally unique full-name match where the snapshot has a different club. Ratings and attributes are bounded game estimates. Stable IDs and NPC starting slots are preserved. New user selections use the updated role eligibility. Previously saved positions may continue until replaced.

Run `npm test` and `npm run build` for the regression suite. `node scripts/benchmark-career.mjs real 54 5100 66` tests active starter careers using actual V38 matches. `untouched` and `profiles` measure real matches for untouched squads and upper-division XIs. `economy` and `passive` exercise the same server-side rules over longer journeys using explicitly modelled match scores. Hosted database integration and unattended settlement are still separate from these local checks.

## v0.50 targeted recruitment and actionable squad feedback

Recruitment packs (NL3 through Championship) now support an optional automatic, goalkeeper, defence, midfield or attack focus. Within the already-rolled rarity and OVR pool, a focus prioritises improvements in the requested area, falling back to other eligible upgrades. It does not guarantee a role, change prices or alter rarity probabilities. Welcome and standard collection packs retain their existing selection rules. The featured card is now included in the projected XI while choosing both remaining recruitment cards.

Each successful pack records the best legal XI rating before and after opening, its potential OVR gain and the number of new cards in that XI. These are ownership-based comparisons, not predicted win probabilities; the manager still has to save a lineup. The next-action button recommends selecting available upgrades, recruiting or saving gold according to the current division's squad requirement. Pack requests from the updated UI include the displayed type and price: a stale quote is rejected before drawing cards or spending gold, while existing command IDs remain idempotent. No changes to the catalogue, engine, promotion thresholds, existing account store, historical fixtures or pack odds.

## v0.51 readability update
The career and exhibition previews retain the locally bundled Anton typeface, with 16px minimum UI text, 18px default text, larger headlines, numeric values and 48px minimum button height. All screens allow vertical scrolling instead of shrinking text or clipping controls. Long names wrap; the player-stat list uses labelled cards rather than tiny columns. Narrow screens reflow navigation and cards. Tiny on-pitch labels are disabled only in these previews; the current ball carrier and position appear in a readable strip beneath the pitch. The renderer's default labels remain unchanged for other integrations. No simulation, economy, catalogue, account or database rules changed. Mobile visual verification remains required.

## v0.52 normal bold sans-serif typography
Replaced Anton and heavy outlined letters across the club setup, club/profile screens, badge gallery, exhibition and career preview with the native system sans-serif stack. Body text uses medium/semibold weight, controls use bold, and headings/ratings use extra-bold. No font download is required. Kept the readable minimum 16px font sizes and responsive wrapping for normal-width lettering. Updated the versioned cache and removed the obsolete font from the precache; original font files remain archived. Game systems, account API, match engine, catalogue and database schema are unchanged. This change is preview-only and requires mobile visual verification.

## v0.53 expanded match and career entry
The preview club home links directly to the account career. Tapping the pitch moves the existing live match canvas into a full-viewport dialog, without resetting the clock, fixture or simulation. Native device fullscreen is optional when supported; the viewport dialog remains available when the browser declines native fullscreen. Match stats remain accessible. The preview account navigation and cache version are consistent. No changes to tactical settings or gameplay. Hosted authenticated mobile and fullscreen verification are still required.

## v0.54 persistent manager instructions
The server validates and records Attacking, Balanced and Defensive with a separate pressing toggle. Explicit manager choices persist to future fixtures, including offline settlement. Commands are bound to the server's current fixture, and scheduled at its next simulation tick. A very late instruction is saved for the next fixture. The management recipe is versioned, server-authoritative and stored with the fixture ledger; both playback and settlement use the same replay adapter. Untouched fixtures keep original V38 automatic match behaviour. Pressing uses a separate home-team mentality profile with +3 press willingness, +3m depth and 8% reduced forward support, rather than arbitrary OVR boosts or scripted results. Pressing and manual style are not yet calibrated across large career benchmarks. No balance, reward, catalogue or account changes.

## v0.55 cohesive career interface
Completed preview accounts open directly into the career; the Club link keeps all existing settings, friends, profile and three kit models accessible. The live pitch expands with the same canvas and manager controls. Attack / Balanced / Defend and high-press toggle save through the authoritative command API. A goal overlay uses real engine goal events and ignores historical catch-up events. A full-time card displays the most recent settled score, earned gold and Elo. The starting-XI editor is a selectable 4-3-3 pitch with legal bench replacements and explicit save, best-XI selection and a searchable, position/rarity-filtered collection. Pack reveals remain immediate, and the last reveal remains visible during other commands. The league page includes recent form and existing promotion requirements. New fixtures use the saved badge-derived kit colours; active and historical fixtures retain their frozen paint. The UI uses bold native sans-serif and dark neutral surfaces. Build runs the Node regression suite before packaging. The seven-day engaged progression target is a design target, not a measured guarantee; further long-duration calibration and authenticated browser/mobile QA remain outstanding.

## v0.56 career preview

Career and Exhibition share the black interface, shirt silhouettes and stable greyscale player portraits. Player names carry the rarity colour. The career profile is reachable from the formation, bench options, collection, pack reveal, shop, match lineups and player stats. It shows the engine attributes and real settled results, including up to five per-player performances, backfilled where the previous fixture ledger contains individual stats. Earlier career totals remain available. Three formations share the engine's role definitions. A committed lineup has a revision so that a device with an old draft cannot overwrite a newer save.

### Seasons

The first three divisions each require 18 qualifying matches. Gold, owned players, lineups, kits, account records and historical fixture recipes carry forward. The first fixture after promotion to League Two starts a 480-match season of three-minute slots. An established upper-division career starts its first season in its existing division. Its first already-frozen fixture keeps its original recipe and payout.

Promotion uses the mean strength of the last 40 XIs. Each XI uses 80% OVR and 20% of the actual engine attributes most relevant to the position. The season must earn at least 34% of available match points. Actual points, improvement from the opening XI, Elo relative to the division and change in Elo adjust the opportunity inside the strength band. Promotion probability is capped at 95%. League One and higher can relegate with fewer than 26% of available points and Elo more than 30 below the division's reference value. Division assignment and Elo are independent once the first full season starts.

| Division | Minimum, 25% | Improved, 45% | Strong, 70% | Dominant, 90% |
| --- | ---: | ---: | ---: | ---: |
| League Two | 70 | 73 | 75 | 78 |
| League One | 76 | 79 | 81 | 84 |
| Championship | 83 | 85 | 87 | 88 |

The fixture that closes a season records the roll, probability, season number, frozen strength and result in the fixture ledger. The account lock commits the decision and any reward together. The roll uses a private persistent career key, the season number, the closing slot and the division. A repeat request returns the settled state. Re-promotion to a previous division still gives one lifetime reward for that division.

For a fixed chance `p`, the expected wait is `1/p` seasons and promotion within `n` seasons is `1-(1-p)^n`. With different probabilities each season, the cumulative probability is `1-product(1-p[i])` and the expected wait is the sum of the probabilities of still waiting at the start of each season. For example, a squad moving through 0%, 25%, 45% and 70% has an 87.63% cumulative promotion chance by season four. If it then stays at 70%, the expected wait is 3.34 seasons, the median is three seasons and the 90th percentile is five. A squad permanently below the threshold waits indefinitely.

| Fixed chance | Mean wait | Median | 90th percentile | Promoted by season four |
| ---: | ---: | ---: | ---: | ---: |
| 25% | 4.00 | 3 | 9 | 68.36% |
| 45% | 2.22 | 2 | 4 | 90.85% |
| 70% | 1.43 | 1 | 2 | 99.19% |
| 90% | 1.11 | 1 | 1 | 99.99% |

### Gold and packs

Amounts below apply to new fixtures. An established fixture keeps the payout frozen when it was scheduled, and older fixtures without a payout in the recipe use their original schedule. The shop rotates an 88-OVR diamond for 80,000 gold plus a higher-rated diamond at a premium.

| Division | Win / draw / loss gold | Paid pack |
| --- | ---: | ---: |
| National League 3 | 100 / 50 / 20 | 900 |
| National League 2 | 130 / 64 / 25 | 1,500 |
| National League 1 | 188 / 90 / 32 | 2,400 |
| League Two | 250 / 125 / 50 | 2,800 |
| League One | 275 / 138 / 55 | 3,200 |
| Championship | 300 / 150 / 60 | 3,500 |
| Premier League | 325 / 163 / 65 | 3,800 |

Hourly gold equals `20 × (win% × win payout + draw% × draw payout + loss% × loss payout)`. The V38 League Two cohorts, each of 60 fixtures, produced an estimated 3,200–3,467 gold per hour using the new payouts, or 1.14–1.24 packs per hour. Income and packs vary with results. Season promotion bonuses from League Two onwards are 4,000, 6,500 and 9,000 gold and two, three and three packs respectively.

With full pools, slots 1 and 2 are Base in all except the Premier League pack. In the Premier League they each have 85% Base and 15% Rare. Slot 3 probabilities follow. For Welcome through Championship, Base is present in every pack, while Rare, Legendary and Diamond occur with the featured-slot probabilities. The Premier League per-pack probabilities are 97.75% Base, 89.885% Rare, 10.8% Legendary and 3.2% Diamond. The game calculates odds for the actual unowned pools, including conditional rare/base fallbacks. Each pack grants three unique players. Exhausted paid pools leave gold intact and exhausted free packs exchange for gold.

| Pack | Slot 3 Base / Rare / Legendary / Diamond | Expected Rare / Legendary / Diamond per 24 | Mean packs to first Legendary / Diamond |
| --- | --- | --- | --- |
| Welcome | 98 / 1.7 / 0.25 / 0.05% | 0.41 / 0.06 / 0.01 | 400 / 2,000 |
| National League 3 | 91.5 / 7.4 / 0.98 / 0.12% | 1.78 / 0.24 / 0.03 | 102.04 / 833.33 |
| National League 2 | 88 / 10.1 / 1.7 / 0.2% | 2.42 / 0.41 / 0.05 | 58.82 / 500 |
| National League 1 | 83 / 14.2 / 2.45 / 0.35% | 3.41 / 0.59 / 0.08 | 40.82 / 285.71 |
| League Two | 73 / 22.5 / 3.8 / 0.7% | 5.40 / 0.91 / 0.17 | 26.32 / 142.86 |
| League One | 52 / 41.2 / 5.5 / 1.3% | 9.89 / 1.32 / 0.31 | 18.18 / 76.92 |
| Championship | 0 / 90 / 8 / 2% | 21.60 / 1.92 / 0.48 | 12.50 / 50 |
| Premier League | 0 / 86 / 10.8 / 3.2% | 27.84 / 2.59 / 0.77 | 9.26 / 31.25 |

The Welcome calculation illustrates the odds per opening, with ten openings available. At one paid pack per hour, the mean packs column also gives hours of earnings. A League Two manager opening 24 packs has about a 60.6% chance of at least one Legendary and a 15.5% chance of at least one Diamond, before pool depletion. Actual chances across divisions use each pack's probability in the cumulative formula above.

### Catalogue and environment

The 92 clubs and 1,656 fictional players retain their IDs, fixed OVRs and rarity boundaries. First-party references refined three previously provisional roles and the related game estimates. Ben Whyte uses right-back and centre-back eligibility. Emi Buentía uses attacking midfield. Chema Antrés uses defensive and central midfield. Previously saved legal assignments using the former role data can finish and stay saved until replaced. Individual game ratings remain estimates except the established simulator benchmark values. Role sources: [Arsenal](https://www.arsenal.com/news/team-news-havertz-and-kepa-to-start-at-wembley-alEYl3w9v5t2), [England Football](https://www.englandfootball.com/england/mens-senior-team/squad/ben-white), [Aston Villa](https://next.avfc.co.uk/teams/mens/emilianobuendia), [Brighton](https://www.brightonandhovealbion.com/media-article/mft-lowdown-chema-andres-interview-september-2026).

The preview settles every due offline slot deterministically when the career next syncs. It uses the controls saved for each fixture and prevents late commands from changing earlier offline results. Preview settlement starts on sync because Netlify runs scheduled functions on published deployments. The preview is team-protected. [Netlify scheduled functions](https://docs.netlify.com/build/functions/scheduled-functions/).

### Run the checks

```sh
npm test
npm run build
node scripts/audit-catalogue.mjs
node scripts/benchmark-career.mjs untouched 80 6100 5
node scripts/benchmark-career.mjs real 28 5100 78
node scripts/benchmark-career.mjs profiles 480 5200
node scripts/benchmark-career.mjs tactics 16 7200
node scripts/benchmark-career.mjs economy 48 5310 14400
node scripts/benchmark-career.mjs regular 36 6600 14400
node scripts/benchmark-career.mjs saver 30 5810 14400
node scripts/benchmark-career.mjs passive 30 6310 14400
python3 tests/browser-career.py
python3 tests/browser.py
python3 tests/browser-preview.py
```

The first four benchmark modes listed use genuine V38 matches. The long careers use real server progression, prices, pack selection and command logic with results sampled from cohort rates. Their timings describe the modelled policies. The full catalogue audit exercises every footballer in a genuine engine fixture. Browser tests use the real account and career route handlers with local test storage.

### Results

The untouched XI lost 385 of 400 genuine V38 fixtures, with 14 draws and one win. All 28 actively managed starts reached League Two in genuine fixtures. Median time was 171 minutes, with a mean of 173 minutes, a 10th percentile of 168 minutes and a 90th percentile of 180 minutes. Welcome-pack XIs ranged from 56 to 59 OVR in those runs. The paired tactics check used 16 base fixtures and 96 replays with tactics. Auto won seven fixtures. Attack, Balanced and Defend won five, six and four. With pressing they won ten, four and eight respectively. The paired scores show that pressing and mentality change play in the engine. The sample is too small to rank tactics across all squads or opponents.

The 30-day career model used 48 intensive careers with management after every eligible match, 36 regular careers with four upper-division sessions per day, 30 saving careers and 30 untouched careers. The model samples actual V38 cohort rates and still settles through the same career code. In the intensive group, 36/48 reached League One after one season, 45/48 within two and all within three. For the regular group, 20/36 reached League One after one season, 31/36 within two, 35/36 within three, and 36/36 within five. Regular managers who reached the Premier League took a median of 11 days from League Two, with a 7-day 10th percentile and a 22-day 90th percentile. Two stayed in the Championship through day 30. Intensive managers took a median of 4.5 days from League Two, with a 3-day 10th percentile and a 7-day 90th percentile. All 30 untouched teams stayed in the starter division.

| Day from club creation | Regular median recruits | Regular median XI OVR | Regular in Premier League | Intensive in Premier League |
| ---: | ---: | ---: | ---: | ---: |
| 1 | 69 | 74 | 0 / 36 | 0 / 48 |
| 3 | 96 | 78 | 0 / 36 | 0 / 48 |
| 7 | 153 | 82 | 1 / 36 | 41 / 48 |
| 14 | 243 | 84 | 22 / 36 | 48 / 48 |
| 30 | 311 | 86 | 34 / 36 | 48 / 48 |

The first 80,000 gold was attainable in a median of 21.8 hours for savers, with 10th and 90th percentiles of 20.6 and 23.0 hours. The regular group reached it in a median of 24.3 hours, with 10th and 90th percentiles of 22.3 and 25.8 hours. Its median unspent gold at day 30 was 2.13 million under the model policy, which limits management to one paid action in each session. Balances in that policy measure savings under limited spending, independent of the affordability calculations.

The final catalogue audit recorded 189 matches across 92 clubs and 1,656 different players, with every player assigned a legal position. The regression suite passed 65 tests. Chromium covered career and Exhibition at 320, 390 and 1,440 pixels and covered club creation, kit options, account recovery and settings at mobile and desktop widths. A local PostgreSQL integration run also passed the existing migration, saved-player history backfill, match settlement and idempotent reward receipt.

## v0.57 career preview

The new home shows spendable gold, claimable match earnings, Manager Elo, a live match and friends. Manage Game links to the squad, tactics and collection. Rewards & Packs collects daily and career rewards. Leaderboards use saved results and actual accepted friends. Daily Store offers one shared rotation for each UTC day in the career preview.

Settled matches add gold that a manager can claim in one tap. Saved balances carry forward. Every seventh daily claim grants a free pack. Other daily claims grant 150 gold. The public Elo scale starts at 100 and has one-time milestones at 500, 900, 2,000, 3,500 and 5,689. Historic peaks qualify for missed milestones. Promotion continues to use the season rules described in v0.56. Local database tests covered concurrent gold claims, a background settlement racing a signed-in device, and saved rankings. The background worker reuses the signed-in settlement code and its fixture ledger. Netlify only runs schedules automatically on the published deploy. The protected preview still settles elapsed fixtures on reconnect. A hosted authenticated playthrough is pending.

The regression suite passed 70 tests. Local Chromium covered 320, 390 and 1,440 pixel layouts, restored saved careers in a second session, and exercised friend requests, blocking and standings with two distinct accounts. The catalogue audit again ran 189 genuine fixtures with all 92 clubs and 1,656 players. Provisional player ratings are labelled in profiles. The 480-fixture Mersey benchmark produced 107 Mersey wins, 72 draws and 301 Madrid wins (22.3% / 15.0% / 62.7%). The approved 27% / 8% / 65% distribution remains unmet on this sample. The engine version and the starter assessment used for the v0.56 96.25% loss sample carry forward.

All 24 managed V57 starts reached League Two in genuine V38 fixtures. The median was 171 minutes, the mean was 174 minutes, and the 10th to 90th percentile spanned 168 to 184 minutes. Best welcome-pack XIs ranged from 56 to 59 OVR.

To run the career browser regression in WebKit, set `BITBALLERZ_TEST_ENGINE=webkit` and supply a local TLS certificate and key through `BITBALLERZ_TEST_TLS_CERT` and `BITBALLERZ_TEST_TLS_KEY`. The test server uses HTTPS so it can exercise the real Secure session cookie. Run `python3 tests/browser-career.py` after building the game.

The 90-day model uses the server's actual settlement, rewards, promotion and pack code with match scores sampled from measured engine cohorts. Of 32 regular careers, 20 reached League One within one day of League Two, 28 within two days and 31 within four. Of 20 saving careers, 7 reached it within one day, 13 within two and 17 within four. The first 80,000 gold towards a Diamond took a median of 24.15 hours for regular managers (10th to 90th percentile 22.05 to 25.43) and 21.67 hours for savers (20.42 to 23.00). This measure includes match earnings available to claim. All 24 untouched careers stayed in the starter division. None of the regular cohort reached 5,689 Elo during the 90-day run.

| Day from club creation | Regular median recruits | Regular median XI OVR | Regular ever in Premier League |
| ---: | ---: | ---: | ---: |
| 1 | 51 | 74 | 0 / 32 |
| 3 | 84 | 78 | 0 / 32 |
| 7 | 147.5 | 82 | 2 / 32 |
| 14 | 238.5 | 84 | 19 / 32 |
| 30 | 321.5 | 86 | 29 / 32 |
| 90 | 349 | 87 | 32 / 32 |

## v0.58 promotion pacing

For seasons starting under these rules, League One and Championship promotion checks apply a pacing factor to the existing squad and results assessment. Minimum squad strength and results still determine eligibility. The factor rises with the club's season number, which starts at League Two and carries forward across promotions and relegations. Ongoing v0.57 seasons finish using their saved rules. Neither the fixture clock nor the match engine participates in the pacing adjustment.

| Promotion from | Minimum squad strength | Early factor | Factor rises between seasons | Maximum factor |
| --- | ---: | ---: | ---: | ---: |
| League Two | 70 | 1.00 | | 1.00 |
| League One | 76 | 0.03 | 7 to 17 | 0.36 |
| Championship | 83 | 0.015 | 29 to 57 | 0.25 |

For an eligible squad, the server multiplies the existing promotion assessment by the factor and records one roll against the resulting percentage. A stronger eligible squad can go up early. The fixture ledger retains the rules version and final decision. Existing accounts, progress, paid and free packs, kits and earlier ledger entries require no migration.

Local verification passed 71 automated tests, including legacy season odds, replay, relegation recovery and one-time rewards. Chromium passed the career and account recovery flows at 320, 390 and 1,440 pixels and verified the standings with two test accounts. A hosted account playthrough still requires Netlify team access.

A local PostgreSQL replay settled a genuine final fixture for a saved club under its legacy rules, then started the paced season. It preserved the previously settled fixture, gold, ownership, lineup and an already claimed promotion reward. A second sync recorded zero additional results.

The 90-day forecast uses measured V38 match cohorts and the actual server's season, recruitment and economy rules. Regular managers play four sessions per day after reaching League Two. Dates are measured from club creation except for the League One row.

| Promotion | 10th percentile | Median | 90th percentile | Regular careers in target window |
| --- | ---: | ---: | ---: | ---: |
| League One, after League Two | 1 day | 1 day | 2 days | 63 / 64 in 1 to 4 days |
| Championship | 8.1 days | 12.1 days | 18.1 days | 56 / 64 in 7 to 21 days |
| Premier League | 34.1 days | 42.1 days | 53.8 days | 58 / 64 in 30 to 60 days |

Among regular managers, 60 reached the Championship by day 21, 62 reached the Premier League by day 60 and all 64 reached it by day 90. Savers who skipped paid recruitment after League Two reached the Championship in a median of 16.6 days. All 24 remained there through day 90. The first 80,000 gold took a median of 24.15 hours for regular players and 21.60 hours for savers, including earnings available to claim. The regular cohort's median collection grew from 69 signings on day 1 to 476.5 on day 90. The median unspent balance reached 7.62 million gold on day 90 under the modelled spending policy. None of the regular managers reached God Tier.

A separate 960-fixture genuine V38 benchmark produced 241 Mersey wins, 118 draws and 601 Madrid wins (25.1% / 12.3% / 62.6%). Draws remain above the 8% benchmark target. The engine used the established reference teams, automatic tactics and scheduled build settings.

## v0.59 offline worker and black theme

The badge gallery, account prompts and purchase confirmations use black backgrounds. Paid packs and Daily Store purchases show a confirmation with the quoted price. Cancelling spends nothing. The server checks the original quote again when the purchase is confirmed. Loading this release uses a new versioned cache.

The worker processes due 180-second fixtures using the real match engine and the same transactional ledger as signed-in settlement. The database filters out careers without an active source account before applying the worker's batch limit. Retries and overlapping browser syncs cannot repeat a settled fixture or its earnings.

The protected Deploy Preview still supports Netlify's manual invocation and catch-up on reconnect. An independent private Netlify project can publish the worker alone and invoke it every three minutes. The worker build publishes no game interface. The original bitballerz production site cannot activate it. Netlify's scheduled functions run automatically on published deploys. [Netlify scheduled functions](https://docs.netlify.com/build/functions/scheduled-functions/)

In a local PostgreSQL test, the worker settled 480 genuine fixtures with an accelerated clock and no browser sessions. The ledger had 480 consecutive slots and zero duplicates. The 10,160 gold in the ledger matched the claimable balance exactly. All 73 automated tests passed, and local Chromium and WebKit exercised the themed shop and pack confirmations. Netlify team access and a deployed worker are still required for the hosted timing check.

### Connect the private scheduler

1. Connect the team-protected `bitballerz-offline-worker` Netlify project to `louisrid/bitballerz` on `v44-match-preview`. Its `BITBALLERZ_OFFLINE_WORKER_SITE` setting identifies the worker project for builds and functions. Keep the main game's production deploy unchanged.
2. The main game's `v44-match-preview` Deploy Preview build registers its branch database in `bb_offline_preview`. If the build cannot register it, the first authenticated career sync or a manual run of the preview function will retry. The worker requires this marker for the source project. Store the read-and-write connection string for that preview branch as `BITBALLERZ_OFFLINE_DATABASE_URL` in the private worker's Functions secrets.
3. No account-store credential is needed. The game preview copies each signed-in club's public details (id, name, abbreviation, username, badge) into `bb_offline_account`, tagged with the current account store, and the worker reads clubs from there. Remove any `BITBALLERZ_OFFLINE_BLOBS_TOKEN` from the worker and revoke the personal access token it held.
4. Deploy the private worker. Confirm successive scheduled runs in the worker's function logs while both player sessions are closed. Confirm that ledger slots are consecutive and that reconnecting only collects already settled results. Native preview protection stays in place. [Netlify Blobs](https://docs.netlify.com/build/data-and-storage/netlify-blobs/)

## v0.60 desktop portrait preview

Club setup, Career, Exhibition and the badge gallery share a centred 430-pixel maximum width. Wider screens show black gutters. Expanding a match on desktop keeps its pitch and controls inside the portrait layout, including in device fullscreen. Touch devices still have the wide match layout when held in landscape.

## Next after hosted offline settlement

Polish friends and account settings around two people using the same game URL on their own devices. Each person creates or restores a separate club with its own lineup, gold and history. Verify finding a friend by username, accepting the request, comparing progress and restoring either club on a second device. Scope head-to-head fixtures separately from the friends leaderboard.

## v0.63 design system V3.0

The career app is rebuilt to the iPhone Game Design System V3.0 and its home-screen visual reference. Gameplay is untouched: the V38 engine, 3-minute slots, fixture snapshots, settlement, Elo, rewards and the shop economy are unchanged. This is visual and navigational work plus two bug fixes.

Shared tokens live in `src/typography.css` and are used by the club app, the gallery and both preview pages: pure black canvas, white lowercase type, card surface `#101114`, card edge `#34363B`, crimson accent `#E51D59`, gold `#F5B928`, diamond `#67E8F9`. Six type roles replace the previous four (wordmark 29, large 24, medium 16, small 14, tiny 12, box numerals 20) at a 390 px reference viewport. The readability guard in `tests/readability.test.mjs` now enforces the six-role set.

Home follows the specified order with nothing between the sections: header with wordmark and currency cluster, progress strip, live match, three equal actions, league, friends, and a fixed three-tab dock (account, home, shop) with safe-area inset. The home screen fits without scrolling at 320x568, 390x844 and centred on desktop; detail pages scroll. Tactics moved off home to their own page, reached from manage game or account. The next-action and last-result tiles were removed from home; the last result remains in match history and the match focus summary.

Players use one shared representation everywhere: the selected club kit with the squad number centred, OVR above, white lowercase surname below, and a distinct inverted keeper kit. Names, kits and general text are never recoloured; the OVR alone carries rarity. The five target tiers are defined as tokens and the existing four-tier economy is mapped onto them, with uncommon reserved until a fifth tier is calibrated. `playerSummary` now carries the squad number and nationality code that the catalogue already held; no rating, price or probability changed.

Three elements of the visual reference have no data behind them and were not fabricated. There is no diamond currency, so the cluster renders the gold cell and keeps the diamond cell hidden. There is no XP or level system, so the progress strip shows the real tier index, real Elo progress to the next milestone and the real Elo. There is no shared league table, as the brief itself anticipates, so the league card shows this club's own real record in the table form rather than invented rival clubs, results or rank. Opponent clubs have no badge, so they take a neutral shield in their real kit colour.

Two defects were fixed. The match stats page and the packs page rebuilt their whole content on every sync, which detached the Lineups and Pack odds disclosures before their asynchronous toggle events could fire, so neither would open. Both now rebuild only when their content actually changes.

Verified with `npm test` (76 passing), `npm run build`, `tests/browser-career.py` across 320x568, 390x844 and 1440x900 including second-device restore, two-account standings and purchases, and `tests/browser.py` for the club app. Hosted authenticated verification on a deploy preview is still outstanding, as is the offline worker 503, which is unrelated to this work.

### First-run guidance

New clubs see a one-time guide listing the real starter steps with the current one highlighted: claim the 10 welcome packs, open them, pick the best XI, let the 3-minute matches play, then reach the next division with live counts. The next step is ringed where it happens (the shop tab, the manage game tile, the claim tile, or the button on the page), and each page that holds a step explains it in one line. Every step is derived from career state, not stored separately. The guide opens once per club per browser and is always available from account as "how to play". Visitors without a club get a clear create-or-restore prompt instead of an error. During the starter journey the progress strip follows the same qualifying-match target as the guide and the league card.

## 4 December 2026 club reset

Every club was reset at the owner's request by moving account storage to fresh stores: `bitballerz-accounts-v2` (production) and `bitballerz-preview-accounts-v2` (previews). Nothing was deleted. The `-v1` stores and all career rows remain intact and can be restored by switching the names back. Career rows are only ever read for account IDs that exist in the current account store, so the old careers are inert rather than settled by the offline worker. Existing sessions return to club creation; the reserved owner name is reclaimed with the owner activation code.

## Offline worker without an account credential

The worker no longer reads the game site's account store, so it no longer needs `BITBALLERZ_OFFLINE_BLOBS_TOKEN`, which previously had to be a Netlify personal access token with access to the whole account. When a signed-in club syncs on the game preview, the career function copies only that club's public details into `bb_offline_account` (migration `20261204170000_offline_accounts.sql`), tagged with the current account store and rewritten only when they change. The worker settles careers for those clubs alone, so clubs from the reset `-v1` store are never settled again.

Until a signed-in club has used the game preview, the worker now reports an idle state (`waiting-for-first-preview-club`, HTTP 200) instead of a stream of 503 errors. The previous 503s were this waiting state: in the 24 hours before the change the hosted career API received only unauthenticated requests, so the preview database was never registered.

Verified against PostgreSQL 16 with every migration applied, calling the real scheduled function as the published worker: idle with no clubs; two current clubs each settled four real-engine fixtures on consecutive slots with no duplicates and correct claimable gold; an immediate rerun settled nothing; a club from the old store was not settled. `npm test` passes 79 tests, including new checks that only public fields are copied, only on the game preview, and once per change.
