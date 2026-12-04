# bitballerz V38 match preview

Isolated, account-independent preview of the combined V38 engine and 92-club, 1,656-player catalogue. The existing account, club creation, recovery, friends and kit picker are not modified. This preview is not an authoritative league fixture, does not grant players or gold and does not update account Elo.

- Open `/match-preview.html` on the existing site after installing this overlay or building the preview branch.
- All 92 clubs are selectable, each has 18 players and a valid starting XI; the next exhibition opponent is drawn deterministically from the selected division, not from a persisted round-robin league.
- The unchanged V38 engine provides three-minute UTC slots, a displayed 90-minute clock, seeded physics and actual possession/score. The original red/white kit recolouring uses `assets/images/guide.webp` from the existing website. No replacement artwork is bundled. Dead-ball moments retain the last credited team's colour.
- The shop preview draws 1 diamond, 3 legendary and 6 rare players on ten-minute boundaries. Packs demonstrate two base cards and one guaranteed rare-or-better card (92% rare, 7.5% legendary, 0.5% diamond). No real purchasing or rewards.
- All UI amounts are marked preview. The rest of the application and account storage remain untouched.

The catalogue is an editorial draft. The 11 Mersey starters retain the original reference ratings; 1,645 other players have generated provisional attributes. European clubs are excluded from the catalogue. The 480-match V38 reference benchmark has not been retuned to the target 27/8/65. Original runtime engine source is included without modification.

## Verification

`node --test tests/preview.test.mjs` tests each starting lineup, deterministic opponent selection and fixture replay, all four divisions, schedule, and shop rotation. The local browser environment denied navigation; the exact visual fit, real asset recolouring and interactive controls still require a browser check on an authorised preview. Do not claim these have been visually verified.

## Next steps

1. Verify the match preview on a real mobile and desktop browser (the current hosted original character and Anton asset should load from the same origin).
2. Calibrate provisional individual attributes and the reference benchmark; complete the three fictional National League tiers and starter player pools.
3. Implement trusted server-side fixture ledger, settlement, fractional Elo and gold; measure simulation throughput and use idempotent account updates. Keep preview separate from the economy until concurrency/retry tests pass.
4. Implement inventory, legal lineups, packs, shop purchases and offline progression; test storage and account migration with an isolated environment before production.
