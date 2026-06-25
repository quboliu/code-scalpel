# 03 方案设计

## 文档信息

- Task ID: 202606251307-doccreation-proposal-application
- 需求标题: 收拢 Proposal application 准备流程
- 日期: 2026-06-25
- 负责人: Codex

## 1. 设计目标

- 提高 `applyPendingProposalWithTx` 的 Depth。
- 集中 Proposal application 的 Implementation。
- 保持 Revision write Module 的行为不变。
- 不引入假想 Adapter。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 保持现状 | 无改动风险 | apply flow 继续浅 | 否 |
| B | 新增 `pendingProposalApplication` Module | 集中查找、校验和 patch 应用 | 需要新增私有结构 | 是 |
| C | 合并 Proposal context 和 application | 看似集中 | 两者语义不同，Module 过胖 | 否 |

## 3. 最终方案

### 3.1 新增 application Module

新增包内私有 `pendingProposalApplication`：

- `proposal`
- `doc`
- `nextMarkdown`

新增 `preparePendingProposalApplicationWithDB(tx, userID, proposalID)`：

1. 查 owned Proposal。
2. 确认 Proposal pending。
3. 查 owned Document。
4. 检查 base Revision 是否匹配 current Revision。
5. 应用 markdown patch 得到 nextMarkdown。
6. 校验 nextMarkdown 非空。

### 3.2 调整 Revision write 输入

`appliedProposalRevisionWriteInput` 从 `proposal/doc/nextMarkdown` 改为消费 `pendingProposalApplication`，保留 `userID/applyMode/changeKind`。

### 3.3 调整 apply flow

`applyPendingProposalWithTx` 只做：

1. 准备 application。
2. 写 applied Revision。

## 4. 实施切片

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | 新增 pending Proposal application Module | AFK | — | 1 | apply tests |
| S-2 | Revision write 消费 application | AFK | S-1 | 2 | persisted revision state tests |
| S-3 | 回归验证和后端重启 | AFK | S-2 | 3 | API/agent tests + health |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码 | `proposal_apply.go` | 新增 application Module 并简化 apply flow |
| 代码 | `proposal_revision_write.go` | write input 消费 application |
| 文档 | 任务文档 | 记录分析、设计、验证、交付 |

## 6. 接口 / 数据结构 / 配置变更

### 6.1 接口变更

- 无外部 HTTP/API/DTO 变更。
- 包内私有 Interface 调整。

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
| conflict mark 时 proposal/doc 返回变化 | Handler 响应变化 | 保持 ApplyProposal 外层处理不变 | ErrProposalConflict tests |
| nextMarkdown 校验位置变化 | 空 Proposal 行为变化 | 保持原错误类型 | ErrInvalidRequest |
| Revision write 输入迁移漏字段 | Revision 字段缺失 | persisted state tests | Revision / Proposal / Document |

## 9. 回滚方案

### 9.1 回滚条件

- Proposal apply 相关测试失败。
- live API health 或浏览器冒烟失败。

### 9.2 回滚步骤

1. `git revert` 本任务提交。
2. 重新运行 Go 测试。
3. 重建 `server`。

### 9.3 回滚影响

- 回到 `applyPendingProposalWithTx` 直接准备 application 的旧实现。
- 不涉及数据回滚。

## 10. 验证方案

### 10.1 构建验证

- `go build -o /tmp/code-scalpel-server-check ./cmd/server`

### 10.2 测试验证

- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `git diff --check`
- `rg` 检查 `applyPendingProposalWithTx` 是否只准备 application 并写 Revision。

### 10.3 冒烟验证

- 后端运行代码变更，验证通过后重建 `server` 并检查 API health 和 `/workbench/doc` 浏览器冒烟。
