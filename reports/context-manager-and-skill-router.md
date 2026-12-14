# Endless Context Manager and Skill Router: what they do, and what the evaluation measured

The two Endless plugins target different failure modes of a long-horizon agent:

- **Endless Context Manager** (`endless-memory`) keeps useful evidence alive while the running context
  is shortened.
- **Skill Router** (`endless-math-physics`) helps the agent choose a suitable procedure for a
  mathematics, physics, Lean, or theoretical-CS task instead of solving everything with one generic
  approach.

This page is a short, user-facing excerpt of the *Endless Frontier* technical report
“Runtime Parallel Context Managing and Skill Routing for Long-Horizon Agents”
(December 2026). It is not a claim of official DeepSeek evaluation or endorsement.

## Endless Context Manager

A long-horizon task often depends on details from earlier steps. The usual approach combines memory
tools with automatic compaction, but every explicit memory call adds tokens and interrupts the main
agent, and a compaction summary may drop a finding whose importance only becomes clear later. The
report's observation is direct:

> When automatic compaction runs before the agent has recorded a key finding, that finding can be
> lost. Compaction rewrites the history as a summary, and the model must decode every token in that
> summary.

Endless Context Manager runs a **long-lived background agent alongside the main agent** and replaces
compaction with selective pruning:

- **Advice.** By default it checks the main agent's reasoning every eight steps, using up to 30
  recent messages and tool results (24,000 bytes). It records the current claim and can suggest a
  next step when the evidence calls for one. Duplicate suggestions are filtered; a new one arrives
  as a user-role reminder on the next model request.
- **Memory and claims.** The manager maintains per-session Markdown notes and a claim log. The main
  agent sees a bounded index in the prompt prefix — title, type, status, one-line summary, and ID —
  and can open a full note when needed.
- **Selective pruning.** A pass is due when new tokens since the last checkpoint reach 25% of the
  usable window or total occupancy reaches 70%. The harness protects user instructions and the newest
  quarter of messages, keeps every tool call together with its result, archives every replaced span,
  and leaves a pointer to the archived original. When occupancy reaches 78%, the next model request
  may be delayed to give pruning time to free space.
- **KV-cache-aware batching.** Advice is appended at the tail so the shared prefix stays reusable;
  memory and claim updates are written between pruning checkpoints and the index is refreshed in the
  same update as the pruned spans.

## Skill Router

Knowing the subject of a problem is only a first step toward choosing a method. A construction
problem calls for an explicit object that satisfies the constraints; a physics calculation may need a
model choice and a units check. Each procedure is represented as a short Markdown skill card that
says when to use it, what to do, and what to check before returning an answer.

- At session start the plugin gives the main agent routing instructions and a catalog of available
  skills; a closed-book task excludes cards that require external sources.
- The agent decides whether it needs a skill; if so it calls the `skill` tool to load one card,
  otherwise it continues directly, and it can revisit the choice when the task changes.
- The **evaluation library has 41 cards** (including the router). The **public package bundles 34
  cards**; seven further cards can be installed separately as an external pack and are selected by
  the same router, named `endless-skill-router`.

## Evaluation setup

Four DeepSeek-V4.1-Flash configurations were compared on four benchmarks:

- **DSH**: the standard harness with native compaction.
- **Ours-Memory**: Endless Context Manager enabled.
- **Ours-Skill**: the Skill Router. It routes on both MathArena benchmarks and TCSExam, and loads a
  preselected `prl-bench-researcher` card on PRL-Bench.
- **Ours-Mem & Skill**: both plugins; direct delivery of advice to the main agent is disabled.

BrokenArxiv0926 has 53 problems worth 159 points; ArxivMath 0926 has 53 problems scored as correct or
incorrect; TCSExam construction has 20 Lean construction tasks scored by the official verifiers;
PRL-Bench has 60 physics tasks with 215 rubric subtasks. The solver starts every task in a fresh
session at maximum reasoning effort. Both MathArena benchmarks use `deepseek-v4.1-flash-1017` as the
judge.

## Results

Reported scores, estimated cost per task in CNY, and recorded tokens per task in millions
(uncached input / output / cached input):

