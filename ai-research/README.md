# Lords of Conquest AI research — initial tournament

Research code is separate from the live game. The game engines, gameplay settings, odds, economy, PWA cache, and playable UI are unchanged. All seats are controlled by research policies using the original engine, with seat rotations and no duel handicap. No strategy receives extra resources, extra actions or advance knowledge of battle rolls.

## Method and completed runs

| Stage | Games |
|---|---:|
| Initial 12-policy round robin, 100 matched maps, 2 seat rotations | 13,200 |
| Genetic search, 500 variants over 5 generations, 3 opponents, 4 maps per generation, both seats | 12,000 |
| Candidate selection, 15 candidates vs 4 opponents on 12 separate maps, both seats | 1,440 |
| Independent 16-policy duel round robin, 30 new maps, both seats | 7,200 |
| Independent four-player tournament, 80 maps, four seat rotations | 320 |
| Four alternate configurations, each 128 four-player games | 512 |
| **Total** | **34,672** |

34,641 games had a winner; 31 total-conquest games reached the 40-year cap without one. Draws count as no win in win-rate calculations. Training and tuning maps are separate from holdout maps. The first 132 games had a 20-year cap, but all ended before it. Remaining runs used 40 years.

Default configuration: 50 territories, Expert, High chance, six cities to win, random balanced territory allocation, small water, no islands, irregular shapes, high resources. The seat-neutral duel uses two externally controlled human-flagged seats to avoid setup handicaps; this does not alter the gameplay rules. All simulations use the engine's deterministic seeded battle resolution. Matchups share maps and rotate positions, not necessarily identical battle rolls because action sequences differ.

## Initial 12-profile tournament

| Policy | Wins | Win rate | 95% map-block bootstrap interval | Versus baseline |
|---|---:|---:|---:|---:|
| City Builder | 1702/2200 | 77.4% | 74.6%–79.8% | 64.5% |
| Economic | 1545/2200 | 70.2% | 68.0%–72.5% | 53.5% |
| Strategic | 1388/2200 | 63.1% | 61.0%–65.3% | 48.0% |
| Baseline | 1337/2200 | 60.8% | 57.4%–64.2% | — |
| Disruptor | 1334/2200 | 60.6% | 58.5%–63.0% | 45.5% |
| Aggressive | 1245/2200 | 56.6% | 54.4%–58.9% | 48.0% |
| Naval | 1042/2200 | 47.4% | 44.7%–50.0% | 39.0% |
| Siege Master | 970/2200 | 44.1% | 41.7%–46.4% | 36.0% |
| Expansionist | 931/2200 | 42.3% | 40.2%–44.5% | 33.0% |
| Conservative | 913/2200 | 41.5% | 38.6%–44.4% | 31.5% |
| Defensive | 754/2200 | 34.3% | 31.5%–37.3% | 29.0% |
| Random | 39/2200 | 1.8% | 1.1%–2.5% | 3.5% |

## Independent validation (all sixteen finalists)

| Policy | Duel win rate | Four-player win rate | Alternate-config pooled win rate |
|---|---:|---:|---:|
| Evolved-0-28 | 74.2% (668/900) | 46.3% (37/80) | 29.7% |
| City Builder | 72.7% (654/900) | 41.3% (33/80) | 28.1% |
| Evolved-3-18 | 71.4% (643/900) | 37.5% (30/80) | 28.9% |
| Evolved-1-16 | 70.2% (632/900) | 41.3% (33/80) | 26.6% |
| Evolved-3-54 | 69.7% (627/900) | 38.8% (31/80) | 28.1% |
| Economic | 62.7% (564/900) | 26.3% (21/80) | 26.6% |
| Baseline | 60.9% (548/900) | 13.8% (11/80) | 16.4% |
| Strategic | 55.4% (499/900) | 25.0% (20/80) | 28.9% |
| Disruptor | 48.9% (440/900) | 23.8% (19/80) | 24.2% |
| Aggressive | 47.7% (429/900) | 27.5% (22/80) | 29.7% |
| Naval | 38.3% (345/900) | 16.3% (13/80) | 16.4% |
| Siege Master | 37.6% (338/900) | 20.0% (16/80) | 18.0% |
| Expansionist | 32.9% (296/900) | 16.3% (13/80) | 30.5% |
| Conservative | 30.9% (278/900) | 12.5% (10/80) | 16.4% |
| Defensive | 23.2% (209/900) | 13.8% (11/80) | 26.6% |
| Random | 3.3% (30/900) | 0.0% (0/80) | 0.8% |

