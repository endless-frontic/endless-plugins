# Installing and enabling the Endless plugins in DSH

English | [中文](installing-in-dsh.zh.md)

Both plugins are DSH bundles published on npm and listed in the Endless market index. They require
DSH `0.2.1-rc.5` or later in the `0.2` line, `0.3.0-rc.1` or later in the `0.3` line, or `0.4.0-rc.2` or later in the `0.4` line, and Node.js `24.9+`.

| Plugin | npm package | Display name |
|---|---|---|
| Context manager | `endless-memory` | **Endless Context Manager** |
| Skill router | `endless-math-physics` | **Skill Router** |

## For humans

### Option A — install from the Endless plugin index (recommended)

1. Open **Plugins**, find **Custom plugin indexes** under **Experimental plugins**, and switch it on.
   A **Discover** tab appears next to **Installed**.
2. In **Discover**, choose **Add index source**, paste
   `https://endless-frontic.github.io/endless-plugins/market-index.json`, and save.
3. Search for **Endless Context Manager** or **Skill Router**, open the entry, and click **Install**.
   DSH installs the package and selects its bundle automatically.

### Option B — install directly from npm

From a terminal (replace `web` with the profile you use; the desktop profile should be managed from
the Plugins page instead):

```sh
dsh plugin --profile web add endless-memory@0.2.6
dsh plugin --profile web add endless-math-physics@0.4.6
```

Refresh DSH afterwards. If a profile does not hot-reload bundles, restart DSH once.

### Turning the features on

- **Endless Context Manager** runs automatically once its bundle is selected. Check it with
  `/contextmanager status`. Pause it for the current session with `/contextmanager off`; resume with
  `/contextmanager on`; disable it for every session with `enabled: false` in its plugin row.
- **Skill Router** installs with its **Self-organizing skill** switch off. Turn it on in the sidebar
  panel (**Endless skills → Self-organizing skill**), or set `enabled: true` on the
  `endless-math-physics-skill` row. Verify with `/endless-skill status`.

Confirm the composition with `dsh --profile <profile> --dump-config`: the rows `endless-memory`,
`endless-math-physics`, and `endless-math-physics-skill` should be present.

Privacy note for Endless Context Manager: its background curator, adviser, and pruner send truncated
session content to the model provider configured in your DSH profile. The adviser is enabled by
default; the per-session `/contextmanager off` switch and the `adviserEverySteps: 0` setting stop
those calls.

## For agents

If the user asks a DSH agent to install or enable these plugins, give it the following instructions.
They assume the agent has the `plugin_manager` tool and `danger-full-access` permission (or a user
approval channel); without those, the agent should print the CLI commands above for the user instead.

> You are a DSH agent operating in the user's current profile. Install and enable two community
> plugins: **Endless Context Manager** (`endless-memory`) and **Skill Router**
> (`endless-math-physics`). Work only in the current profile; do not switch profiles, and do not
> modify unrelated plugins.
>
> Steps:
> 1. Call `plugin_manager` with `action: "list_bundles"` and inspect the current profile. Record
>    whether either bundle is already installed or enabled, and the running DSH version.
> 2. Install the context manager: `plugin_manager` with `action: "install_bundle"`, `target:
>    "endless-memory@0.2.6"`. If the result reports `restart-required`, tell the user a restart is
>    needed and continue with the remaining checks only after it.
> 3. Install the skill router: `plugin_manager` with `action: "install_bundle"`, `target:
>    "endless-math-physics@0.4.6"`.
> 4. Call `plugin_manager` with `action: "list_bundles"` again and confirm both bundles are present,
>    enabled, and at the requested versions. Report the exact bundle names and versions.
> 5. Endless Context Manager needs no separate feature switch; its background maintenance is on
>    after the bundle is enabled. Tell the user they can verify with `/contextmanager status`, and
>    that `/contextmanager off` pauses it for the current session.
> 6. Skill Router keeps its **Self-organizing skill** switch off by default. Ask the user to turn it
>    on in the sidebar panel (**Endless skills → Self-organizing skill**), or set `enabled: true` on
>    the `endless-math-physics-skill` row through the Plugins page — do not invent a configuration
>    path or edit files outside the profile. Tell the user they can verify with
>    `/endless-skill status`.
> 7. Report: what was installed, the resulting bundle versions, which feature switches are on, any
>    restart-required or warning result, and the remaining manual step (the skill switch), if any.
>
> Guardrails: do not grant version exemptions or override DSH compatibility; if an install is
> rejected as incompatible, stop and report the unmet requirement (the `engines.dsh` range is
> `>=0.2.1-rc.5 <0.3.0-0 || >=0.3.0-rc.1 <0.4.0-0 || >=0.4.0-rc.2 <0.5.0-0`). Do not install into the desktop profile from the CLI if the profile is
> app-managed. Do not claim official DeepSeek review or endorsement.

For a human-readable version of the same flow, see the sections above; for what the plugins do and
the measured effects, see
[context-manager-and-skill-router.md](context-manager-and-skill-router.md).
