# 02 现状分析

## 文档信息

- Task ID: 202606250558-doccreation-proposal-preview-source
- 需求标题: 收拢 Proposal preview source 选择
- 日期: 2026-06-25
- 负责人: Codex

## 1. 当前实现位置

- `pkg/api/doccreation/plans_generation.go`
  - `GeneratePlan` 准备 `DocAgentResult`，再进入事务构建 Proposal。
- `pkg/api/doccreation/proposal_build.go`
  - `buildDocumentChangeProposal` 同时处理规则 fallback preview、Doc Agent preview、session metadata、patch metadata、evidence 与 markdown patch。
- `pkg/api/doccreation/markdown_patch.go`
  - `stripDocAgentConversationalPreamble` 实现对话式前言剥离。
- `pkg/api/doccreation/service_generation_test.go`
  - 覆盖 Doc Agent runner、patch metadata、对话式前言剥离。

## 2. 关键路径

1. `GeneratePlan` 可选调用 Doc Agent runner。
2. 事务内准备 Plan generation context 和目标 Document。
3. `buildDocumentChangeProposal` 生成 operation、preview、evidence、patch JSON、markdown patch。
4. `executeGeneratedProposalWithDB` 持久化 Proposal，并按 apply mode 可选 auto apply。

## 3. 已知问题

- Preview 来源选择与 Proposal patch 装配混在同一个函数。
- `sessionID`、`generatedBy`、preview 覆盖和前言剥离四个规则没有单独 Interface。
- Deletion test 显示：如果删除当前局部分支，复杂度会散在 Proposal build 和后续 metadata 装配中；抽成一个 Module 后能集中这组变化。

## 4. 影响上下游

- 上游：Doc Agent runner 与规则 fallback renderer。
- 下游：Proposal `preview_markdown`、`patch_json.generated_by`、`patch_json.agent_session_id`、trace persistence。
- 外部 API：不应变化。

## 5. Explore 结论

使用 `improve-codebase-architecture` 的语言看，当前 `buildDocumentChangeProposal` 是偏 Shallow 的 Module：Interface 看似小，但 Implementation 承载太多不同变化轴。Preview source 是一个天然内部 Seam，但当前没有多 Adapter 需求，因此只应抽成私有 Module，不应引入外部 Adapter。这样可以提升 Depth，给 caller 更高 Leverage，并把 session / generated_by / preview override 的 Locality 收在一处。

本环境未使用 Explore subagent，因为当前没有用户显式授权子代理；改为本地搜索与文件阅读。
