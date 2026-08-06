# 需求分析

## 背景

`pkg/api/doccreation` 的 Plan 生成路径已经拆出多个内部 Module，`GeneratePlan` 的主编排明显变窄。下一处摩擦集中在 `proposal_apply.go`：`applyPendingProposalWithTx` 同时处理 Proposal 查找、状态校验、base Revision 冲突、markdown patch 应用、Revision 构造、Document 更新、Proposal 状态更新，Implementation 过长且顺序知识集中在一个函数体内。

## 目标

- 将「已算出 next markdown 后，写入 Revision / Document / Proposal」收拢成私有内部 Module。
- 保持 `ApplyProposal`、`applyPendingProposalWithTx` 的行为和返回值不变。
- 不改变 patch 算法、冲突判定、数据库 schema、HTTP contract。
- 增加测试，覆盖应用成功后 Revision / Document / Proposal 的持久化一致性。

## 非目标

- 不实现 partial apply。
- 不调整 `applyProposalMarkdownPatch`。
- 不修改 trace graph、Plan 生成、Doc Agent runner。
- 不处理前端构建 warning 或依赖漏洞。

## 用户故事

作为维护者，我希望 Proposal 应用路径里“如何写入一个已应用 Revision”的知识集中在一个 Module 中，而不是和查找、冲突判断、patch 解析混在一起。这样未来修改 Revision 字段、Document 派生字段或 Proposal 状态时，可以在一个局部 Implementation 内完成。

## 影响范围

- 后端内部文件：`pkg/api/doccreation/proposal_apply.go`。
- 新增内部文件：预计 `pkg/api/doccreation/proposal_revision_write.go`。
- 测试文件：`pkg/api/doccreation/service_proposal_apply_test.go`。

## 约束

- 必须遵守 ADR 0008：Proposal 当前仍是整体 apply，不做 operation-level partial apply。
- 必须保持事务内写入顺序和错误语义。
- 只能创建私有内部 Module；当前只有一个实现，不引入 Adapter。
- 必须按 AGENTS 记录文档、验证和命令。

## 风险

- 如果返回对象没有同步更新，handler 可能拿到旧 Document 或旧 Proposal。
- 如果 `source_project_ids`、写作范式、diagram usages 的读取顺序被改坏，会影响 Revision 溯源。
- 如果冲突路径被误移入写入 Module，可能改变 `ErrProposalConflict` 的状态标记语义。

## 验收标准

- `applyPendingProposalWithTx` 不再直接包含 Revision 创建、Document 更新、Proposal applied 状态更新的具体 SQL 顺序。
- 新增测试证明应用成功后：
  - Revision 的 parent、change kind、apply mode、proposal id 正确；
  - Document 的 `current_revision_id`、markdown、word count 正确；
  - Proposal 的 `status` 和 `applied_revision_id` 正确。
- `go test -count=1 ./pkg/api/doccreation` 通过。
- `go test -count=1 ./pkg/api/... ./pkg/agent/...` 通过。
- `go build ./cmd/server && rm -f server` 通过。
- `git diff --check` 通过。
