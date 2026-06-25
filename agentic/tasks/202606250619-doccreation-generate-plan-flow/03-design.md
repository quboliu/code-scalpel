# 03 方案设计

## 文档信息

- Task ID: 202606250619-doccreation-generate-plan-flow
- 需求标题: 收拢 GeneratePlan 事务内编排
- 日期: 2026-06-25
- 负责人: Codex

## 1. 设计目标

- 新增包内私有 Plan generation flow Module。
- 保持公开 `GeneratePlan` 签名和行为不变。
- 保持事务边界不变。
- 不引入假想 Adapter。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 保留 `GeneratePlan` 现状，只加注释 | 改动最小 | Depth 不提升 | 否 |
| B | 新增 `generatePlanWithDB` 私有 Module | 公开方法更深，事务内 Locality 更好 | 需要迁移 result struct | 是 |
| C | 引入 PlanGenerationRepository Adapter | seam 清晰 | 当前没有多 Adapter，属于假想 seam | 否 |

## 3. 最终方案

### 3.1 方案说明

新增包内私有数据结构：

- `generatePlanWithDBInput`
  - `userID`
  - `planID`
  - `agentResult`
- `generatePlanWithDBResult`
  - `plan`
  - `doc`
  - `currentRevision`
  - `proposal`

新增 resolver：

- `generatePlanWithDB(tx, input)`
  - 查 Plan。
  - 准备 Plan generation context。
  - 准备 target Document。
  - build Proposal。
  - execute Proposal。
  - 如 auto apply，返回 applied Revision。

迁移：

- `GeneratePlan` 仍负责 Doc Agent runner 和 `s.db.Transaction`。
- transaction closure 只调用 `generatePlanWithDB` 并回填 result。

### 3.2 选择理由

- Depth：公开 `GeneratePlan` 不再暴露事务内所有步骤。
- Leverage：后续修改事务内 flow 时，只改一个 Module。
- Locality：result 回填和 auto apply revision 选择集中。
- Seam：这是内部 Seam，不引入 Adapter。

## 4. 实施切片

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | 新增 generatePlanWithDB flow Module | AFK | — | 1,2 | GeneratePlan tests |
| S-2 | 迁移公开 GeneratePlan | AFK | S-1 | 1,2,3 | doccreation tests |
| S-3 | 相关包回归验证 | AFK | S-2 | 3 | API/agent tests |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码 | Plan generation flow 私有 Module | 收拢事务内编排 |
| 测试 | 复用既有 GeneratePlan tests | 覆盖 target document、auto apply、agent result |
| 文档 | 任务文档 | 记录分析、设计、验证、交付 |

## 6. 接口 / 数据结构 / 配置变更

### 6.1 接口变更

- 无 HTTP/API/DTO 变更。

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
| result 回填错误 | API 响应错 | 运行 GeneratePlan tests | 返回值 |
| auto apply revision 错误 | 当前 Revision 不一致 | 既有 auto apply 测试 | current revision |
| 事务行为变化 | 部分写入 | 保持事务边界 | DB 状态 |

## 9. 回滚方案

### 9.1 回滚条件

- GeneratePlan 相关测试失败。
- 返回 Plan/Document/Revision/Proposal 行为不一致。

### 9.2 回滚步骤

1. `git revert` 本任务提交。
2. 重新运行 Go 测试。

### 9.3 回滚影响

- 回到 `GeneratePlan` 内联事务内编排的旧实现。
- 不涉及数据回滚。

## 10. 验证方案

### 10.1 构建验证

- `go build ./cmd/server && rm -f server`

### 10.2 测试验证

- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `git diff --check`
- `rg` 检查 `GeneratePlan` 只调用 flow Module。

### 10.3 冒烟验证

- 初始设计默认不重部署，因为本切片不改前端和运行配置。
- 用户追加要求后，执行核心服务 targeted rebuild/recreate，并用 `frontend-verify` 对真实部署入口做浏览器级冒烟。
- 浏览器冒烟覆盖 `/`、`/codesets`、`/workbench/doc`、`/workbench/draw`、`/doc-collections`、`/skills`。
