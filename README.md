# Endless plugins for DeepSeek Harness

English | [中文](README.zh.md)

Shared distribution and documentation repository for the Endless plugin family.

| Surface | Location |
|---|---|
| **Market index (DSH, format 1)** | `market-index.json` → canonical URL **https://endless-frontic.github.io/endless-plugins/market-index.json** |
| **Technical reports / design notes** | [`reports/`](reports/) |
| **Endless Context Manager source** | https://github.com/endless-frontic/endless-memory |
| **Skill Router source** | https://github.com/endless-frontic/endless-math-physics |

The market index is deployed to GitHub Pages by
[`.github/workflows/deploy.yml`](.github/workflows/deploy.yml), which validates the
index before deploying. DSH refuses index URLs with a redirect, query, or fragment,
so always link users at the canonical file URL above, never at the repository root.

The source of truth for the index is the release workspace's `release/publish/`
directory (`market-index.json` + `scripts/`); copy those files here for each release.

## Install with DSH

1. Enable the optional **Plugin market** bundle
   (`@deepseek-ai/dsh-experimental-plugin-market-bundle`) in the Plugins page.
2. Open **Plugins → Discover**, add the index URL above, and search for
   **Endless Context Manager** or **Skill Router**.
3. Install the bundle and enable its switch (the skill bundle defaults to off).

Direct install without the index:

```sh
dsh plugin --profile web add endless-memory@0.2.6
dsh plugin --profile web add endless-math-physics@0.4.6
```

## Install via a DSH agent (copy-paste prompts)

Paste one paragraph per plugin into a DSH session. The agent uses the `plugin_manager` tool to
install and enable the bundle; this requires `danger-full-access` or your approval for that call. If
the agent has no `plugin_manager` tool, it should give you the direct install commands above.

**Endless Context Manager (memory):**

```text
Install and enable Endless Context Manager (npm package endless-memory@0.2.6) in my current DSH profile. Use the plugin_manager tool: call action "list_bundles" first, then action "install_bundle" with target "endless-memory@0.2.6", then call "list_bundles" again and confirm the bundle is installed, enabled, and at version 0.2.6. It runs automatically once installed; tell me I can verify with /contextmanager status and pause it for a session with /contextmanager off. Report the result, version, and any restart-required warning. Do not grant version exemptions or switch profiles; if it reports an incompatibility, stop and report the engines.dsh requirement (>=0.2.1-rc.5 <0.3).
```

**Skill Router (skill):**

```text
Install and enable Skill Router (npm package endless-math-physics@0.4.6) in my current DSH profile. Use the plugin_manager tool: call action "list_bundles" first, then action "install_bundle" with target "endless-math-physics@0.4.6", then call "list_bundles" again and confirm the bundle is installed, enabled, and at version 0.4.6. Its Self-organizing skill switch is off by default: ask me to turn it on under Endless skills → Self-organizing skill, or set enabled: true on the endless-math-physics-skill row if you can. Report the result, version, switch state, and any restart-required warning. Do not grant version exemptions or switch profiles; if it reports an incompatibility, stop and report the engines.dsh requirement (>=0.2.1-rc.5 <0.3).
```

Full instructions, including copy-paste guidance for DSH agents:
[reports/installing-in-dsh.md](reports/installing-in-dsh.md).

## Reports

- [Full technical report (PDF)](technical-report/endless-context-manager-skill-router-2026-12.pdf)
- [arXiv:2612.22220](https://arxiv.org/abs/2612.22220) — paper version of the technical report
- [Technical reports index](reports/README.md)
- [Report template](reports/TEMPLATE.md)
- [Installing and enabling in DSH](reports/installing-in-dsh.md) — human steps and an agent prompt
- [Endless Context Manager and Skill Router: function and measured effects](reports/context-manager-and-skill-router.md)

## License

The market index metadata and this repository's reports are released under the
terms stated in each plugin's repository (MIT for original code and documentation,
with third-party notices kept in the plugin packages).
