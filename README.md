# 10ball v0.41

The existing mobile-first PWA, extended with four-stage club creation, a modular crest editor, personal club profiles, friends, secure anonymous sessions, and recovery-code device linking. Existing pitch, character, bubble and PWA icon artwork are retained. The original Fluid Lighter font is used for outlined, fixed SVG text; the font binary is not redistributed. Editable and dynamic text uses the single Fluid Lighter face at its original regular weight when installed on the device; a browser sans-serif fallback is necessary until a separately licensed webfont is available.

## Deployment

The Netlify build uses Node 22, `npm run build`, and the `netlify/functions/account.mjs` API at `/api/club`. It uses a private Netlify Blobs store in the EU region with strong reads and conditional ETag writes. There is no exposed database or service credential. Account operations are same-origin, session-bound, validated server-side and `no-store`. Production and previews have separate stores; account data survives production deployments. The small initial account service deliberately uses one atomic state record, capped at 5 MiB / 8,000 accounts. Migrate to a relational database and introduce stronger abuse controls before a large public launch.

- Set `BB_RATE_SECRET` to a random server-only secret (functions scope).
- Set `BB_OWNER_CLAIM_HASH` to the SHA-256 hash of a high-entropy private activation code. `Louis` is reserved in the server even without this environment variable. The code is entered via Owner access on the username or account screen. It binds the username to the caller's actual permanent account ID once, not a seeded or fabricated profile. The reserved owner account remains unchanged. The default recommended friend is the genuine registered @lou profile (case-insensitive exact username match), not the owner reservation.
- Account recovery codes are generated in Account settings. Save the code privately. Enter it on the restore-account screen of another device. Generating a new code revokes the old code. Do not clear an anonymous session without first saving a recovery code.
- Club edits use revisions and conditional writes. Account API requests are never serviced from the PWA cache. Uncommitted local drafts are device-local; completed setup steps are server-side.
- This repository previously had only a match placeholder; the initial 45-second practice drill uses client-reported practice scores with time and replay checks. It is not a ranked, server-simulated or multiplayer football engine.

## Development and verification

Run `npm run build`, `npm test`, then `node tests/preview.mjs` for a local test server using an isolated in-memory store. Never use this test store in production. `tests/browser.py` is the standard browser flow test; `tests/browser_preview.py` mounts the same UI geometry and uses the local API when managed browser policy blocks URL navigation. The gallery at `/gallery.html` renders all 30 starter crests, all components and the four required sizes.

## Artwork

Original game artwork and 24 newly authored heraldic silhouettes. The selected Coolicons retain their MIT license in `assets/ui/COOLICONS-LICENSE.txt`. No entire third-party icon library or font binaries are redistributed. Fluid Lighter artwork is derived from the supplied typeface.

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
