# Mora

<p align="center">
  <img src="mora_banner.svg" alt="Mora" width="800">
</p>

Mora is a calm, local-first memory companion. It keeps the links, notes and passing thoughts you want nearby, and brings them back when they matter. Your memories stay on your device and there is no account. Saving a link fetches that page's title, description and image: the web app sends the link to Mora's preview function (`api/preview.mjs`), which keeps no database; the Android app fetches the page itself.

## Ways in

- **In the app**: write a thought or paste a link.
- **Browser extension**: the toolbar button, the right-click menu or a keyboard shortcut. See [mora-extension/README.md](mora-extension/README.md).
- **Android share sheet**: share a link or text to Mora. Photos and files are not supported yet.

## Project layout

| Folder | What it holds |
|---|---|
| `app/` | The web app: React 19, Vite, React Router, plain CSS with design tokens in `app/src/styles/tokens.css` |
| `shared/` | Capture rules used by both the app and the mobile code |
| `mobile/` | Capacitor Android shell and share handling |
| `mora-extension/` | Chrome extension (Manifest V3) |
| `e2e/` | Playwright smoke test |

## Development

Needs Node 24.

```bash
npm install
npm run dev       # http://localhost:5173
npm test          # app, shared and mobile unit tests
npm run lint
npm run build
npm run test:e2e  # after a build; first run: npx playwright install chromium
```

### Deploy

Run `vercel deploy` from the repository root. `vercel.json` builds `app/` and serves `api/` as functions.

### Android

Needs the Android SDK and Java 21.

```bash
npm run build
cd mobile
npm install
npx cap sync android
npx cap open android
```

### Extension

Open `chrome://extensions`, turn on Developer mode, choose **Load unpacked** and pick `mora-extension/`. It delivers to the app at `http://localhost:5173`; its README explains how to change that address.

## Your data

Settings can export everything to a JSON file and read it back in. Mora saves a backup before every import.
