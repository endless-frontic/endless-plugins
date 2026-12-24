# Endless Context Manager and Skill Router: what they do, and what the evaluation measured

The two Endless plugins target different failure modes of a long-horizon agent:

- **Endless Context Manager** (`endless-memory`) keeps useful evidence alive while the running context
  is shortened.
- **Skill Router** (`endless-math-physics`) lets the main agent load a specialized procedure when a
  step calls for one, instead of solving everything with one generic approach.

This page is a short excerpt of the *Endless Frontier* technical report
“Parallel Context Management and On-Demand Skill Routing for Long-Horizon Agents”
(December 2026). The full PDF is in
[`../technical-report/endless-context-manager-skill-router-2026-12.pdf`](../technical-report/endless-context-manager-skill-router-2026-12.pdf).
It is not a claim of official DeepSeek evaluation or endorsement.

## Endless Context Manager

A long-horizon agent may notice that an observation matters only after it has disappeared from the
context. Writing notes interrupts the main agent and requires it to anticipate what it will need
later; automatic compaction may then drop a detail whose relevance becomes clear only afterwards.
The report's framing:

> If the agent needs 32K tokens of exact evidence, copying those passages alone requires decoding at
> least 32K tokens.

Endless Context Manager delegates this work to a **long-lived subagent alongside the main agent** and
replaces compaction with selective pruning:

- **Advice.** By default the manager checks the current line of reasoning every eight steps. It reads
  up to 30 recent messages and tool results, subject to a 24,000-byte limit. If the evidence warrants
  a change of course, it can suggest a next step; repeated suggestions are filtered and the reminder
  is appended to the next model request as a user-role message.
- **Memory and claims.** A memory note records a finding worth reusing; a claim note records an
  assertion whose status may change. The manager can revise the Markdown notes once the active
  history has grown by one eighth of the context window since its last note update. The main agent
  sees a bounded index in the prompt prefix — title, type, status, one-line summary, and ID — and can
  open the full note.
- **Selective pruning.** A pass starts when new history since the last checkpoint fills 25% of the
  window or active history fills 70%; both counts exclude the system prefix and note index. The
  harness protects user instructions and the newest quarter of messages, keeps every tool call
  together with its results, archives the originals, and rejects overlapping edits or replacements
  that save no space. When occupancy reaches 78%, the next request may be delayed for pruning to
  finish. A replacement links back to the archived original, so the agent can recover an exact
  derivation instead of regenerating it.
- **KV-cache-aware batching.** Advice is appended at the tail, leaving the shared prefix intact.
  Memory and claim updates are written to disk in batches; the index is refreshed before the next
  step, alongside a pruning pass when possible, and the cache remains reusable up to the first
  changed token.

## Skill Router

Knowing the subject of a problem is only a first step toward choosing a method. A construction
problem calls for an explicit object; a physics calculation may need a model choice and a units
check. Each procedure is a short Markdown card describing when to use it, how to apply it, and what
to check before submission.

- At the start of a task the plugin supplies routing instructions and a catalog of eligible cards;
  a closed-book task excludes cards that require external sources. The agent can proceed directly
  when the next step is clear, search card descriptions, and call the `skill` tool to load a
  selected procedure. It can revisit the choice when the user changes the request or a new
  subproblem appears.
- Table 1 groups **42 cards** by category, including the dedicated `prl-bench-researcher` card
  under Physics. The **general library has 41 cards**, including the router. The **public package
  includes 34 cards**, with seven available separately through the optional external pack; the
  public router is named `endless-skill-router`. The dedicated PRL card is not part of the public
  package.
- **Router refinement.** Failed runs informed which instructions to revise. An earlier router asked
  the agent to load `claim-falsification` for proof tasks, but load logs showed the agent often never
  opened the card. Three checks were moved into the initial routing instructions: state the negation
  of the claim, test candidate counterexamples against every hypothesis, and identify any gap left in
  the proof.
- **PRL-Bench card.** Table 1 includes the dedicated `prl-bench-researcher` card under Physics; both
  skill configurations preload it on PRL-Bench.

## Evaluation setup

Four DeepSeek-V4.1-Flash configurations were compared on four benchmarks:

