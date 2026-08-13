# Code Scalpel 领域上下文地图

Code Scalpel 是一个包含 `backend/` 与 `frontend/` 的单一 Git monorepo。本文件只负责导航，不重复定义领域词汇。

| Context | 权威文档 | 责任边界 |
| --- | --- | --- |
| 共享产品语言 | [`CONTEXT.md`](CONTEXT.md) | 跨前后端的 canonical 术语、产品边界与核心不变式 |
| 后端 | [`backend/CONTEXT.md`](backend/CONTEXT.md) | 持久化投影、Agent 执行、队列/例程与语义分析契约 |
| 前端 | [`frontend/CONTEXT.md`](frontend/CONTEXT.md) | Studio 交互、Canvas/批注、存储 Adapter 与图谱呈现语义 |
| 长期决策 | [`backend/docs/adr/`](backend/docs/adr/) | 跨任务、需保留取舍背景的架构决策 |

## 阅读顺序

1. 先读本地图和根 [`CONTEXT.md`](CONTEXT.md)。
2. 再读任务所在边界的 `backend/CONTEXT.md` 或 `frontend/CONTEXT.md`；跨端任务两份都读。
3. 只按主题读取相关 ADR，不把 ADR 中的历史状态当成当前运行事实。
4. 实现是否落地，以当前源码、生成契约与运行验证为准。

## 权威规则

- 根 `CONTEXT.md` 定义共享词汇；子 context 只补充本边界的语义，不得重新定义同一产品词。
- 新决策与已接受 ADR 冲突时，必须显式修订或 supersede ADR，不得在 context 中静默覆盖。
- `agentic/tasks/` 记录任务过程与验证，不是领域定义的长期真源。
