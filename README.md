# Lords of Conquest — random map generator

An original, C64-inspired browser prototype. This is a map generator, not yet a game.

## Run

Open index.html in a browser with generator.js alongside it, or serve this folder with a static web server. No dependencies or build step.

## GitHub Pages

In repository Settings → Pages, select Deploy from a branch, main, /(root), then Save. The intended URL is https://rustinterry2.github.io/Lords-of-Conquest/. HTTPS enables the service worker for offline use after the first successful visit.

## Features

- 20–48 connected territories; 76 × 44 logical cells; 304 × 176 canvas.
- Seeded geography, configurable water and islands, boundary and shape settings.
- C64-inspired colors, original monochrome resource icons and three display modes.
- Tap a territory to inspect its land neighbors and shared bodies of water.
- Resource redistribution, JSON import/export, and local browser storage.
- Offline caching and web manifest.

## Test

Run `node tests.js` with Node.js. The engine is deterministic for a given seed and settings. The preview ownership is illustrative only. Island counts refer to landmasses, not additional single-cell specks. Water area targets are approximate. The renderer, palette, resource placement and terrain algorithms are original approximations, not copied from the 1986 executable.

## Next

Visual comparison with the original C64 version, map distribution testing, mobile Safari testing, then drafting and game rules.
