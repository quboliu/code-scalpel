# 01 需求分析

## 文档信息

- Task ID: 202606251307-doccreation-proposal-application
- 需求标题: 收拢 Proposal application 准备流程
- 日期: 2026-06-25
- 负责人: Codex

## 1. 需求背景

`doccreation` 的 Plan 生成路径已逐步收拢。当前 Proposal apply 路径仍由 `applyPendingProposalWithTx` 直接编排 Proposal 查找、pending 校验、Document 查找、base Revision 冲突判断、markdown patch 应用和空内容校验，Module Depth 不够。

## 2. 目标与非目标

### 2.1 目标

- 新增包内私有 Proposal application Module，集中准备“可应用 Proposal”所需对象。
- 让 `applyPendingProposalWithTx` 只表达准备 application 和写入 Revision。
- 保持 Proposal conflict、legacy preview fallback、structured patch、Revision 写入行为不变。

### 2.2 非目标

- 不改变 `ApplyProposal` 外部 Interface。
- 不改变 HTTP/API/DTO。
- 不改变数据库 schema。
- 不改变 Proposal patch 格式。
- 不执行任何删除仓库相关命令。

## 3. 用户故事

1. 作为维护者，我希望 Proposal apply 的 conflict 判断和 next markdown 计算集中在一个 Module，减少 flow 层知识量。
2. 作为维护者，我希望 Revision 写入 Module 只消费已准备好的 application，后续调整 patch 应用规则时有更好的 Locality。
3. 作为产品使用者，我希望接受 Proposal 后的 Document、Revision、Proposal status 和 conflict 行为不回归。

## 4. 输入与输出

### 4.1 输入

- user ID
- proposal ID
- GORM transaction

### 4.2 输出

- pending Proposal application
- applied Proposal
- new Revision
- updated Document

## 5. 影响范围

### 5.1 涉及 Module

- `pkg/api/doccreation/proposal_apply.go`
- `pkg/api/doccreation/proposal_revision_write.go`
- `pkg/api/doccreation/service_proposal_apply_test.go`

### 5.2 涉及 Interface

- 仅新增包内私有 Interface。
- 外部 HTTP/API/DTO Interface 不变。

### 5.3 涉及配置

- 无。

### 5.4 涉及数据/存储

- 不改 schema。
- 继续写入 Document、Revision 和 Proposal 状态。

### 5.5 涉及部署/运维

- Go 后端包内重构。验证通过后重建 `server` 并做 API health 与最小浏览器冒烟。

## 6. 约束条件

- 不能改变 base Revision conflict 后事务回滚再标记 conflicted 的行为。
- 不能改变 legacy preview fallback 行为。
- 不能改变 structured patch 的 conflict 语义。
- 不能删除仓库、worktree、`.git`、远端仓库或仓库历史。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| conflict 语义变化 | Proposal 状态错误 | 中 | 运行 conflict tests |
| legacy preview fallback 回归 | 旧 Proposal 无法应用 | 中 | 运行 legacy preview test |
| Revision 写入字段缺失 | Document/Proposal 状态不一致 | 中 | 运行 persisted revision state test |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | application Module | `applyPendingProposalWithTx` 不再直接执行 Proposal/Document 查找与 patch 应用细节 | 1,2 |
| AC-2 | conflict 行为保持 | conflict tests 通过并仍标记 Proposal conflicted | 3 |
| AC-3 | apply 行为保持 | structured patch、legacy preview、Revision state tests 通过 | 3 |
| AC-4 | 回归验证 | `go test -count=1 ./pkg/api/doccreation` 与相关包测试通过 | 3 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: 无需用户额外确认，按持续重构目标推进。
- 是否存在阻塞: 无。
