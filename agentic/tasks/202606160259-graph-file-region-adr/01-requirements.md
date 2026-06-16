# 需求分析

本任务目标是按 `grill-with-docs` 的 ADR 流程，把 graph map 文件级几何事实源的架构决策落盘。用户已经确认：后续改造不能只修符号布局表象，而应以最终可视 file province 为唯一几何事实源，统一符号布局、文件标签、文件级路由锚点、边界 gate 和文件内路由。

验收标准：新增一条 `docs/adr/` 下的递增 ADR，解释为什么 `FileRegion` 必须成为唯一事实源；同步补齐 `CONTEXT.md` 的 canonical 术语；任务文档记录需求、现状、设计、验证和交付；本轮不改业务代码。
