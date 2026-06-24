# 交付总结

## 文档信息

- Task ID: 202605221343-quick-nav-duplication-check
- 日期: 2026-05-22
- 任务类型: 纯代码阅读与分析

## 任务目标

确认项目详情页“快速导航”下的功能入口，是否与项目内顶部功能菜单入口重复。

## 结论

存在重复。“快速导航”中的 5 个入口是项目内顶部 tabs 的子集：

- 图谱 / Graph
- 文件 / Files
- Space
- 智能问答 / Q&A
- 性能分析 / Profiling

顶部 tabs 额外包含：

- 概览 / Overview
- Agent

## 关键发现

- `web/app/src/app/(dashboard)/codesets/[id]/page.tsx` 的 Quick Navigation 定义了 5 个 `QuickLink`，分别指向 `/graph`、`/files`、`/space`、`/qa`、`/profile`。
- `web/app/src/app/(dashboard)/codesets/[id]/layout.tsx` 的 `tabs` 定义了 7 个项目内顶层入口，其中包含上述 5 个入口，并额外包含当前概览页和 Agent。
- 因此 Quick Navigation 当前不是补充导航，而是在概览页内重复展示顶部菜单的一部分。

## 建议

如果目标是降低界面重复，建议后续删除或重构 Quick Navigation：

- 直接删除 Quick Navigation，保留顶部 tabs 作为唯一项目内主导航。
- 或把 Quick Navigation 改成“下一步操作/推荐工作流”，只展示状态相关 CTA，例如：运行分析、查看 Profile Card、打开 Tasks 观测页。
