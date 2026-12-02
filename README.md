# bitballerz

A lightweight iPhone football game PWA. Currently displays a looping loading bar and a portrait pitch splash screen.

## Structure

- `index.html` - app entry point
- `src/` - JavaScript and CSS
- `assets/` - icons and images
- `manifest.webmanifest` - home screen installation
- `sw.js` - offline support

The supplied pitch artwork and red-versus-blue app icons are included in the assets directory. A vector pitch is retained as an offline fallback.

## Run locally

Serve the repository root over HTTP using `python3 -m http.server 8000`. Open http://localhost:8000. No dependencies or build step.

## GitHub Pages

In Settings > Pages, select Deploy from a branch, main, and / (root). Open the published HTTPS URL in Safari and add it to the home screen.

## Official typography

Name Smile Regular by Chequered Ink is the designated game typeface. The supplied non-commercial licence restricts server hosting, redistribution and commercial use, so the font binary is not committed. The global CSS font token is `--game-font`; a locally installed copy can render where supported. Until an appropriate commercial webfont licence is obtained, the splash uses an original lowercase pixel-art fallback. Licence information: https://chequered.ink/font-license/.
