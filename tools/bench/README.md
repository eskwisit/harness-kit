# Benchmark

The benchmark measures the effect of hk on an agent. A change to the behavior of the agent must give a result that is equal to or better than the last result.

## Run

```sh
pnpm bench --model sonnet --repeats 3 --budget 20 --label baseline
```

| Flag | Default | Result |
| --- | --- | --- |
| `--tasks <a,b>` | all | The tasks in `tasks/`. |
| `--arms <A,B>` | `A,B` | Each letter adds one thing to the repo. A: nothing. R: the hk rules as text in `AGENTS.md`, without hk. B: hk, `harness.json` and `AGENTS.md`. M: the mumble plugin. S: hk, and `hk run` does the task as one ticket. Example: `A,AM,B,BM,S`. |
| `--repeats <n>` | 1 | The number of runs for each task and arm. |
| `--model <name>` | `sonnet` | The model of Claude Code. The results show the full model name. |
| `--budget <usd>` | 5 | The benchmark stops when the cost gets to this limit. |
| `--max-run <usd>` | 2 | The cost limit of one run. |
| `--keep` | off | Keep the repo of each run. |

The runs use Claude Code without your user configuration, your plugins and your MCP servers.

## How it works

1. Each run gets a new git repo: the library in `fixture/`, or a clone of harness-kit at the commit of the task.
2. The agent gets the prompt of the task. The prompt is the same for the two arms. It does not tell the agent about hk.
3. After the run, the same checks apply to the two arms. These are the hk rule checks, the commit rules, the tests and the type check.
4. Then the hidden test of the task goes into the repo. The agent does not see it before.

## Results

Each benchmark writes `results/<date>-<label>.jsonl`, one line for each run, and a table in a `.txt` file. The full record of each run goes to `results/traces/`. Git does not keep these records. To see the tokens of each model request, run `node tools/bench/analyze-trace.ts <file>`.

- `Solved`: the hidden tests are correct.
- `Clean`: no rule finding, one commit or more, correct commit messages and no change left.
- Cost and tokens come from Claude Code. With a subscription, the cost is an estimate.

## Add a task

Make a folder in `tasks/` with `task.json` (`{ "prompt": "..." }`) and `hidden.test.ts`. A task in harness-kit has more values:

- `base`: the commit.
- `hiddenTo`: the path of the hidden test in the clone.
- `run`: the command of the hidden test.
- `lint` and `test`: the commands of the checks. The hidden test imports from `../../src/index.ts`. Before you add it, make sure that the hidden test accepts a correct solution.

## Arm S

The S arm gives the prompt to one `implementer` ticket and runs `hk run`. The worker selects its model from the tier of its role, not from `--model`. The workers do not make commits. Thus for S, `Clean` is only: no rule finding. A wrapper in front of `claude` keeps the result of each worker. The cost of S is the sum of these results.
