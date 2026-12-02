# bitballerz

A lightweight iPhone football game PWA. Currently displays a looping loading bar and a portrait pitch splash screen.

## Structure

- `index.html` - app entry point
- `src/` - JavaScript and CSS
- `assets/` - icons and images
- `manifest.webmanifest` - home screen installation
- `sw.js` - offline support

The original splash image and PNG icons belong at the paths specified in the manifest and stylesheet. A vector pitch fallback is included until those files are uploaded.

## Run locally

Serve the repository root over HTTP using `python3 -m http.server 8000`. Open http://localhost:8000. No dependencies or build step.

## GitHub Pages

In Settings > Pages, select Deploy from a branch, main, and / (root). Open the published HTTPS URL in Safari and add it to the home screen.
