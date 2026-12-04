# bitballerz v0.43

A mobile-first football PWA with four-stage club creation, a modular crest editor, personal club profiles, friends, three kit previews and recovery-code device linking. The visual design follows design system V3.0: a pure black canvas, white lowercase type, crimson and gold accents. Badges are retained; the app icon is the V3.0 "b." mark.

## Deployment

The Netlify build uses Node 22, `npm run build`, and the `netlify/functions/account.mjs` API at `/api/club`. It uses a private Netlify Blobs store in the EU region with strong reads and conditional ETag writes. There is no exposed database or service credential. Account operations are same-origin, session-bound, validated server-side and `no-store`. Production and previews have separate stores; account data survives production deployments. The small initial account service deliberately uses one atomic state record, capped at 5 MiB / 8,000 accounts. Migrate to a relational database and introduce stronger abuse controls before a large public launch.

- Set `BB_RATE_SECRET` to a random server-only secret (functions scope).
- Set `BB_OWNER_CLAIM_HASH` to the SHA-256 hash of a high-entropy private activation code. `Louis` is reserved in the server even without this environment variable. The code is entered via Owner access on the username or account screen. It binds the username to the caller's actual permanent account ID once, not a seeded or fabricated profile. The reserved owner account remains unchanged. The default recommended friend is the genuine registered @lou profile (case-insensitive exact username match), not the owner reservation.
- Accounts log in with username and password. A password is chosen with the username and can be changed in Settings (the cog on the profile tab). Passwords are stored only as salted scrypt hashes. The owner can always log in as `louis` with the owner secret in `BB_OWNER_CLAIM_HASH` (set as the plain secret or its sha256 hex). Log out ends only that device's session.
- Club edits use revisions and conditional writes. Account API requests are never serviced from the PWA cache. Uncommitted local drafts are device-local; completed setup steps are server-side.

The practice simulator and its API actions were retired in v0.43. Existing account records and historical results remain in storage.

## Development and verification

Run `npm run build` and `npm test`. The Playwright scripts in `tests/` use the built app and an isolated in-memory version of the account service. Install Playwright Chromium or set `BITBALLERZ_TEST_BROWSER` to a Chromium executable. The gallery at `/gallery.html` renders all 30 starter crests, crest components and four preview sizes.

## Artwork

Original badge artwork and 24 heraldic silhouettes. The selected Coolicons retain their MIT licence in `assets/ui/COOLICONS-LICENSE.txt`. The app icons (`assets/icons/`, including a maskable 512) and the share cover (`assets/brand/cover.png`) are the V3.0 identity, rendered from Inter Black Italic (SIL OFL); no font file is shipped. The v0.63 clean-up removed unreferenced artwork: the old guide, speech bubble, home and splash images, the pitch fallback, the unused shuffle icon and the bundled Anton font.

## v0.31
Larger crest editor and kit preview, quieter account/friend controls, single-request username suggestions, guarded account synchronisation, expired-session recovery, and explicit unfinished-practice restart. Recovery and owner activation attempts are rate-limited. Production data format and existing account IDs are unchanged.

## v0.32

A single visual viewport measurement sizes the game on mobile, PWA and desktop; mobile has a matching pitch behind the game and desktop keeps pure black gutters. Safe-area padding is applied to controls once. All Fluid Lighter SVG lettering is solid black and normalized to a shared vertical metric; dynamic lettering uses three responsive sizes and no outline or underline. Icon outlines and badge artwork remain unchanged.

## v0.33

A shared Fluid Lighter typography stylesheet is used by the game and gallery, with the original 400 face weight, no synthetic bold or separate monospace/Arial styles. Additional fixed captions, status labels, controls and match messages use complete-phrase SVG artwork. User-entered text remains native and editable. The supplied non-commercial font program is not hosted or redistributed.

## v0.34
Generated club-name and username suggestions clear on first focus; user edits and saved names remain intact. White input backgrounds, no browser spelling underlines, native caret/keyboard editing, neutral selection. Dynamic text uses the locally installed Fluid Lighter face at its original weight (registered for the UI weight range), or a heavy system face when unavailable. A licensed webfont is still required to guarantee Fluid Lighter on every device. No font binary is redistributed.

