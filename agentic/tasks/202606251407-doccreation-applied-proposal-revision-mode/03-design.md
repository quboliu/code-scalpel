# 03 方案设计

## 文档信息

- Task ID: 202606251407-doccreation-applied-proposal-revision-mode
- 需求标题: 收拢 Applied Proposal Revision mode
- 日期: 2026-06-25
- 负责人: Codex

## 1. 设计目标

- 深化 Proposal apply Revision mode Module。
- 让合法的 `apply_mode` / `change_kind` 组合有单一 Interface。
- 保持 Proposal apply 行为不变。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 保持现状 | 无改动风险 | 两个裸字符串继续外泄 | 否 |
| B | 只给参数改名 | 轻量 | 不提升 Interface Depth | 否 |
| C | 新增 `appliedProposalRevisionMode` Module | 合法组合集中，Locality 更好 | 需要调整调用点和测试 | 是 |
| D | 通用化所有 Revision lifecycle mode | 覆盖面广 | 影响手动编辑、DLP、restore/fork，范围过大 | 否 |

## 3. 最终方案

### 3.1 mode Module

新增包内私有结构，例如：

- `applyMode string`
- `changeKind string`

提供构造函数：

- 人工确认 Proposal apply mode
- 自动应用 Proposal apply mode

提供方法把 mode 写入 `models.DocumentRevision`。

### 3.2 调用方调整

- `ApplyProposal` 使用人工确认 mode。
- `executeGeneratedProposalWithDB` 使用自动应用 mode。
- `applyPendingProposalWithTx` 入参从两个字符串改为一个 mode。
- `appliedProposalRevisionWriteInput` 保存一个 mode。
- `writeAppliedProposalRevisionWithDB` 通过 mode Interface 写入 Revision 字段。

## 4. 实施切片

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | 新增 applied proposal revision mode | AFK | — | 1,3 | 单测 |
| S-2 | 迁移人工确认与自动应用调用方 | AFK | S-1 | 1,2 | Proposal apply / generation tests |
| S-3 | 后端回归与运行态验证 | AFK | S-2 | 2,3 | Go tests + health + browser smoke |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码 | `proposal_apply.go` | 新增 mode Module 并调整 apply 调用 |
| 代码 | `proposal_execution.go` | 自动应用改用 mode |
| 代码 | `proposal_revision_write.go` | 写入 Revision 时使用 mode Interface |
| 测试 | Proposal apply tests | 增加 mode 单测 |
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
| 人工确认 mode 写错 | Revision 审计字段错误 | 单测 + ApplyProposal 回归 | Revision `apply_mode` / `change_kind` |
| 自动应用 mode 写错 | auto apply 审计字段错误 | Generation auto apply test | Revision fields |
| 内部调用漏改 | 编译失败 | Go test / build | 编译 |

## 9. 回滚方案

### 9.1 回滚条件

- Proposal apply 或 generation tests 失败。
- server 编译失败。
- 运行态 health 或浏览器冒烟失败。

### 9.2 回滚步骤

1. `git revert` 本任务提交。
2. 重新运行 Go 测试。
3. 重建并检查后端服务。

### 9.3 回滚影响

- 回到两个裸字符串传递 mode 的实现。
- 不涉及数据回滚。

## 10. 验证方案

### 10.1 构建验证

- `go build -o /tmp/code-scalpel-server-check ./cmd/server`

### 10.2 测试验证

- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `git diff --check`
- `rg` 检查 `applyPendingProposalWithTx` 不再接收两个裸字符串。

### 10.3 冒烟验证

- 重建 `server`。
- 检查 API health。
- 真实 Chromium `/workbench/doc` console error 冒烟。

## 11. 设计结论

- 是否可实施: 是。
- 实施边界: 仅限 Proposal apply 产生 Revision 的 mode 组合。
- 需补充事项: 无。
