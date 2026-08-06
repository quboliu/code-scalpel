# 02 现状分析

## 文档信息

- Task ID: 202606250614-doccreation-proposal-preview-enrichment
- 需求标题: 收拢 Proposal preview enrichment
- 日期: 2026-06-25
- 负责人: Codex

## 1. 当前实现位置

- `pkg/api/doccreation/proposal_build.go`
  - `buildDocumentChangeProposal` 直接判断 operation，并调用 `ensureDiagramBlocksInMarkdown`、`ensureCitationFootnotesInMarkdown`。
- `pkg/api/doccreation/markdown_diagrams.go`
  - 图表草案 block enrichment。
- `pkg/api/doccreation/evidence.go`
  - evidence refs 与 citation footnote enrichment。
- `pkg/api/doccreation/service_evidence_test.go`
  - citation footnote 和 namespace 测试。

## 2. 关键路径

1. `buildDocumentChangeProposal` 生成 preview source。
2. 计算 evidence refs。
3. 非 `replace_range` 时补图表块和引用脚注。
4. 生成 markdown patch。
5. 装配 patch envelope 和 Proposal。

## 3. 已知问题

- preview enrichment 的 Interface 隐含在 `buildDocumentChangeProposal` 的 if 分支里。
- `replace_range` 的特殊规则是高风险行为，但没有直接测试覆盖该 Module 级约束。
- Deletion test 显示：如果删掉这一段逻辑，复杂度会散回 Proposal build；抽成 Module 能把 preview 后处理知识集中起来。

## 4. 影响上下游

- 上游：preview source、diagram references、evidence refs。
- 下游：markdown patch builder、Proposal preview、用户评审界面。
- 外部 API：不应变化。

## 5. Explore 结论

使用 `improve-codebase-architecture` 的语言看，preview enrichment 是一个内部 Seam：它有清晰输入输出，也有 `replace_range` 这种重要 invariant。当前主流程知道太多 Implementation 细节，是偏 Shallow 的形状。抽成私有 Module 可提升 Depth，并让测试直接跨这个 Interface。

本环境未使用 Explore subagent，因为当前没有用户显式授权子代理；改为本地搜索与文件阅读。
