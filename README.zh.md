# 适用于 DeepSeek Harness 的 Endless 插件

[English](README.md) | 中文

Endless 插件系列共享的分发与文档仓库。

| 入口 | 位置 |
|---|---|
| **市场索引（DSH，格式 1）** | `market-index.json` → 规范 URL **https://endless-frontic.github.io/endless-plugins/market-index.json** |
| **技术报告 / 设计说明** | [`reports/`](reports/) |
| **Endless Context Manager 源码** | https://github.com/endless-frontic/endless-memory |
| **Skill Router 源码** | https://github.com/endless-frontic/endless-math-physics |

市场索引由 [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) 部署到 GitHub Pages，
该工作流会在部署前校验索引。DSH 会拒绝带有重定向、查询参数或片段（fragment）的索引 URL，
因此请始终把用户引导到上文的规范文件 URL，而绝不要指向仓库根目录。

索引的事实来源是发布工作区的 `release/publish/` 目录（`market-index.json` + `scripts/`）；
每次发布时请把这些文件复制到这里。

## 使用 DSH 安装

1. 在 **Plugins** 页面启用可选的 **Plugin market** bundle
   （`@deepseek-ai/dsh-experimental-plugin-market-bundle`）。
2. 打开 **Plugins → Discover**，添加上面的索引 URL，然后搜索
   **Endless Context Manager** 或 **Skill Router**。
3. 安装对应的 bundle 并启用其开关（技能 bundle 默认关闭）。

不使用索引时，也可以直接安装：

```sh
dsh plugin --profile web add endless-memory@0.2.4
dsh plugin --profile web add endless-math-physics@0.4.4
```

## 让 DSH 自动安装（把两段话发给 DSH）

在 DSH 会话里分别粘贴下面两段话。agent 会用 `plugin_manager` 工具安装并启用对应 bundle；该工具需要 `danger-full-access` 或你对该次调用的批准。如果 agent 没有 `plugin_manager` 工具，它应该把上面的直接安装命令给你。

**Endless Context Manager（memory）：**

```text
请在我的当前 DSH profile 中安装并启用 Endless Context Manager（npm 包 endless-memory@0.2.4）。使用 plugin_manager 工具：先调用 action "list_bundles" 查看当前状态，再调用 action "install_bundle"、target 设为 "endless-memory@0.2.4"，最后再次调用 "list_bundles"，确认该 bundle 已安装、启用且版本为 0.2.4。安装后它会自动运行；告诉我可以用 /contextmanager status 验证，用 /contextmanager off 在当前会话暂停。完成后报告结果、版本和任何 restart-required 警告。不要授予版本例外或切换 profile；如果报告不兼容，请停止并报告 engines.dsh 要求（>=0.2.1-rc.5 <0.3）。
```

**Skill Router（skill）：**

```text
请在我的当前 DSH profile 中安装并启用 Skill Router（npm 包 endless-math-physics@0.4.4）。使用 plugin_manager 工具：先调用 action "list_bundles" 查看当前状态，再调用 action "install_bundle"、target 设为 "endless-math-physics@0.4.4"，最后再次调用 "list_bundles"，确认该 bundle 已安装、启用且版本为 0.4.4。它的 Self-organizing skill 开关默认关闭：请提醒我在 Endless skills → Self-organizing skill 打开，或者如果你能设置 endless-math-physics-skill 行的 enabled: true 就设置。完成后报告结果、版本、开关状态和任何 restart-required 警告。不要授予版本例外或切换 profile；如果报告不兼容，请停止并报告 engines.dsh 要求（>=0.2.1-rc.5 <0.3）。
```

完整说明（包括供 DSH agent 复制粘贴使用的指引）：
[reports/installing-in-dsh.md](reports/installing-in-dsh.md)。

## 报告

- [完整技术报告（PDF）](technical-report/endless-context-manager-skill-router-2026-12.pdf)
- [arXiv:2612.22220](https://arxiv.org/abs/2612.22220) —— 技术报告的论文版本
- [技术报告索引](reports/README.md)
- [报告模板](reports/TEMPLATE.md)
- [在 DSH 中安装并启用](reports/installing-in-dsh.md) —— 面向用户的步骤和一段 agent 提示词
- [Endless Context Manager 与 Skill Router：功能与实测效果](reports/context-manager-and-skill-router.md)

## 许可证

市场索引元数据以及本仓库的报告，按各插件仓库中声明的条款发布（原始代码和文档采用 MIT
许可，第三方声明保留在插件包中）。