- **DSH**: the standard harness with native compaction.
- **Ours-Memory**: Endless Context Manager enabled.
- **Ours-Skill**: on-demand Skill Router routing except on PRL-Bench, where it preloads
  `prl-bench-researcher`.
- **Ours-Mem & Skill**: both plugins. Enabling both automatically turns off direct delivery of
  advice to the main agent while retaining note taking, claim tracking, and pruning.

BrokenArXiv 0926 has 53 problems worth 159 points; ArxivMath 0926 has 53 problems scored as correct
or incorrect; TCSExam construction has 20 Lean construction tasks scored by the official verifiers;
PRL-Bench has 60 physics tasks with 215 rubric subtasks. Each task starts in a fresh session at
maximum reasoning effort. Both MathArena benchmarks use `deepseek-v4.1-flash-1017` as the judge.

## Results

Reported scores, estimated cost per task in CNY, and recorded tokens per task in millions
(uncached input / output / cached input):

| Benchmark | Configuration | Score | Cost (CNY) | In / Out / Cached (M) |
|---|---|---:|---:|---|
| BrokenArXiv 0926 | DSH | 49.69% | 1.543 | 0.151 / 0.142 / 2.592 |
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
  Ours-Memory**, **8.9% for Ours-Skill**, and **11.8% for Ours-Mem & Skill**.
- Ours-Memory improves on DSH across all four benchmarks. It gives the highest ArxivMath accuracy
  (54.0%) and TCSExam mean reward (0.8991).
- Ours-Mem & Skill leads on BrokenArXiv 0926 (65.41%, 104 of 159 points — six three-point responses,
  43 two-point responses, and four zeros; most credit comes from partial answers) and PRL-Bench
  (88.85%); on TCSExam it scores 0.8739 and on ArxivMath it matches DSH at 45.28% (24 of 53).
- Estimated cost per task rises by **18.7%** for Ours-Memory, **24.3%** for Ours-Skill, and
  **24.4%** for Ours-Mem & Skill; missing background usage can understate the memory increase.

## Qualitative findings from the report

- The similar mean gains for the two memory configurations hide a reversal on the mathematics
  benchmarks: the combined configuration gains the most on BrokenArXiv 0926 (where identifying a
  proof gap earns credit), while Ours-Memory gains the most on ArxivMath (where only a correct final
  answer earns credit).
- On one graph problem, the final answer claimed that an exhaustive search had ruled out nine colors
  even though several checks had returned `unknown`. The last note index still recorded the exact
  maximum as unresolved, but the uncertainty disappeared from the conclusion — a case where the
  evidence survived in memory but not in the submitted claim.

## Caveats

- The evaluation used a fixed harness and the task-specific verifiers/judges described above; it is
  not an official leaderboard.
- The **skill evaluation used a 41-card general library plus the dedicated `prl-bench-researcher`
  card** preloaded on PRL-Bench; the public package bundles **34 cards plus an optional external
  pack** of the remaining seven general cards, and does not include the dedicated PRL card. Public
  scores may differ.
- The **memory evaluation used the internal 0.1-line bundle**, not the published public line; the
  public package should not be assumed score-equivalent to the evaluated artifact.
- The reported Ours-Mem & Skill TCSExam score covers 17 of the 20 tasks; graded-task coverage for
  PRL-Bench differs per configuration as described in the report. The graded subsets can differ
  across configurations because failures were used to refine routing instructions and the PRL skill
  choice was fixed in advance.
- Cost figures are estimates at DeepSeek peak rates, not billing statements.

## Links

- [Full technical report (PDF)](../technical-report/endless-context-manager-skill-router-2026-12.pdf)
- [arXiv:2612.22220](https://arxiv.org/abs/2612.22220) — paper version of the report
- [Endless Context Manager on npm](https://www.npmjs.com/package/endless-memory) ·
  [source](https://github.com/endless-frontic/endless-memory)
- [Skill Router on npm](https://www.npmjs.com/package/endless-math-physics) ·
  [source](https://github.com/endless-frontic/endless-math-physics)
- [Market index](https://endless-frontic.github.io/endless-plugins/market-index.json)
- [Install/enable guide](installing-in-dsh.md)
- Benchmark freeze provenance: [standalone-20261211](standalone-20261211.md)
