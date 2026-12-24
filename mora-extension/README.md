# Mora Capture extension

No production domain is chosen yet, so the app origin is `http://localhost:5173`. To change it, update:

- `background.js`: the `MORA_APP_ORIGIN` constant
- `manifest.json`: `host_permissions`
- `manifest.json`: `content_scripts[0].matches`

A vitest test (`app/src/utils/__tests__/extensionManifest.test.js`) checks that the three agree.

Capture: toolbar popup, "Keep in Mora" in the page or link context menu, or Alt+Shift+K.
