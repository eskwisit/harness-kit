# Benchmark

The benchmark measures the effect of hk on an agent. A change to the behavior of the agent must give a result that is equal to or better than the last result.

## Run

```sh
pnpm bench --repeats 3 --budget 20 --label baseline
```

| Flag | Default | Result |
| --- | --- | --- |
| `--tasks <a,b>` | all | The tasks in `tasks/`. |
| `--arms <A,B>` | `A,B` | Each letter adds one thing to the repo. A: nothing. R: the hk rules and the gotchas of the task as text in `AGENTS.md`, without hk. B: hk, `harness.json`, `AGENTS.md`, the gotchas of the task in the notes tree and the hooks of `packages/gate`. M: the mumble plugin with the `ste` voice. U: the mumble plugin with the `ultra` voice. C: the caveman plugin (give `--caveman <dir>` or `CAVEMAN_DIR`). In `claude -p`, caveman does not start without `CAVEMAN_DEFAULT_MODE`, so arm C sets it to `caveman`. S: hk, and `hk run` does the task as one ticket. Example: `A,AM,B,BM,S`. |
| `--repeats <n>` | 1 | The number of runs for each task and arm. |
| `--model <name>` | none | The model of Claude Code. Without it, Claude Code uses its default model. The results show the full model name. |
| `--budget <usd>` | 5 | The benchmark stops when the cost gets to this limit. |
| `--max-run <usd>` | 2 | The cost limit of one run. |
| `--keep` | off | Keep the repo of each run. |

The runs use Claude Code without your user configuration, your plugins and your MCP servers. To use a different account, set `CLAUDE_CONFIG_DIR` or `CLAUDE_CODE_OAUTH_TOKEN`. The results show the login method and the plan, not the email.

## How it works

1. Each run gets a new git repo: the library in `fixture/`, or a clone of harness-kit at the commit of the task.
2. The agent gets the prompt of the task. The prompt is the same for the two arms. It does not tell the agent about hk.
3. After the run, the same checks apply to the two arms. These are the hk rule checks, the commit rules, the tests and the type check.
4. Then the hidden test of the task goes into the repo. The agent does not see it before.

## Results

Each benchmark writes `results/<date>-<label>.jsonl`, one line for each run, and a table in a `.txt` file. The full record of each run goes to `results/traces/`. Git does not keep the files in that folder. To see the tokens of each model request, run `node tools/bench/analyze-trace.ts <file>`.

- `Solved`: the runs where the hidden tests are correct, out of all runs.
- `Suite`: the runs where the tests and the type check of the repo are correct after the run. The hk rules do not change this value.
- `Clean`: no rule finding, one commit or more, correct commit messages and no change left.
- Cost and tokens come from Claude Code. With a subscription, the cost is an estimate.

## Add a task

Make a folder in `tasks/` with `task.json` (`{ "prompt": "..." }`) and `hidden.test.ts`. The files in `seed/` go on top of the fixture. The `gotchas` value (`[{ "text", "path" }]`) goes to arms R and B. A task with `facts` (a list of regexes) has no hidden test: each fact must be in the last reply. A task in harness-kit has more values. `base` is the commit, and `hiddenTo` is the path of the hidden test in the clone. `run` is the command of the hidden test. `lint` and `test` are the commands of the checks.

The hidden test imports from `../../src/index.ts`. Before you add it, make sure that the hidden test accepts a correct solution.

## Arm S

The S arm gives the prompt to one `implementer` ticket and runs `hk run`. The worker selects its model from the tier of its role, not from `--model`. The workers do not make commits. Thus for S, `Clean` is only: no rule finding. A wrapper in front of `claude` keeps the result of each worker. The cost of S is the sum of these results.

## Proof of value

The `trap-*` tasks have a rule of the repo that the prompt does not tell. A gotcha tells it. We wrote these limits before the first run:

```sh
pnpm bench --tasks add-duration,add-slug,fix-split,trap-registry,trap-separator,trap-tax --arms A,R,B,S --repeats 5 --budget 40 --label value
```

1. Value: on the trap tasks, B has 4 correct runs or more above A, of 15 runs.
2. No harm: on the other tasks, B has at most 1 correct run below A. On all tasks, the `Suite` of B is at most 1 run below A.
3. Supply: on the trap tasks, B has as many correct runs as R or more. We tell that hk is better than text only when B has 3 correct runs or more above R.
4. Cost: we give the cost of B divided by the cost of A. The limit is 1.4.

The proof is correct only when 1 and 2 are correct. Then we make a release.

The first run (`results/2026-12-09-12-13-value.txt`) got only the minimum of limit 1. In `trap-tax` and `trap-registry`, the code showed the rule, so A got the solution without the gotcha. Thus the second version of these tasks does not show the rule in the code. The limits do not change.

Bias: we wrote the traps and the gotchas, and each gotcha tells the solution. Thus the test measures the supply of known rules, not the discovery of new rules. The results show each task.

## Voice: mumble and caveman

The `log-fix` and `json-data` tasks give a large tool output. The `explain-*` tasks give a long reply and no file change. We wrote these limits before the first run:

```sh
pnpm bench --tasks log-fix,json-data,explain-split,explain-format --arms A,M,U,C --repeats 3 --budget 8 --caveman <dir> --label voice
```

1. Cut: on the `explain-*` tasks, each voice arm has 30% fewer reply words than A, or less.
2. No harm: on each pair of tasks, each voice arm has at most 1 correct run below A, of 6 runs.
3. Better than caveman: M or U costs 10% less than C on all tasks. It has as many correct runs as C or more.