| Benchmark | Configuration | Score | Cost (CNY) | In / Out / Cached (M) |
|---|---|---:|---:|---|
| BrokenArxiv0926 | DSH | 49.69% | 1.543 | 0.151 / 0.142 / 2.592 |
| | Ours-Memory | 55.28% | 1.800 | 0.184 / 0.165 / 2.870 |
| | Ours-Skill | 59.71% | 1.701 | 0.175 / 0.149 / 3.943 |
| | Ours-Mem & Skill | **65.41%** | 1.577 | 0.111 / 0.156 / 2.650 |
| ArxivMath 0926 | DSH | 45.28% | 2.213 | 0.255 / 0.184 / 5.719 |
| | Ours-Memory | **54.0%** | 2.159 | 0.242 / 0.185 / 4.893 |
| | Ours-Skill | 49.05% | 2.645 | 0.336 / 0.205 / 8.249 |
| | Ours-Mem & Skill | 45.28% | 2.832 | 0.288 / 0.221 / 12.297 |
| TCSExam construction | DSH | 0.8013 | 7.304 | 1.009 / 0.338 / 64.638 |
| | Ours-Memory | **0.8991** | 7.579 | 1.575 / 0.397 / 31.283 |
| | Ours-Skill | 0.8221 | 12.5 | 3.113 / 0.417 / 73.395 |
| | Ours-Mem & Skill | 0.8739 | 9.508 | 1.236 / 0.537 / 68.385 |
| PRL-Bench | DSH | 83.40% | 3.127 | 0.080 / 0.231 / 27.937 |
| | Ours-Memory | 86.49% | 4.909 | 0.594 / 0.373 / 18.469 |
| | Ours-Skill | 87.32% | 3.012 | 0.074 / 0.237 / 24.217 |
| | Ours-Mem & Skill | **88.85%** | 4.295 | 0.502 / 0.279 / 26.564 |

Headline numbers from the report:

- Weighting the four benchmarks equally, the mean relative gains over DSH are **11.6% for
  Ours-Memory**, **8.9% for Ours-Skill**, and **11.8% for Ours-Mem & Skill** with current grading
  coverage.
- Ours-Memory gives the highest ArxivMath accuracy (54.0%) and TCSExam mean reward (0.8991).
- Ours-Skill gives the highest standalone BrokenArxiv score (59.71%) and PRL-Bench score (87.32%).
- Ours-Mem & Skill gives the highest overall BrokenArxiv (65.41%, 104 of 159 points) and PRL-Bench
  (88.85%) scores, while matching DSH on ArxivMath (45.28%).
- Estimated cost per task rises by **18.7%** for Ours-Memory, **24.3%** for Ours-Skill, and **24.4%**
  for Ours-Mem & Skill; missing background usage can understate the memory cost.

## Caveats

- The evaluation used a fixed harness and the task-specific verifiers/judges described above; it is
  not an official leaderboard.
- The **skill evaluation used 41 cards**, while the public package bundles **34 cards plus an
  optional external pack** of the remaining seven; the Ours-Skill PRL result also uses the
  evaluation-only `prl-bench-researcher` card. Public scores may differ.
- The **memory evaluation used the internal 0.1-line bundle**, not the published public line; the
  public package should not be assumed score-equivalent to the evaluated artifact.
- The reported Ours-Mem & Skill TCSExam score covers 17 of the 20 tasks; graded-task coverage for
  PRL-Bench differs per configuration as described in the report.
- Cost figures are estimates at DeepSeek peak rates, not billing statements.

## Links

- [Endless Context Manager on npm](https://www.npmjs.com/package/endless-memory) ·
  [source](https://github.com/libertywing/endless-memory)
- [Skill Router on npm](https://www.npmjs.com/package/endless-math-physics) ·
  [source](https://github.com/libertywing/endless-math-physics)
- [Market index](https://libertywing.github.io/endless-plugins/market-index.json)
- [Install/enable guide](installing-in-dsh.md)
- Benchmark freeze provenance: [standalone-20261211](standalone-20261211.md)
