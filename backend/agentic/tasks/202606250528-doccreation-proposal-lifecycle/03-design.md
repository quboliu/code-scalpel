# 03 方案设计

## 文档信息

- Task ID: 202606250528-doccreation-proposal-lifecycle
- 需求标题: 收拢 Proposal lifecycle 状态迁移
- 日期: 2026-06-25
- 负责人: Codex

## 1. 设计目标

- 新增包内私有 Module 处理 Proposal lifecycle 状态更新。
- `applyPendingProposalWithTx` 只负责“能否应用”和“成功写入”，不做会随错误回滚的 conflict DB 写入。
- 成功 apply、reject、conflict 三种状态迁移使用同一 Implementation 规则。
- 保持外部 Interface 不变。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 保持现状，仅加注释说明 transaction 会回滚 | 改动最小 | 没有提升 Depth，Implementation 仍误导维护者 | 否 |
| B | 新增包内 lifecycle helper，迁移 applied/rejected/conflicted 状态更新 | Interface 小，Locality 好，测试面清晰 | 需要调整多个 caller | 是 |
| C | 引入 Proposal repository Interface / Adapter | seam 更显式 | 当前只有 GORM 一个 Adapter，属于假想 seam，过度设计 | 否 |

## 3. 最终方案

### 3.1 方案说明

新增包内私有 Module：

- `ensurePendingProposal(proposal)`：集中 pending guard。
- `markProposalConflictedWithDB(db, proposal)`：将 Proposal 标记为 `conflicted`，idempotent。
- `markProposalRejectedWithDB(db, proposal)`：将 Proposal 标记为 `rejected`。
- `markProposalAppliedWithDB(db, proposal, revisionID)`：将 Proposal 标记为 `applied` 并写入 `applied_revision_id`。

迁移策略：

- `ApplyProposal` 外层仍在 transaction 返回 `ErrProposalConflict` 后持久化 conflict。
- `applyPendingProposalWithTx` 删除 transaction 内 conflict DB 写入，避免“写了但回滚”的误导。
- `writeAppliedProposalRevisionWithDB` 复用 `markProposalAppliedWithDB`。
- `RejectProposal` 复用 `ensurePendingProposal` 和 `markProposalRejectedWithDB`。

### 3.2 选择理由

- Depth：caller 不再知道 status 字段和内存同步细节。
- Leverage：applied/rejected/conflicted 三条路径共享同一更新规则。
- Locality：Proposal lifecycle bug 集中在一个 Module。
- Seam：不新增外部 seam；当前没有第二个 Adapter。

## 4. 实施切片（Vertical Slices）

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | 新增 lifecycle helper 并迁移状态更新 | AFK | — | 1,2 | `rg` 检查 + 单测 |
| S-2 | 补充 base Revision conflict 测试 | AFK | S-1 | 2,3 | doccreation 测试 |
| S-3 | 核心服务重部署与浏览器冒烟 | AFK | S-2 | 3 | API health + Puppeteer |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码（模块/接口级） | Proposal lifecycle 私有 Module | 收拢状态迁移和内存同步 |
| 接口 | 无外部 Interface 变化 | HTTP/API/DTO 不变 |
| 配置 | 无 | 不改配置 |
| 部署 | 重建核心服务 | 覆盖浏览器路径所需服务 |
| 文档 | 任务文档 | 记录重构、验证和闭环 |

## 6. 接口 / 数据结构 / 配置变更

### 6.1 接口变更

- 路径: 无。
- 请求: 无。
- 响应: 无。
- 兼容性: 外部兼容。

### 6.2 数据结构变更

- 无 schema 变更。

### 6.3 配置变更

- 无。

## 7. 兼容性影响

- 向后兼容: 是。
- 前端兼容: 是。
- 数据兼容: 是。
- 部署兼容: 是。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| conflict 标记漏掉 | Proposal 不显示冲突 | 外层 conflict 持久化保持，并新增测试 | Proposal status |
| applied_revision_id 写入错误 | Proposal 与 Revision 关联错误 | lifecycle helper 复制 revision ID，既有测试覆盖 | Proposal apply 测试 |
| auto apply 行为变化 | GeneratePlan 回归 | 跑相关生成测试 | `go test ./pkg/api/doccreation` |

## 9. 回滚方案

### 9.1 回滚条件

- Proposal apply / Reject / GeneratePlan 测试失败。
- 浏览器冒烟出现 console error 或关键页面无法渲染。

### 9.2 回滚步骤

1. `git revert` 本任务提交。
2. 重新运行 Go 测试。
3. 重建核心服务并做浏览器冒烟。

### 9.3 回滚影响

- 回到状态迁移分散在 caller 的旧实现。
- 不涉及数据回滚。

## 10. 验证方案

### 10.1 构建验证

- `go build ./cmd/server && rm -f server`

### 10.2 测试验证

- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `git diff --check`
- `rg` 检查 Proposal 状态更新是否通过 lifecycle helper。

### 10.3 冒烟验证

- 重建核心服务：
  - `server`
  - `frontend`
  - `hocuspocus`
  - `decompiler`
  - `plantuml-server`
  - `d2-renderer`
  - `mermaid-renderer`
- 验证：
  - API health。
  - 前端 HTTP 200。
  - Puppeteer 打开 `/`、`/workbench/doc`、`/workbench/draw`、`/doc-collections`、`/diagram-sets`、`/codesets`、`/codesets/new`。
