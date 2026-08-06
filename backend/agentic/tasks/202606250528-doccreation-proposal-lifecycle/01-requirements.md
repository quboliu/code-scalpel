# 01 需求分析

## 文档信息

- Task ID: 202606250528-doccreation-proposal-lifecycle
- 需求标题: 收拢 Proposal lifecycle 状态迁移
- 日期: 2026-06-25
- 负责人: Codex
- 关联需求/工单: 持续重构 `doccreation`，提升 Proposal apply 路径的 Module Depth 与事务语义清晰度

## 1. 需求背景

### 1.1 业务背景

Proposal 是 AI 针对某个 Document 生成的一次编辑建议。Proposal 被应用后会产生新 Revision；若基准 Revision 不匹配或 markdown patch 无法应用，Proposal 应进入 `conflicted`；用户拒绝时进入 `rejected`。

### 1.2 触发原因

当前 Proposal 状态迁移散落在 `proposal_apply.go` 与 `proposal_revision_write.go`。其中 `applyPendingProposalWithTx` 在 transaction 内写 `conflicted` 后返回错误，而 GORM transaction 会回滚该写入，真正持久化靠外层 `ApplyProposal` 再标一次。

### 1.3 当前痛点

- Proposal lifecycle 的 Interface 太宽，caller 需要知道 status 字段、`applied_revision_id`、内存对象同步和事务回滚语义。
- transaction 内“写 conflicted 后返回错误”的 Implementation 容易误导维护者，以为该写入已持久化。
- `applied`、`rejected`、`conflicted` 三种迁移各自手写，缺乏 Locality。

## 2. 目标与非目标

### 2.1 目标

- 引入包内私有 Module，集中处理 Proposal lifecycle 状态迁移和内存对象同步。
- 删除 transaction 内会被回滚的 conflict 状态写入，让事务语义更直接。
- 补充测试，证明基准 Revision 冲突时 Proposal 最终持久化为 `conflicted`，且不会产生 Revision。
- 保持外部 API、数据库 schema 和用户行为不变。

### 2.2 非目标

- 不重写 markdown patch 解析或应用算法。
- 不调整 Proposal 生成逻辑。
- 不改变 `pending/applied/rejected/conflicted` 状态枚举。
- 不处理前端 lint、依赖漏洞或 Node engine 告警。

## 3. 用户故事（User Stories）

1. 作为维护者，我希望 Proposal 状态迁移集中在一个 Module，以便不需要在多个 caller 里重复理解 status 字段和同步规则。
2. 作为维护者，我希望 conflict 持久化点避开会回滚的 transaction，以便代码表达和实际数据库行为一致。
3. 作为产品使用者，我希望应用 Proposal、拒绝 Proposal、冲突 Proposal 的行为保持不变，以便重构不影响文档创作体验。

## 4. 输入与输出

### 4.1 输入

- 用户输入: 无新增输入。
- 系统输入: Proposal 当前状态、Document current Revision、patch 应用结果。
- 依赖输入: GORM transaction、`models.DocumentChangeProposal`、`models.DocumentRevision`。

### 4.2 输出

- 页面/接口输出: 无变化。
- 数据输出: Proposal `status` / `applied_revision_id` 与现有行为一致。
- 日志/指标输出: 无新增。

## 5. 影响范围

### 5.1 涉及 Module

- `pkg/api/doccreation/proposal_apply.go`
- `pkg/api/doccreation/proposal_revision_write.go`
- 新增包内 Proposal lifecycle helper。
- Proposal apply 相关测试。

### 5.2 涉及 Interface

- 不改变 HTTP/API/DTO Interface。
- 新增包内私有 Interface。

### 5.3 涉及配置

- 无。

### 5.4 涉及数据/存储

- 不改 schema。
- 继续使用 `document_change_proposals.status` 与 `applied_revision_id`。

### 5.5 涉及部署/运维

- 代码合并后需重建核心运行栈并做浏览器冒烟，避免只靠单测判断功能正常。

## 6. 约束条件

- 技术约束: 不引入 repository Adapter；当前只有 GORM 一个 Adapter，一个 seam 没有真实变化点。
- 时间约束: 单切片完成并闭环验证。
- 兼容性约束: 现有 Proposal apply / GeneratePlan 测试继续通过。
- 安全/权限约束: 不触碰鉴权逻辑。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| conflict 状态未持久化 | 用户看不到 Proposal 已冲突 | 中 | 保留外层持久化，并新增 base revision conflict 测试 |
| applied 状态未同步 `applied_revision_id` | Revision 与 Proposal 链接断裂 | 中 | 用 lifecycle helper 同步数据库和内存对象，既有测试覆盖 |
| reject 行为变化 | 用户拒绝 Proposal 异常 | 低 | 保留 pending guard，复用 helper |
| 自动 apply 路径行为变化 | GeneratePlan auto apply 回归 | 中 | 跑 `./pkg/api/doccreation` 与相关包测试 |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | Proposal 状态迁移集中 | `applied/rejected/conflicted` 状态更新通过 lifecycle helper 完成 | 1 |
| AC-2 | transaction 语义清晰 | `applyPendingProposalWithTx` 不再执行会随错误返回回滚的 conflict DB 写入 | 2 |
| AC-3 | 冲突行为保持 | base Revision mismatch 与 patch conflict 均持久化为 `conflicted` 且不创建 Revision | 2,3 |
| AC-4 | 行为保持 | Go 测试、server build、重部署和浏览器冒烟通过 | 3 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: 无需用户额外确认，按已同意的持续重构目标推进。
- 是否存在阻塞: 无。
