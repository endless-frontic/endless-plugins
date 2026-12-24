# Technical reports

English | [中文](README.zh.md)

Design notes, benchmarks, and technical reports for the Endless plugins. Reports
are written for two readers: a DSH user deciding whether to install a plugin, and a
maintainer/reviewer checking the design, privacy boundary, and limitations.

| Report | Topic | Status |
|---|---|---|
| `launch-overview.md` | Both plugins, install path, positioning | planned — publish day |
| `memory-session-context-manager.md` | Endless Context Manager: session-scoped context management vs cross-session memory plugins; reversible pruning, archives, repair | planned — week 1 |
| `math-physics-skill-library.md` | Skill Router: 34 authored skills, routing, usage audit, human-approved evolution, external pack bridge | planned — week 2 |
| `dsh-plugin-market-notes.md` | DSH market index format 1 and publishing notes learned while releasing these plugins | optional |
| [`standalone-20261211.md`](standalone-20261211.md) | Provenance record for the Dec 7–11 standalone benchmark freeze: archive hashes, freeze tag/commit, public-package mapping and differences | published |
| [`context-manager-and-skill-router.md`](context-manager-and-skill-router.md) | User-facing excerpt of the December 2026 technical report: what Endless Context Manager and Skill Router do, measured scores/cost, and caveats | published |
| [`installing-in-dsh.md`](installing-in-dsh.md) | Install/enable guide for humans plus a copy-paste prompt for a DSH agent to install and enable both plugins | published |

Full technical report: [PDF](../technical-report/endless-context-manager-skill-router-2026-12.pdf) · [arXiv:2612.22220](https://arxiv.org/abs/2612.22220).

Rules for reports in this repository:

- State the DSH runtime versions tested and link to the exact package versions.
- Separate measured claims (with the command/inputs) from expectations.
- Keep the privacy section factual: what is written to disk, what is sent to the
  model provider, and how to disable it.
- Do not claim official DeepSeek review, endorsement, or inclusion in the official
  catalog.
- Use the [template](TEMPLATE.md); keep English and Chinese versions of the same
  report as two files (`<name>.md` / `<name>.zh.md`) with one canonical version.