The leading default-game candidate is **Evolved-0-28**, with 668/900 duel wins (74.2%; nominal map-block 95% interval 71.7–76.9%) and 37/80 four-player wins (46.3%; nominal block-bootstrap 95% interval 37.5–55.0%). City Builder has 654/900 duel wins and 33/80 four-player wins; overlapping intervals mean the precise ordering is uncertain. The incumbent baseline has 548/900 duel wins and 11/80 four-player wins. Evolved-0-28 wins 37/60 direct holdout duels against baseline. Its direct holdout duel record against City Builder is 31/60.

### Leading profile weights

```json
{
  "economy": 1.5486,
  "land": 1.2295,
  "defense": 0.8017,
  "risk": 0.7736,
  "city": 2.8024,
  "siege": 0.5536,
  "naval": 0.7441,
  "stock": 0.8287,
  "disrupt": 1.5917,
  "threat": 0.9754,
  "advance": 1.2055,
  "save": 0.8932,
  "pass": 0.6662
}
```

These are heuristic scoring weights, not a trained neural network or a multi-turn search algorithm. The genetic algorithm combines and mutates weights for legal choices in all five decision areas. The first generation's exact population was reconstructed and its top three were checked against the recorded output before retaining twenty parents for later generations. Each generation used 100 candidates with four new training maps; only 24 games per candidate at screening, so the selection stage and independent holdout are essential.

## Alternate configurations

| Scenario | Completed | Leader by actual wins | Candidate wins | Baseline wins |
|---|---:|---|---:|---:|
| Short city game, selected territories | 128/128 | Strategic (12/32) | 8/32 | 5/32 |
| Island-rich naval game | 128/128 | Evolved-3-18 (13/32) | 12/32 | 6/32 |
| Total conquest | 97/128 | Aggressive (12/32) | 9/32 | 5/32 |
| Low chance | 128/128 | Expansionist (11/32) | 9/32 | 5/32 |

City-focused policies are strong under the default objective; the Aggressive policy led actual wins under total conquest. The stress tests are small (32 games per policy per configuration) and change multiple settings at once. No causal attribution to a single parameter is warranted.

## Reproduce

Run in Node from the repository root. `ai-strategies.js` defines profiles and weight-based decisions; `ai-research/ai-tournament.js` exports `simulate`, `roundRobin`, `versus`, `summary`, and a general pilot/full runner. `ai-research/ai-evolution.js` exports `population`, `select`, `generation` for the recorded staged genetic search; `ai-research/ai-multiplayer.js` exports balanced `blocks` and block-bootstrap intervals. The exact recorded finalists, configurations, seeds, aggregate matchups and most individual game outcomes are in the JSON files in this directory. The generic `node ai-research/ai-tournament.js full` command is a separate generic run, not an exact reproduction of the staged run; reproduce the recorded phases with the saved inputs and exported functions.

## Next step / deployment decision

Keep the playable game's existing difficulty logic unchanged for now. Evolved-0-28 is the leading candidate for default Expert games, but the results do not establish nine monotonic difficulty tiers or a universal champion. Several top strategies are statistically close and alternate objectives produce rank reversals. Validate difficulty tiers using common benchmark opponents, separate maps, and the actual game configuration; compare levels 5–9 directly and verify lower levels are progressively weaker without cheating. Consider objective-dependent strategy selection, especially for total conquest. No in-game policy integration has been performed in this research stage.

## Historical results
Earlier training, evolution, holdout, difficulty and adaptive experiment JSON files are preserved in [archive/](archive/README.md). The latest recalibration results remain here. All archived data is unchanged.
