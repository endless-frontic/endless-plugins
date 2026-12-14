# Standalone-20261211 benchmark freeze (provenance record)

- Date: 2026-12-11
- Freeze tag: `standalone-20261211` → commit `96e0a39b824049b5e001268d381cfb3746c5a87f`
- Handoff commit: `aaf4a98`
- Delivery record commit: `ce2fe85` (adds `DELIVERY.md`)
- Private artifact repository: **https://github.com/endless-frontic/dsh-standalone-20261211** (private; owner checkout)

The frozen archives and per-file manifests are kept in a **private** GitHub repository because
they are private evaluation resources and the Skill archive contains seven vendor-pack cards
that the public npm package intentionally does not redistribute (their license is undeclared).
They are the exact builds evaluated in the December 7–11 2026 standalone BrokenArxiv comparison;
per-task scores stay private. This public record keeps the hashes and the relationship to the
public releases reproducible without redistributing those resources.

## Frozen archives

| Archive | SHA-256 |
|---|---|
| `memory-b2a9edc1.tgz` | `b2a9edc1eb2ae48f9ab47569d02c3bae2319b6819d28df021323b9234c81dda3` |
| `skill-6d49d74c.tgz` | `6d49d74ca0a360c4d3ae0581a82bb643e9bb4b66f4c94a4d38991549957364af` |

## Public release mapping

The public npm releases are **not** the evaluated standalone archives; both forms are retained so
joint experiments cite the exact evaluated build:

| Plugin | Experimental archive | Public release | Public repository commit | Public npm tarball SHA-256 |
|---|---|---|---|---|
| Memory | `memory-b2a9edc1.tgz` (`b2a9edc1…`) | `endless-memory@0.2.0` (renamed from internal `@local/dsh-context-manager` 0.1.0) | `232aea9` in [endless-memory](https://github.com/endless-frontic/endless-memory) | `6ed040f48e34fac1ae25ee2552166e263c48ff6d9449e23da954f2f131135f58` |
| Skill | `skill-6d49d74c.tgz` (`6d49d74c…`) | `endless-math-physics@0.4.0` (41-card experimental RSI bundle → 34-card public bundle + `externalSkillDirs` bridge) | `42a043a` in [endless-math-physics](https://github.com/endless-frontic/endless-math-physics) | `a943133605891f54899195e3539d764d4992f59e9838fafa72827b3f850a32ae` |

Differences, summarized:

- **Memory**: experimental build is the internal `@local/dsh-context-manager` 0.1.0 bundle; the
  public `0.2.0` package carries the renamed public identity, packaging metadata, and documentation
  but is not the benchmarked artifact.
- **Skill**: the experimental archive carries 41 cards (including the seven vendor-pack cards and
  the `rsi-*` rows); the public package carries 34 cards plus the read-only `externalSkillDirs`
  bridge and the renamed public routes/commands. Do not assume score equivalence.

## Verification

- Both archive SHA-256 values match the freeze repository and `manifest.json`.
- Per-file manifest verification: Memory 24/24 files, Skill 53/53 files, 0 problems.
- Git blob integrity: 7/7 and 6/6 committed artifact files match the working copies.
- The freeze tag in the private artifact repository points at `96e0a39`; the delivery record is a
  later commit on `stable` and intentionally does not move the tag.
