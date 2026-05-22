# 三方评审 Brief

## 背景

项目详情页 `/codesets/:id` 当前同时有两层项目内导航：

- 顶部 tabs：定义在 `web/app/src/app/(dashboard)/codesets/[id]/layout.tsx`
- 概览页内 “Quick Navigation / 快速导航”：定义在 `web/app/src/app/(dashboard)/codesets/[id]/page.tsx`

现状确认：快速导航中的 5 个入口都是顶部 tabs 的子集：

- 图谱 / Graph：`/codesets/:id/graph`
- 文件 / Files：`/codesets/:id/files`
- Space：`/codesets/:id/space`
- 智能问答 / Q&A：`/codesets/:id/qa`
- 性能分析 / Profiling：`/codesets/:id/profile`

顶部 tabs 额外包含：

- 概览 / Overview：`/codesets/:id`
- Agent：`/codesets/:id/agent`

## 需要评审的问题

请从产品信息架构和工程实现角度给出方案：

1. 快速导航是否应该保留？
2. 如果删除，会不会降低概览页可发现性或新手引导？
3. 如果保留，应如何避免与顶部 tabs 重复？
4. 最终推荐的改造方案是什么？

## 约束

- 只给方案，不修改文件。
- 优先保持项目内顶部 tabs 作为主导航。
- 不增加新的路由或后端接口。
- 若建议改代码，需要说明改动范围和验证方式。
