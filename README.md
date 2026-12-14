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
dsh plugin --profile web add endless-memory@0.2.2
dsh plugin --profile web add endless-math-physics@0.4.2
```

Full instructions, including copy-paste guidance for DSH agents:
[reports/installing-in-dsh.md](reports/installing-in-dsh.md).

## Reports

- [Full technical report (PDF)](technical-report/endless-context-manager-skill-router-2026-12.pdf)
- [Technical reports index](reports/README.md)
- [Report template](reports/TEMPLATE.md)
- [Installing and enabling in DSH](reports/installing-in-dsh.md) — human steps and an agent prompt
- [Endless Context Manager and Skill Router: function and measured effects](reports/context-manager-and-skill-router.md)

## License

The market index metadata and this repository's reports are released under the
terms stated in each plugin's repository (MIT for original code and documentation,
with third-party notices kept in the plugin packages).
