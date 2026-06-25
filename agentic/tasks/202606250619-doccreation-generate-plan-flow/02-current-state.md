# 02 现状分析

## 文档信息

- Task ID: 202606250619-doccreation-generate-plan-flow
- 需求标题: 收拢 GeneratePlan 事务内编排
- 日期: 2026-06-25
- 负责人: Codex

## 1. 当前实现位置

- `pkg/api/doccreation/plans_generation.go`
  - `GeneratePlan` 处理 Doc Agent runner、事务边界、Plan lookup、generation context、target Document、Proposal build、Proposal execution。
- `pkg/api/doccreation/plan_generation_context.go`
  - 准备 source project、写作范式和图集引用。
- `pkg/api/doccreation/plan_target_document.go`
  - 准备目标 Document 和 current Revision。
- `pkg/api/doccreation/proposal_build.go`
  - 构建 Proposal。
- `pkg/api/doccreation/proposal_execution.go`
  - 持久化 Proposal，按 apply mode 可选 auto apply。

## 2. 关键路径

1. 可选准备 Doc Agent request 并运行 runner。
2. 开启数据库事务。
3. 查找 owned Plan。
4. 准备 Plan generation context。
5. 准备目标 Document 和 current Revision。
6. 构建 Proposal。
7. 执行 Proposal 持久化 / auto apply。
8. 返回 Plan、Document、Revision、Proposal。

## 3. 已知问题

- 公开 `GeneratePlan` 的 Implementation 仍然知道事务内所有细节步骤。
- 事务内 result 回填分散在闭包里，下一步继续重构时容易把返回值赋错。
- Deletion test 显示：如果删除事务内流程，复杂度会散回公开方法；抽成内部 Module 后可把 Plan generation flow 知识集中起来。

## 4. 影响上下游

- 上游：HTTP handler、Doc Agent runner。
- 下游：Plan status、Document、Revision、Proposal、Trace。
- 外部 API：不应变化。

## 5. Explore 结论

使用 `improve-codebase-architecture` 的语言看，`GeneratePlan` 目前是一个偏 Shallow 的 Module：Interface 是“生成 Plan”，但 Implementation 暴露多个内部步骤。将事务内步骤收拢成 `generatePlanWithDB` 这样的私有 Module，可以提升 Depth，让公开方法提供更高 Leverage，并把事务内状态回填的 Locality 集中到一处。

本环境未使用 Explore subagent，因为当前没有用户显式授权子代理；改为本地搜索与文件阅读。
