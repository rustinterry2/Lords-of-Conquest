# Lords of Conquest V0.5

Original C64-inspired browser recreation. Title screen, tap-to-cycle setup, random maps, balanced random starting territories (default) or human and computer drafting, stockpile selection, annual production and development. Campaigns are session-only; no save, resume, or options persistence in the game UI. Land conquest and city victory now implemented. Shipment and naval attacks are implemented. Trade and alliances will follow.

## Starting territories
- Setup defaults to Expert complexity and Random starting territories. Selected retains the original draft and handicap.
- Random deals shuffle within each resource class, including barren land. Every player receives the floor or ceiling of their equal share of each class and total territories. Random overrides territorial-count handicaps; difficulty still controls duel turn order. Players still choose their stockpile location.

## Economy
- Year one starts with production; subsequent years start with development.
- Gold, iron, coal and timber accumulate in player stockpiles. Beginner uses gold and pasture only.
- A city doubles its own and adjacent friendly monetary/material production (nonstacking); horses are unaffected.
- Each pasture produces at most one horse per year, filling its own territory first and then the nearest vacant friendly territory via contiguous land. Seeded tie-breaking.
- Weapons: 2 gold or 1 iron + 1 coal. Cities: 4 gold or 1 gold + 1 iron + 1 coal + 1 timber. Boats: 3 gold or 3 timber (Advanced/Expert only). A territory may contain at most one boat, regardless of how many water bodies it borders.
- AI construction prioritizes cities with resource benefits and threatened borders. Annual order rotates rather than randomizes. Random production disruptions are deferred.
- City stripes and original-inspired sprites. Tiny crowded territories may omit a sprite visually; territory inspector lists all assets.
- Stockpile placement occurs before first production, inherited from V0.2.

The game offers 20, 30, 40, or 50 territories, always random; seeds are internal only. The separate map utility remains available independently. Open index.html via static server or https://rustinterry2.github.io/Lords-of-Conquest/. Map generator at maps.html. HTTPS supports offline caching.
Run node tests.js, node game-tests.js, and node economy-tests.js, and node conquest-tests.js. No build dependencies. 
Rules reference: https://manuals.plus/m/2d27d62c17a979d461414cb22e5b2b3c81f79883c43aa94b2531e246f4b7c511

## Conquest
- Original land force values and chance modes. Only target boats add defensive force. Up to two attacks; failed attack ends turn. Optional one horse and one weapon moved, including a horse from two territories away carrying a weapon from its origin. No double-counting adjacent forces. Captured assets remain; duplicate horse/weapon merges. Treasury resources transfer and surviving owner gets a new safe stockpile automatically (implementation choice). Moving your own stockpile ends the turn. Eliminated players skip future phases. City goal requires sole lead at year end; total conquest wins immediately. First attack order honors duel handicap and rotates.
- AI uses expected territorial/resource/city value versus failure and mobile-asset risk, not original code. Seeded rolls are replayable. Old V0.2/V0.3 saves are restored, including old economy-only years. Advanced and Expert boats may attack across shared water bodies. Third-party alliances and trading remain deferred. Disconnected maps in no-boat levels can still stalemate. Some games may end by city victory before all territories are taken.

## V0.5 naval and shipment
- One shipment per living player after production: stockpile movement at all levels; at Expert level, move a weapon one border, horse up to two friendly borders with optional weapon pickup, or boat across shared water with optional horse, weapon and catapult. Pass is allowed. Shipment random mishaps deferred. Movement into occupied horse/weapon slots is blocked. Boat shipments require an empty boat slot at the destination.
- Advanced/Expert attacks can bring one boat and optional cargo from its source. Boat contributes two points; adjacent land support is not double counted. Losing destroys committed assets; winning transfers boat and cargo, merges duplicate horses/weapons, retains the defender's boat on a land capture, but replaces it with the attacking boat on a successful naval capture. Separate shipping and conquest decisions replay from saved events; V0.4 events remain valid. AI estimates coastal threats and prioritizes resource/city gains. Run node naval-tests.js.

## Coastline generation
Landmass growth uses outward directional lobes, a blended radial/rectangular distance, lower-amplitude noise and a mild adjacent-land preference. Water coverage targets, island options and territory partitioning rules are unchanged. The new coastline algorithm changes maps generated from a seed, but imported map grids remain valid.

## All cities victory option
The Cities to Win setting cycles 3, 4, 5, 6, All. In All mode, victory occurs immediately when one player owns every territory, regardless of cities. Numeric modes retain their existing victory rules.

Boat shipment and reinforcement prompts offer each eligible co-located horse, weapon and catapult independently. Cargo choices use the selected boat's legal sea route; declining cargo leaves it at its origin. Existing combat strengths and unit movement rules are unchanged.

Expert catapults cost ten of each material; every adjacent friendly catapult automatically adds 20 attack points and contributes zero defense. A successful siege destroys the defender's horse, weapon, city and catapult units on the target and its adjacent defender-owned territories; only the target changes ownership. Adjacent catapults support automatically without moving or being lost on defeat. At most one may be explicitly added through Bring Forces to advance on victory or be lost on defeat. Resources remain and cities may be rebuilt.

Expert boats can carry a catapult across shared water during a shipment or attack. Naval siege cargo adds 20 attack points unless already counted as adjacent support; a successful naval siege uses the normal destruction rules. One catapult per destination remains the limit.

Expert horse shipments can carry a weapon and/or a catapult up to two friendly borders; optional cargo at the origin is offered independently. Cargo can also be picked up along the route through the existing cargo/route selector. Occupied destination unit slots remain blocked.

The postgame report uses event-derived military and economic totals and year-end snapshots (year zero is the initial position); military history counts horses, weapons, boats and catapults. Blue is the first player's name; the original palette is unchanged.

The final postgame chart compares actual human attack and defense win rates by rounded pre-battle probability, excluding computer-only battles. Defense uses the complement of the attacker probability. Ten bins are used; chances rounding to zero are included in 1/10, and empty bins have no bars. Counts above each bar are role-specific; human-vs-human battles contribute once to each role. Run node calibration-tests.js for regression checks.

End Game in the scouting report confirms voluntary defeat, freezes the current campaign, saves its final (possibly partial-year) snapshot, and opens the normal defeat and statistics sequence. No opponent is declared a winner on voluntary termination.

Horse reinforcements offer optional weapon and catapult cargo from the horse's source in sequence. A horse-carried nonadjacent catapult adds 20 attack points; adjacent support is counted once regardless of movement. Human construction defaults to an affordable materials recipe, with gold selectable when affordable.

### Adaptive computer intelligence

The nine difficulty settings now control the computer's decision strength in every player configuration. The AI chooses a city-focused strategy for city victories and an expansion-focused strategy for total conquest; the existing one-human/one-computer setup handicaps remain in effect. Battle odds and game rules are unchanged. See [recalibration and verification](ai-research/RECALIBRATION.md) and run `node ai-player-tests.js` for compatibility checks.
