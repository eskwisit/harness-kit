# Benchmarks

Claude Sonnet, 15 runs for each arm, three tasks with traps ([results](../tools/bench/results/2026-12-09-13-11-value-traps2.txt), [bench tool](../tools/bench/README.md)):

| Arm | Done | Clean | Gate errors | Cost | Input tokens |
| --- | --- | --- | --- | --- | --- |
| No hk | 5/15 | 0% | 2.3 | $0.063 | 95k |
| Rules text only | 15/15 | 33% | 1.3 | $0.064 | |
| hk hooks | 15/15 | 100% | 0 | $0.075 | 138k |
| `hk run` | 12/15 | 100% | 0 | $0.041 | 64k |

- With hk, each result passes the gate. Without hk, each run has 2.3 gate errors that you must then correct.
- `hk run` costs 35% less than no hk and uses 33% fewer input tokens.
- The hooks add 19% cost and 0.1 minutes to each run, but they remove the work to correct the gate errors.
- Voice, 12 runs for each arm ([results](../tools/bench/results/2026-12-09-17-47-voice.txt)): `ultra` gives 43% fewer reply words and 19% fewer output tokens. `ste` gives 34% fewer words. All arms did 12 of 12 tasks.
