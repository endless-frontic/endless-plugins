# 技术报告

[English](README.md) | 中文

Endless 插件的设计说明、基准测试和技术报告。报告面向两类读者：正在决定是否安装某个插件的
DSH 用户，以及检查设计、隐私边界和局限性的维护者/评审者。

| 报告 | 主题 | 状态 |
|---|---|---|
| `launch-overview.md` | 两个插件、安装路径、定位 | 计划中 —— 发布日 |
| `memory-session-context-manager.md` | Endless Context Manager：会话级上下文管理与跨会话记忆插件的对比；可逆剪枝、归档、修复 | 计划中 —— 第 1 周 |
| `math-physics-skill-library.md` | Skill Router：34 个自建技能、路由、使用审计、经人工批准的演进、外部包桥接 | 计划中 —— 第 2 周 |
| `dsh-plugin-market-notes.md` | DSH 市场索引格式 1，以及发布这些插件过程中记录的发布笔记 | 可选 |
| [`standalone-20261211.md`](standalone-20261211.md) | 12 月 7–11 日 standalone 基准测试冻结的溯源记录：归档哈希、冻结标签/提交、公开包映射与差异 | 已发布 |
| [`context-manager-and-skill-router.md`](context-manager-and-skill-router.md) | 2026 年 12 月技术报告面向用户的节选：Endless Context Manager 与 Skill Router 的功能、实测得分/成本及注意事项 | 已发布 |
| [`installing-in-dsh.md`](installing-in-dsh.md) | 面向用户的安装/启用指南，以及供 DSH agent 复制粘贴、用于安装并启用两个插件的提示词 | 已发布 |

完整技术报告：[PDF](../technical-report/endless-context-manager-skill-router-2026-12.pdf) · [arXiv:2612.22220](https://arxiv.org/abs/2612.22220)。

本仓库的报告规则：

- 注明已测试的 DSH 运行时版本，并链接到确切的包版本。
- 将实测结论（附命令/输入）与预期分开陈述。
- 隐私部分坚持陈述事实：写入了磁盘哪些内容、发送给模型提供商哪些内容，以及如何禁用它。
- 不要声称经过 DeepSeek 官方审查、认可，或已被收录进官方目录。
- 使用[模板](TEMPLATE.md)；同一份报告的英文版和中文版保留为两个文件
  （`<name>.md` / `<name>.zh.md`），并确定一个规范版本。
