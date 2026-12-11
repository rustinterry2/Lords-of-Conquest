# Lords of Conquest V0.2
Original C64-inspired browser recreation. Main menu, configurable setup, random/custom maps, human and computer territory drafting, stockpile placement and local autosave. Ends at the first production phase; production, combat, trading and victory are not yet implemented.

Open index.html via a static web server or https://rustinterry2.github.io/Lords-of-Conquest/. The map generator remains at maps.html and can send a map to the setup screen. No build or dependencies. HTTPS supports offline use after caching.

Run node tests.js for map tests and node game-tests.js for setup tests. Difficulty uses the original documented one-human/one-computer handicaps. With odd territory counts one player receives the remainder according to first pick. For other player counts, use balanced quotas. AI heuristics, map geometry, sprites and interface are original approximations. Treasury placement occurs before production in this milestone; initial production itself is deferred. Custom or random islands may be disconnected in no-boat modes.

The original manual describes Beginner resources, turn-by-turn selection and stockpiles: https://manuals.plus/m/2d27d62c17a979d461414cb22e5b2b3c81f79883c43aa94b2531e246f4b7c511

Next: first-year production, then construction and land conquest.
