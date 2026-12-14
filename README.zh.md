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
dsh plugin --profile web add endless-memory@0.2.2
dsh plugin --profile web add endless-math-physics@0.4.2
```

完整说明（包括供 DSH agent 复制粘贴使用的指引）：
[reports/installing-in-dsh.md](reports/installing-in-dsh.md)。

## 报告

- [完整技术报告（PDF）](technical-report/endless-context-manager-skill-router-2026-12.pdf)
- [技术报告索引](reports/README.md)
- [报告模板](reports/TEMPLATE.md)
- [在 DSH 中安装并启用](reports/installing-in-dsh.md) —— 面向用户的步骤和一段 agent 提示词
- [Endless Context Manager 与 Skill Router：功能与实测效果](reports/context-manager-and-skill-router.md)

## 许可证

市场索引元数据以及本仓库的报告，按各插件仓库中声明的条款发布（原始代码和文档采用 MIT
许可，第三方声明保留在插件包中）。
