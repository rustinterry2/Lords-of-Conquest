# Adaptive difficulty recalibration and live AI release

## Release

The adaptive AI is integrated into the playable game at commit b862eb14220f7176b108e6b1500007fd4e56a96e. All nine difficulty levels now influence computer decision-making in every supported player configuration. The original engine, victory rules, legal actions, battle RNG, resource economy and one-human/one-computer handicap table are unchanged. Human decisions remain manual. The shared AI scorer and policy are loaded by the browser and cached in the versioned offline shell (v6-adaptive-ai1); research imports the exact same policy.

The release uses Evolved-0-28 for city-based objectives and Measured for total conquest. The fixed decision-error rates from earlier research are 95%, 85%, 75%, 65%, 53%, 40%, 28%, 15%, 0% (levels 1–9). These are probabilities of selecting a random legal candidate, not battle losses. No extra resources or hidden information are given to the AI.

## New tournament results

| Stage | Maps | Games |
|---|---:|---:|
| Standard duel calibration | 8 | 560 |
| Standard four-player calibration | 8 | 288 |
| Conquest duel calibration | 4 | 280 |
| Conquest four-player calibration | 6 | 216 |
| Conquest endgame experiments | 8 | 96 |
| Actual duel setup, random territories | 8 | 288 |
| Actual duel setup, selected territories | 8 | 288 |
| Standard four-player holdout | 12 | 432 |
| Conquest four-player holdout | 8 | 288 |
| **Total** | **70** | **2,736** |

Cumulative research tournament count: 42,944 games, excluding software smoke/regression campaigns. All maps are newly seeded; seat-neutral tests use all human-flagged seats with AI policy control to isolate policy skill. Duel benchmarks: Weak (80% random decisions), Medium (45%), original Baseline. Four-player benchmark roster: Weak, Medium, Baseline. Adjacent difficulty comparisons use seat rotations. Conquest uses 80-year cap, other scenarios 40 years. Capped games count as non-wins.

| Level | Standard duel calibration (48 per level) | Standard four-player independent holdout (48 per level) | Conquest duel calibration (24 per level) | Conquest four-player independent holdout (32 per level) |
|---|---:|---:|---:|---:|
| 1 | 8 | 2 | 1 | 0 |
| 2 | 13 | 3 | 3 | 0 |
| 3 | 16 | 3 | 7 | 0 |
| 4 | 23 | 7 | 7 | 1 |
| 5 | 24 | 14 | 8 | 2 |
| 6 | 26 | 16 | 10 | 4 |
| 7 | 31 | 21 | 14 | 7 |
| 8 | 35 | 20 | 17 | 13 |
| 9 | 40 | 27 | 20 | 18 |

The ladder broadly increases strength in every scenario but is not strictly monotonic in every sample. Standard holdout level 7 beat level 8 by one win; lower conquest levels are not yet distinguishable by win rates against these opponents. Conquest average territory holdings improve from 0 to 31.47 on holdout. Some adjacent duels reverse or tie. This supports deploying the general ladder, not claiming nine statistically distinct skill tiers. Strength calibration is primarily Expert mode; other complexity settings were tested for compatibility, not separately strength-calibrated.

## Existing handicaps

Actual setup tests create one human and one computer with original difficulty-specific game rules. The human seat is controlled by a research surrogate (Medium or Baseline); the computer uses its assigned level. Each level has 16 games per setup condition. The comparison labeled neutral in JSON means fixed level-5 setup, not a seat-neutral game. Level 5 gives the computer first attack, so it is not a neutral handicap.

| Level | Random actual | Random fixed L5 | Selected actual | Selected fixed L5 |
|---|---:|---:|---:|---:|
| 1 | 1 | 0 | 0 | 1 |
| 2 | 2 | 1 | 0 | 2 |
| 3 | 3 | 2 | 1 | 0 |
| 4 | 4 | 2 | 4 | 5 |
| 5 | 7 | 7 | 2 | 2 |
| 6 | 8 | 8 | 7 | 7 |
| 7 | 10 | 9 | 9 | 5 |
| 8 | 13 | 10 | 11 | 9 |
| 9 | 13 | 12 | 12 | 12 |

Existing handicaps generally reinforce the ladder, although selected-territory levels 4/5 reverse in this small sample. Random starts maintain balanced territory allocations. Selected starts range from 27 human/23 computer territories at L1 to 23 human/27 computer at L9 on a 50-territory map. No changes to these longstanding rules were justified.

## Stalemate investigation

All 210 capped games across the new conquest calibration, holdout and endgame experiments included at least one successful capture in the last ten years. Average last-ten-year captures ranged from 12.7 to 19.7 by stage; these are prolonged contested wars, not a lack of legal attacks. Two endgame variants attempted greater military concentration, forward transfer of assets, coastal access and late expansion:

| Policy | Wins / 32 | Draws | Losses | Mean land |
|---|---:|---:|---:|---:|
| Measured | 15 | 12 | 5 | 33.09 |
| Breakthrough | 10 | 11 | 11 | 22.19 |
| Concentrate | 10 | 10 | 12 | 21.22 |

Neither new variant improved win rate, so neither was deployed. Stalemates remain possible. No forced victory, increased attack allowance or rule changes were introduced.

## Regression and compatibility

- 48 compatibility campaigns, 6,417 decision checks across all four complexity levels, both victory objectives, both starting territory modes, levels 1/5/9 and two/four-player setup.
- All five AI decision phases covered; deterministic choices and equivalence between live and research policy verified. Every campaign replayed from saved events with identical tested board, player and phase state.
- Existing six regression suites passed: generator, game setup, economy, conquest, naval, postgame probability calibration (74,057 assertion calls).
- Browser-style classic-script loading, UI and service-worker syntax, and offline manifest/script consistency passed.
- Tests executed in a JavaScript runtime with authenticated GitHub-retrieved source. Existing Node assertion calls were supported by a local strict equality/deep-equality harness. These tests are not a real mobile browser or GitHub Pages deployment check. Manual iPhone/PWA interaction and cache activation remain unverified.

Reproduce compatibility: `node tests/ai-player-tests.js`. Reproduce tournament batches from `ai-research/ai-recalibrate.js` (scenario, mode, stage, maps); raw JSON preserves setup, seat order, outcome and late-game capture diagnostics. The deployment decision accepts modest adjacent-level overlap in exchange for substantial broad difficulty progression; a future refinement should calibrate each complexity independently and reduce random, implausible weak decisions without changing game rules.
