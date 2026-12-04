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
