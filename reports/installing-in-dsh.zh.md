# 在 DSH 中安装并启用 Endless 插件

[English](installing-in-dsh.md) | 中文

两个插件都是发布在 npm 上并列入 Endless 市场索引的 DSH bundle。它们要求 `0.2` 系列中 `0.2.1-rc.5` 或更高版本、`0.3` 系列中 `0.3.0-rc.1` 或更高版本、或 `0.4` 系列中 `0.4.0-rc.2` 或更高版本的 DSH，以及 Node.js `24.9+`。

| 插件 | npm 包 | 显示名称 |
|---|---|---|
| 上下文管理器 | `endless-memory` | **Endless Context Manager** |
| 技能路由器 | `endless-math-physics` | **Skill Router** |

## 面向用户

### 方式 A —— 从 Endless 插件索引安装（推荐）

1. 打开 **Plugins**，在 **Experimental plugins** 下找到 **Custom plugin indexes** 并开启。
   **Installed** 旁边会出现一个 **Discover** 标签页。
2. 在 **Discover** 中选择 **Add index source**，粘贴
   `https://endless-frontic.github.io/endless-plugins/market-index.json`，然后保存。
3. 搜索 **Endless Context Manager** 或 **Skill Router**，打开对应条目，然后点击 **Install**。
   DSH 会自动安装该包并选中其 bundle。

### 方式 B —— 直接从 npm 安装

在终端中执行（把 `web` 替换为你实际使用的 profile；桌面 profile 应改为通过 Plugins 页面管理）：

```sh
dsh plugin --profile web add endless-memory@0.2.5
dsh plugin --profile web add endless-math-physics@0.4.5
```

之后刷新 DSH。如果某个 profile 不会热重载 bundle，请重启 DSH 一次。

### 开启功能

- **Endless Context Manager** 在其 bundle 被选中后会自动运行。用 `/contextmanager status` 检查它。
  用 `/contextmanager off` 为当前会话暂停它；用 `/contextmanager on` 恢复；在其插件行中设置
  `enabled: false` 可对所有会话禁用它。
- **Skill Router** 安装时其 **Self-organizing skill** 开关处于关闭状态。可在侧边栏面板
  （**Endless skills → Self-organizing skill**）中开启它，或在 `endless-math-physics-skill` 行上设置
  `enabled: true`。用 `/endless-skill status` 验证。

用 `dsh --profile <profile> --dump-config` 确认配置组成：应当存在 `endless-memory`、
`endless-math-physics` 和 `endless-math-physics-skill` 这几行。

Endless Context Manager 的隐私说明：其后台 curator、adviser 和 pruner 会把截断后的会话内容发送给
DSH profile 中配置的模型提供商。adviser 默认启用；按会话生效的 `/contextmanager off` 开关和
`adviserEverySteps: 0` 设置会停止这些调用。

## 面向 agent

如果用户要求 DSH agent 安装或启用这些插件，请向它提供以下指令。这些指令假定该 agent 具备
`plugin_manager` 工具和 `danger-full-access` 权限（或用户审批通道）；不具备这些条件时，agent
应改为把上面的 CLI 命令打印给用户。

> 你是一个 DSH agent，正在用户当前的 profile 中运行。安装并启用两个社区插件：
> **Endless Context Manager**（`endless-memory`）和 **Skill Router**（`endless-math-physics`）。
> 只在当前 profile 中工作；不要切换 profile，也不要修改无关的插件。
>
> 步骤：
> 1. 调用 `plugin_manager`，传入 `action: "list_bundles"`，检查当前 profile。记录两个 bundle
>    中是否已有已安装或已启用的，以及正在运行的 DSH 版本。
> 2. 安装上下文管理器：调用 `plugin_manager`，传入 `action: "install_bundle"`、
>    `target: "endless-memory@0.2.5"`。如果结果报告 `restart-required`，告诉用户需要重启，
>    并且只在重启后继续执行其余检查。
> 3. 安装技能路由器：调用 `plugin_manager`，传入 `action: "install_bundle"`、
>    `target: "endless-math-physics@0.4.5"`。
> 4. 再次调用 `plugin_manager`，传入 `action: "list_bundles"`，确认两个 bundle 都已存在、已启用，
>    且为所请求的版本。报告确切的 bundle 名称和版本。
> 5. Endless Context Manager 不需要单独的功能开关；bundle 启用后其后台维护即开启。告诉用户
>    可以用 `/contextmanager status` 验证，且 `/contextmanager off` 会为当前会话暂停它。
> 6. Skill Router 默认将其 **Self-organizing skill** 开关保持关闭。请用户在侧边栏面板
>    （**Endless skills → Self-organizing skill**）中开启它，或通过 Plugins 页面在该
>    `endless-math-physics-skill` 行上设置 `enabled: true` —— 不要臆造配置路径，也不要编辑
>    profile 之外的文件。告诉用户可以用 `/endless-skill status` 验证。
> 7. 报告：安装了什么、最终的 bundle 版本、哪些功能开关已开启、任何 restart-required 或警告
>    结果，以及剩余的手动步骤（技能开关，如有）。
>
> 护栏：不要授予版本豁免，也不要覆盖 DSH 的兼容性限制；如果某次安装因不兼容被拒绝，停止并
> 报告未满足的要求（`engines.dsh` 的范围是 `>=0.2.1-rc.5 <0.3.0-0 || >=0.3.0-rc.1 <0.4.0-0 || >=0.4.0-rc.2 <0.5.0-0`）。如果 profile 由应用管理，
> 不要从 CLI 安装到桌面 profile。不要声称经过 DeepSeek 官方审查或认可。

同一流程的供人阅读版本见上文各节；插件做什么以及实测效果见
[context-manager-and-skill-router.md](context-manager-and-skill-router.md)。
