# 方案设计

## 候选方案

### 方案 A：只移动公开 Plan 方法

只把 `CreatePlan`、`GetPlan`、`UpdatePlan`、`ConfirmPlan`、`GeneratePlan` 移到新文件，推荐 helper 和 owned helper 仍留在 `service.go`。

优点是移动范围稍小；缺点是删除测试不理想：删除新文件后，Plan 的推荐和 owner-scoped 查询复杂度仍留在 `service.go`，Plan module 的 locality 不完整。

### 方案 B：移动 Plan 生命周期和直接支撑 helper

把公开 Plan 方法、模板推荐 helper、`prepareDocAgentRequest`、owned plan helper 一起移到 `plans.go`。

优点是 Plan 的主要接口和直接实现集中，阅读「Plan → Proposal」路径时不再跨文件找核心步骤。缺点是 `plans.go` 会依赖较多既有 helper，但这些 helper 本来就是跨 Document/Proposal/Diagram 的内部协作点，本片不引入新 seam。

### 方案 C：顺手拆 `GeneratePlan` 内部步骤

在新文件里把 `GeneratePlan` 拆成多个内部函数。

优点是单函数会更短；缺点是这会从文件布局重构升级为行为结构重构，风险和验证成本更高，不适合与搬迁混在同一片。

## 最终方案

采用方案 B。

## 实施切片

1. 新增 `pkg/api/doccreation/plans.go`。
2. 从 `service.go` 机械搬迁：
   - `CreatePlan`
   - `GetPlan`
   - `UpdatePlan`
   - `planJSONWithTemplateRecommendation`
   - `templateRecommendation`
   - `bestTemplateRecommendation`
   - `templateRecommendationScore`
   - `templateRecommendationPayload`
   - `ConfirmPlan`
   - `prepareDocAgentRequest`
   - `GeneratePlan`
   - `findOwnedPlan`
   - `findOwnedPlanWithDB`
3. 删除 `service.go` 中对应实现。
4. `gofmt` 后运行聚焦测试、相关包测试、server 构建和 diff 检查。

## 接口与数据结构

无变更。`Service` 的方法集合、DTO、模型和路由保持不变。

## 兼容性

同 package 搬迁不影响调用方；`findOwnedPlanWithDB` 仍保持 package 内可访问，供 `project_discovery.go` 和 `web_search.go` 使用。

## 回滚方案

如验证失败，删除 `plans.go` 并把搬迁代码恢复到 `service.go` 原位置。由于无 schema、路由或接口变更，不需要数据回滚。

## 验证方案

- `gofmt -w pkg/api/doccreation/service.go pkg/api/doccreation/plans.go`
- `rg` 确认 Plan 方法落在 `plans.go`
- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `git diff --check`
