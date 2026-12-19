# Adaptive AI research — objective-aware champion

## Decision

Recommend the research-only **Adaptive champion**: use Measured for total conquest and retain the original Evolved-0-28 weights and scoring for every city-based objective. The broader adaptations were explored but did not consistently beat the original champion; do not activate those indiscriminately. No live engine, rules, odds, setup handicaps, UI or PWA changes have been made.

## Method

Four candidates: Measured (moderate objective and state adaptation), Mobilize (greater naval and siege emphasis), Pressure (aggressive expansion and disruption), Objective-only (objective-dependent weights without state-dependent score adjustments). Signals use visible game state only: victory target, geography, resource availability, chance setting, opponent city counts, territory dominance and year. All legal candidates, resources, action limits and game RNG remain unchanged.

| Stage | Maps | Games |
|---|---:|---:|
| Four-policy screening | 24 | 384 |
| Two-finalist independent duel holdout | 72 | 576 |
| Two-finalist plus champion independent four-player holdout | 48 | 576 |
| Measured vs champion independent conquest confirmation | 12 | 96 |
| **Total** | **156** | **1,632** |

Maps and seat rotations are shared within comparisons. Screening used four maps per scenario, duels used 12 fresh maps per scenario, four-player holdout used eight fresh maps per scenario, confirmation used another 12 conquest maps. Duels compare each policy to the original champion and a scenario-specific benchmark (Aggressive for conquest, Naval for naval, Expansionist for low chance, City Builder otherwise). Four-player games compare a single candidate or champion against the same Baseline/Aggressive/City Builder roster. All seats are externally controlled; actual human/computer handicaps are not tested. Wins are actual victories; capped games are draws and count as no win.

All scenarios inherit the difficulty research configurations, with an additional low-abundance scenario and **80-year cap for conquest**, versus 40 years for other scenarios. The longer cap is identical for all policies within conquest tests, but means completion rates cannot be directly compared to the earlier 40-year study.

## Independent duel results

Direct games against champion, each candidate 24 games per scenario. Other-opponent games also recorded in JSON.

| Scenario | Measured wins | Objective-only wins |
|---|---:|---:|
| Default | 12/24 | 12/24 |
| Short city game | 13/24 | 14/24 |
| Naval | 11/24 | 12/24 |
| Scarce resources | 14/24 | 12/24 |
| Low chance | 11/24 | 12/24 |
| Total conquest | 13/24 (5 draws) | 15/24 (4 draws) |

Against Aggressive in conquest, Measured won 11/24 (1 draw), Objective-only 5/24 (3 draws). Across both conquest opponents Measured won 24/48 versus Objective-only 20/48. The independent duel results alone are not decisive.

## Independent four-player results

All policies played 32 games per scenario with the same roster and maps.

| Scenario | Champion | Measured | Objective-only |
|---|---:|---:|---:|
| Default | 12/32 | 12/32 | 12/32 |
| Short city game | 12/32 | 13/32 | 14/32 |
| Naval | 15/32 | 13/32 | 15/32 |
| Scarce resources | 12/32 | 10/32 | 12/32 |
| Low chance | 7/32 | 9/32 | 7/32 |
| Total conquest | 6/32 | 17/32 | 9/32 |

Conquest Measured held a mean 31.22 of 50 territories at game end versus champion 13.66. The first conquest four-player holdout had 64/96 completed games.

## Independent confirmation (conquest only)

| Metric | Original champion | Measured |
|---|---:|---:|
| Games | 48 | 48 |
| Wins | 4 (8.3%) | 22 (45.8%) |
| Losses | 22 | 11 |
| Draws at 80 years | 22 | 15 |
| Mean final territory count | 7.92 | 28.35 |

The matched-map difference in win rate is +37.5 percentage points, nominal paired map-block bootstrap 95% interval +18.75 to +54.17 points (2,000 resamples). Confirmation maps were new and not used in earlier screening or selection. Across both four-player conquest tests the champion won 10/80 (12.5%) and Measured 39/80 (48.75%); this pooled descriptive estimate includes the holdout used to select the policy. The confirmation test is the cleaner estimate. Many conquest games still hit the 80-year cap. Results are specific to the tested roster and settings; no universal performance claim.

## Implementation and verification

The research scorer accepts optional adaptive weights and score adjustment hooks. `ai-research/ai-adaptive.js` exports four candidates, a reproducible tournament and an evidence-gated `recommended(name,randomRate)` policy. It selects Measured only for total conquest, otherwise exactly the original champion. The randomRate parameter supports future difficulty research; the nine-level ladder has not been recalibrated for this policy.

22 additional runtime assertions passed: six objective-switch equivalence tests, six deterministic repeatability tests, six original-policy equivalence tests against the pre-adaptive scorer, schedule and analysis checks, duplicate-match rejection and invalid error-rate rejection. All research games were executed with the retrieved engine source in a JavaScript runtime; no browser or live gameplay regression testing was performed. Smoke games are excluded from the tournament total.

Reproduce from repository root: `node ai-research/ai-adaptive.js conquest train 4`, `node ai-research/ai-adaptive.js conquest holdout 12 Measured,Objective-only`, `node ai-research/ai-adaptive.js conquest four 8 Measured,Objective-only four`, `node ai-research/ai-adaptive.js conquest confirm 12 Measured four`. Substitute default, short, naval, scarce or low for other scenarios (confirmation was conquest only). The paired confirmation interval is recorded in the confirmation JSON; the general analyzer reports individual nominal map-block intervals. JSON files preserve every match's seed, seat order, outcome, year and end-state land/city counts.

## Next step

Recalibrate difficulty for the objective-gated champion on new maps, explicitly test total conquest, use weak and medium-strength opponents in multiplayer to avoid floor effects, and evaluate actual human/computer handicap interaction. Consider reducing stalemates without changing rules by improving endgame mobility, attack prioritization and resource usage. Only integrate into the playable game after calibration and regression testing.