## v0.35
All visible game and gallery text, including user-entered strings, is rendered with the existing Fluid Lighter SVG artwork. Native inputs remain accessible and retain editing, selection, paste, mobile keyboard and password masking. Characters not present in the supplied face use an equivalent supported character or its question-mark artwork. No font binary is published.

## v0.36

The club-name field clears any prefilled value on its first pointer or keyboard-focus entry, including restored names. Subsequent editing and refocus keep the typed value. Randomising rearms the clear-on-entry behaviour. The native input remains available for mobile keyboard, clipboard, selection and validation, with Fluid Lighter vector lettering and a white background.

## v0.37

The pitch is painted once on the entire mobile layout/large viewport. Header, screen, menu and notices track the visual viewport independently, including keyboard and toolbar changes. Native browser/PWA chrome uses black rather than green; desktop retains the centred portrait frame and black margins.

## v0.38

Shared anchored header, title and bottom action rails replace page-by-page vertical centring. Titles remain outside the scrolling body; supplementary footer actions sit above the main button. Badge categories reserve identical option, caption and pager dimensions. Ordinary route changes no longer translate the entire screen; same-route updates preserve body scroll. The home club name occupies the shared title rail.

## v0.39

The root document paints the complete pitch on touch devices; the mobile game container is transparent, so short or temporarily stale viewport measurements cannot expose a different background. Desktop keeps an independent full-height portrait pitch and pure black outer margins. The mobile/PWA native chrome tint uses the pitch colour instead of black. Browser-owned toolbars and operating-system overlays are not part of the HTML canvas.

## v0.40

Default friend recommendations use the real registered @lou account only, excluding self, blocked players and existing pending/accepted connections. Friend actions retain the target's permanent account ID. If @lou has no eligible registered profile, no suggestion is fabricated. The home menu opens a compact white dropdown beneath its button, with Refresh and Close, outside-click dismissal, keyboard navigation, Escape and focus return.

## v0.41

The public app name, wordmark, gallery and PWA installation metadata are now `10ball`. The existing hosting origin, manifest ID, account service, private storage namespace, session cookies and saved progress are unchanged. The legacy internal release and cache identifiers are retained for compatible updates from installed versions.

## 4 December 2026 club reset

Every club was reset at the owner's request by moving account storage to `bitballerz-accounts-v2` (production) and `bitballerz-preview-accounts-v2` (previews). Nothing was deleted: the `-v1` stores remain intact and can be restored by switching the names back. Existing sessions return to club creation, and the reserved owner name is reclaimed with the owner activation code.

## v1.0.0 launch

The owner authorised the production launch on 4 December 2026. bitballerz.netlify.app now runs the full game: the club screens and career mode, both in design system V3.0. Signed-in players go straight to the career page (`/career-preview.html`); the club screens remain at `/?club=1`.

- **Accounts.** One rule in `netlify/lib/career-host.mjs` chooses the account store for a host, so the account and career APIs always agree. The live address uses `bitballerz-accounts-v2`; every other address of the site uses `bitballerz-preview-accounts-v2`. Career mode answers only on the live address and game preview addresses.
- **Database.** The live deploy uses Netlify Database's production branch. The career migrations are additive (`CREATE TABLE IF NOT EXISTS`) and apply on publish; Netlify takes a snapshot before each publish.
- **Matches while away.** The live site settles its own fixtures every three minutes with the scheduled `offline-careers` function on its published production deploy. Clubs are read from the production database, copied there when a signed-in club syncs. Production needs no separate worker project and no account credential. The separate `bitballerz-offline-worker` project still serves the game previews only.
- **Settings.** `BB_RATE_SECRET` and `BB_OWNER_CLAIM_HASH` are unchanged. No new environment variables are required.
- **Rollback.** Publishing the previous production deploy in Netlify restores v0.43 immediately. The new tables are additive, so no database change is needed to roll back, and the v2 account store is shared by both versions.
