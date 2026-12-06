# bitballerz catalogue integration draft

This directory joins the supplied 92-club catalogue to the original Version 38 match engine. The original engine files, tuning and reference lineups were not changed. It is a local integration handoff, not a deployment, live backend, or finished game.

## Files
- `catalogue.json`: runtime catalogue of 92 fictional clubs, 1,656 fictional players and 92 ordered-lineup sources. OVR, rarity, position, shirt number, IDs, draft attributes and attribute provenance are included. Real player and club names are intentionally omitted from the runtime catalogue; the separately supplied spreadsheet is the editorial mapping.
- `adapter.mjs`: translates a club's 11 starters into the original 4-3-3 input shape. Match fixtures receive a slot and a seed; no engine modification is needed.
- `verify.mjs`: checks all clubs, IDs, attributes, starter/bench counts, exact Mersey attributes, example fixtures and headless/replay agreement.
- `../verification/catalogue-check.json`: fresh test output for this catalogue.

## Run
Node.js 22 or later is recommended. No runtime dependencies are required.

```sh
node catalogue/verify.mjs
npm test
```

Example in Node (browser usage can load the catalogue JSON through the host's own loader):

```js
import { readFileSync } from 'node:fs';
import { makeFixture, playFixture } from './catalogue/adapter.mjs';
import { scheduledFixture } from './integration/index.mjs';
const catalogue = JSON.parse(readFileSync('./catalogue/catalogue.json', 'utf8'));
const { slot } = scheduledFixture(Date.parse('2026-12-04T00:00:00Z'));
const fixture = makeFixture(catalogue, catalogue.clubs[0].id, catalogue.clubs[1].id, slot, 914032);
const result = playFixture(fixture);
console.log(result.score);
```

## Rating provenance and limitations
- 11 Mersey Blues starters use the exact attributes in `integration/reference-teams.json`; the spreadsheet IDs and shirt numbers are preserved. The original Madrid reference remains a test fixture only, outside the English launch catalogue.
- The other 1,645 players use provisional generated attributes: role-specific reference-player attribute-minus-OVR averages, shifted by the draft catalogue OVR, with deterministic +/-4-point variation, clamped to 1-100. These are not measured real-player attributes and have not been competitively calibrated. Broad bench positions DEF/MID/FWD use CB/CM/ST profiles for now. Bench-specific positions and substitutions remain host work.
- Rarity uses the previously proposed OVR boundaries 77, 83, 88. Team target OVR is descriptive, not the mathematical mean or an engine input. Original roster names and positions are a draft editorial snapshot, not a current independently reverified or exhaustive real-world roster.
- Original V38 exported verification reports 36 passing tests. Its archived 480-match sample measured 25.0% Mersey wins, 12.7% draws, 62.3% Madrid wins, not the requested 27/8/65. No retuning was performed here. A full original test suite rerun was not completed in this environment; `catalogue/verify.mjs` passed independently.

## Integrate into the existing repo
1. Vendor the original `dist/`, `integration/`, and new `catalogue/` folders under `src/vendor/match-sim/` with paths preserved; include the tests/verification material as development references. Do not overwrite existing hosting config or account code.
2. Wire a fixture viewer to `readState()` and `advanceScheduledPlayback()`; use the existing kit artwork and map `possession.team` to the correct team kit. Use `possession.lastTeam` during dead-ball moments if desired; treat it as a display choice.
3. Build host-side persisted fixture records, immutable XIs and stable per-fixture seeds. Settle results, gold and Elo idempotently after the due slot; clients only display deterministic playback. No user-controlled rewards or client-only persistence.
4. Calibrate ratings and balance across all divisions; select precise bench roles and implement a legal roster editor. The three fictional National League tiers still require starter pools, match scheduling and progression rules.
5. Add shop, pack, inventory and offline progression systems. Protect existing account records and test on a non-production deploy before releasing.

## V48 catalogue revision

See `CAREER-PREVIEW.md` in the host repository. Runtime version `2026-12-03-draft2` retains all IDs and original ordered formation slots, includes preferred and alternate positions, and adds an auditable reference-informed classification. There are 11 original exact benchmark records, 497 reference-informed game estimates and 1,148 provisional records. The comparison used a public unofficial research snapshot and independent bounded adjustments to game ratings and qualitative skill profiles. It is not a fully verified real-player rating database. Rarity is recalculated from the same 77/83/88 boundaries. The source workbook is still the earlier draft.

## V49 catalogue revision

Runtime version `2026-12-03-draft3` adds 1,018 reference-informed player records from a second snapshot, bringing the total to 1,515 reference-informed drafts, 11 exact benchmark records and 130 provisional players. The runtime keeps fictional names and stable IDs. Its audit metadata records the sources, revisions and matching method. The source workbook remains an editorial snapshot. See [the career preview guide](../../../../CAREER-PREVIEW.md) for pack pools and progression thresholds.

## V97 continental recruitment
The original English fixture catalogue is unchanged. The server-only world market adds 1,080 stable fictional recruitment cards from Spain, Germany, Italy, France, the Netherlands and Portugal. Ratings are generated game values in the existing 50–92 range, with role-specific attributes and original rarity thresholds. These are not current real-world squads. The market and newer squad-builder/division reward packs share the expanded recruitment pool, while original welcome and Premier League pack pools remain English.
