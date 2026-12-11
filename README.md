# Lords of Conquest V0.3

Original C64-inspired browser recreation. Main menu, configurable setup, random/custom maps, human and computer drafting, stockpile selection, annual production and development. Autosaves from V0.2 migrate through replay. The economy sandbox skips trade, shipment and conquest explicitly; victory checks will be added with conquest.

## Economy
- Year one starts with production; subsequent years start with development.
- Gold, iron, coal and timber accumulate in player stockpiles. Beginner uses gold and pasture only.
- A city doubles its own and adjacent friendly monetary/material production (nonstacking); horses are unaffected.
- Each pasture produces at most one horse per year, filling its own territory first and then the nearest vacant friendly territory via contiguous land. Seeded tie-breaking.
- Weapons: 2 gold or 1 iron + 1 coal. Cities: 4 gold or 1 gold + 1 iron + 1 coal + 1 timber. Boats: 3 gold or 3 timber (Advanced/Expert only). For now one boat per territory per water body, a simplified coastline capacity rule.
- AI construction prioritizes cities with resource benefits and threatened borders. Annual order rotates rather than randomizes. Random production disruptions are deferred.
- City stripes and original-inspired sprites. Tiny crowded territories may omit a sprite visually; territory inspector lists all assets.
- Stockpile placement occurs before first production, inherited from V0.2.

Open index.html via static server or https://rustinterry2.github.io/Lords-of-Conquest/. Map generator at maps.html. HTTPS supports offline caching.
Run node tests.js, node game-tests.js, and node economy-tests.js. No build dependencies. 
Rules reference: https://manuals.plus/m/2d27d62c17a979d461414cb22e5b2b3c81f79883c43aa94b2531e246f4b7c511
