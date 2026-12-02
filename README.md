# bitballerz

A lightweight iPhone football game PWA. Currently displays the pitch splash screen and a looping loading bar.

## Structure

- `index.html` - app entry point
- `src/` - JavaScript and CSS
- `assets/` - icons and images
- `manifest.webmanifest` - home screen installation
- `sw.js` - offline support

## Run locally

Serve the repository root over HTTP using `python3 -m http.server 8000`. Open http://localhost:8000. No dependencies or build step.

## GitHub Pages

Upload the extracted files and folders to the root of a GitHub repository. In Settings > Pages, select Deploy from a branch, main, and / (root). Open the published HTTPS URL in Safari and add it to the home screen.
