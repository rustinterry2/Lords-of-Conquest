# AI difficulty calibration — research only

## Decision

The revised nine-level ladder is a promising **default duel candidate**, not yet a universally validated difficulty system. Do not deploy it to the playable game yet. No live engine, UI, PWA, odds, economy, or existing difficulty handicap changes were made.

The same Evolved-0-28 heuristic policy is used at every level; on a specified proportion of decisions, the policy instead chooses a uniformly random legal candidate. A separate deterministic decision RNG controls that choice; the original game RNG, resources and legal action rules are unchanged. Level 9 uses the unmodified champion. The rates below were chosen after inspecting the initial calibration results, then frozen before independent validation. These are decision-error probabilities, not probabilities of losing battles.

## Results

| Stage | Unique maps | Games |
|---|---:|---:|
| Initial calibration | 12 | 1,056 |
| Revised independent duel holdout | 16 | 1,408 |
| Revised independent four-player holdout | 24 | 864 |
| Four exploratory alternate configurations | 16 | 576 |
| **Total** | **68** | **3,904** |

Duel benchmarks: Random, Defensive, Baseline, City Builder; two rotated seats per map and opponent. Each adjacent pair also plays both seats on every map. Four-player benchmark roster: one candidate, Baseline, City Builder and Aggressive, four seat rotations. Same map across candidates; no human/computer duel handicap because all seats are externally controlled. All runs cap at 40 years; draws count as no wins. Default config is the prior research default: 50 territories, Expert, High chance, six cities, random territory assignment, small water, no islands, irregular shapes, high resources.

| Level | Initial error | Revised error | Revised duel wins / 128 | Duel rate | Higher vs predecessor (32 games) | Four-player wins / 96 | Four-player rate |
|---|---:|---:|---:|---:|---:|---:|---:|
| 1 | 95% | 95% | 25 | 19.5% | — | 0 | 0.0% |
| 2 | 80% | 85% | 31 | 24.2% | 21–11 | 0 | 0.0% |
| 3 | 65% | 75% | 38 | 29.7% | 20–12 | 2 | 2.1% |
| 4 | 50% | 65% | 48 | 37.5% | 19–13 | 6 | 6.3% |
| 5 | 35% | 53% | 55 | 43.0% | 21–11 | 5 | 5.2% |
| 6 | 23% | 40% | 70 | 54.7% | 18–14 | 14 | 14.6% |
| 7 | 12% | 28% | 76 | 59.4% | 19–13 | 26 | 27.1% |
| 8 | 5% | 15% | 88 | 68.8% | 22–10 | 29 | 30.2% |
| 9 | 0% | 0% | 96 | 75.0% | 18–14 | 41 | 42.7% |

Initial ladder plateaued at high difficulties (benchmark rates for 6–9: 72.9%, 75.0%, 71.9%, 76.0%). Revised ladder strictly increases on the independent duel benchmark, and every adjacent higher level won a majority head-to-head. Map-block bootstrap 95% intervals for adjacent benchmark differences exclude zero only for levels 3 vs 2, 4 vs 3 and 6 vs 5 (nominal, unadjusted). Thus not all nine levels are statistically distinguishable. Multiplayer levels 1 and 2 both won zero, and 4 marginally outperformed 5. A fixed strong opponent roster creates a floor effect. The upper levels 6–9 rise consistently in multiplayer, but 7 vs 8 is uncertain.

## Exploratory stress tests

Four maps, 16 games per level per configuration (144 games per configuration). Very small samples.

| Configuration | Finished | Level 9 wins | Leading level |
|---|---:|---:|---|
| Three cities, selected territories | 144/144 | 8/16 | 9 (8/16) |
| Large water, lots of islands | 144/144 | 5/16 | 9 (5/16) |
| Total conquest | 16/144 | 0/16 | All candidate levels tied at zero |
| Low chance | 144/144 | 2/16 | 8 (4/16) |

All 16 completed total-conquest games were won by benchmark opponents, not candidates. The remaining 128 were capped. City-oriented weights do not generalize to total conquest; the draw rate makes this configuration unsuitable for tier calibration with the current objective policy and cap. Low chance also warrants separate validation.

## Verification and reproduction

Run from the repository root with Node: `node ai-research/ai-difficulty.js calibration 12`, `node ai-research/ai-difficulty.js holdout 16`, `node ai-research/ai-difficulty.js multiplayer 24`, `node ai-research/ai-difficulty.js stress 4 short` (also naval, conquest, low). Recorded batch JSON files include seeds, seat order, winners, configs and rates; combined summaries appear in the final batch of each split. The first multiplayer batch predates a reporting-only fix; per-opponent rates there merely reflect co-presence in the fixed roster, and adjacent duel comparisons are not applicable to multiplayer. The later combined summary corrects those fields.

The research code was executed in a JavaScript runtime using authenticated GitHub source retrieval; the local git clone could not resolve github.com. Sixteen additional smoke assertions passed: three seeded historical-policy equivalence checks against the prior commit, three repeatability checks, three zero-error equivalence checks, three 100%-error equivalence checks, schedule counts, analysis and duplicate-match rejection. These are research tests, not browser/PWA or live gameplay regression tests. Smoke games are excluded from the 3,904 tournament count.

## Next research step

Use objective-dependent policies (especially land/expansion/conquest weights for total conquest), then recalibrate on fresh maps with balanced benchmarks that include weak opponents and direct multiplayer comparisons among levels. Separate difficulty error from strategy quality; consider phase-specific errors or choosing among top-ranked actions rather than uniformly random legal actions to produce believable weaker AI. Validate actual human/computer setup and handicap interaction separately before deployment. No claim that the nine levels are universal or deployment-ready.
