# Context Manager and Math-Physics Skills: what they do, and what the evaluation measured

The two Endless plugins target different failure modes of a long-horizon agent:

- **Context Manager** (`endless-memory`) keeps useful evidence alive while the running context is
  shortened.
- **Math-Physics Skills** (`endless-math-physics`) helps the agent choose a suitable procedure for a
  mathematics, physics, or Lean task instead of solving everything with one generic approach.

This page is a short, user-facing excerpt of the *Endless Frontier* technical report
“Runtime Parallel Context Managing and Skill Routing for Long-Horizon Agents”
(December 2026; evaluation package described there). It is not a claim of official DeepSeek
evaluation or endorsement.

## Context Manager

A long-horizon task often depends on details from earlier steps. The usual approach combines memory
tools with automatic compaction, but every explicit memory call adds tokens and interrupts the main
agent, and a compaction summary may drop a finding whose importance only becomes clear later. The
paper's observation is direct:

> When automatic compaction runs before the agent has recorded a key finding, that finding can be
> lost. Compaction rewrites the history as a summary, and the model must decode every token in that
> summary.

Context Manager runs a **long-lived background agent alongside the main agent** and replaces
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

## Math-Physics Skills

Knowing the subject of a problem is only a first step toward choosing a method. A construction
problem needs an explicit object; a physics calculation may need a model choice and a units check.
Each procedure is represented as a short Markdown skill card that says when to use it, what to do,
and what to check before returning an answer.

- At session start the plugin gives the main agent routing instructions and a catalog of available
  skills; a closed-book task excludes cards that require external sources.
- The agent decides whether it needs a skill; if so it calls the `skill` tool to load one card,
  otherwise it continues directly, and it can revisit the choice when the task changes.
- The **evaluation library has 41 cards** (including the router). The **public package bundles 34
  cards**; seven further cards can be installed separately as an external pack and are selected by
  the same router.

## Measured effects

Each plugin was evaluated separately against the same **DeepSeek-V4.1-Flash** baseline with native
DSH compaction. Scores are from the technical report:

| Benchmark | DSH baseline | + Context Manager | + Skill Router |
|---|---:|---:|---:|
| BrokenArxiv0926 (share of 159 points) | 49.69% | 55.28% | **59.71%** |
| ArxivMath 0926 (accuracy) | 45.28% | **54.0%** | 49.05% |
| TCSExam construction (mean verifier reward) | 0.8013 | **0.8991** | 0.8221 |
| Mean relative gain over DSH | — | **+14.2%** | **+10.4%** |

Estimated cost per task on the same equal-weight basis rises by **6.0%** for the context manager and
**33.6%** for skill routing; the largest single increase is skill routing on TCSExam construction
(7.304 → 12.5 CNY per task). Background calls are not separately itemized in the logged tokens, so
the memory estimate may understate its true cost.

The tool-level way to read this: the context manager is the stronger choice when the risk is losing
earlier evidence or overflow; the skill router is the stronger choice when the risk is choosing the
wrong method. They are independent and can be enabled together.

## Caveats

- The evaluation used a fixed harness (native DSH compaction), one judge model for the two
  MathArena benchmarks, and the task-specific verifiers for TCSExam construction; it is not an
  official leaderboard.
- The **skill evaluation used 41 cards**, while the public package bundles **34 cards plus an
  optional external pack** of the remaining seven; public scores may differ. The **memory evaluation
  used the internal 0.1-line bundle**, not the published 0.2 line. Neither public package should be
  assumed score-equivalent to the evaluated artifact.
- Cost figures are estimates at DeepSeek peak rates; timeouts and retries were handled by the runner
  as described in the report.

## Links

- [Context Manager on npm](https://www.npmjs.com/package/endless-memory) ·
  [source](https://github.com/libertywing/endless-memory)
- [Math-Physics Skills on npm](https://www.npmjs.com/package/endless-math-physics) ·
  [source](https://github.com/libertywing/endless-math-physics)
- [Market index](https://libertywing.github.io/endless-plugins/market-index.json)
- Benchmark freeze provenance: [standalone-20261211](standalone-20261211.md)
