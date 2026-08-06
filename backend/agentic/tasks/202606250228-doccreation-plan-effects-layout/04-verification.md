# 验证记录

## 结构检查

执行 `rg -n "mergePlanEffectsIntoPlanReq|mergeDiagramSetIDsIntoPlanJSON|orderedStringSet|plansafeRaw" pkg/api/doccreation`：

- `references.go` 只剩 `mergePlanEffectsIntoPlanReq(req, result.PlanEffects)` 调用点。
- `references_plan_effects.go` 承载 `mergePlanEffectsIntoPlanReq`、`mergeDiagramSetIDsIntoPlanJSON`、`orderedStringSet` 和 `plansafeRaw`。

符合本轮 “PlanEffects -> CreatePlanRequest 内部 Module 聚集” 目标。

## 测试与构建

- `gofmt -w pkg/api/doccreation/references.go pkg/api/doccreation/references_plan_effects.go`：通过。
- `go test -count=1 ./pkg/api/doccreation`：通过。
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`：通过。
- `go build ./cmd/server`：通过。
- `rm -f server`：已清理构建产物。
- `git diff --check`：通过。

## 行为覆盖

现有 `references_test.go` 覆盖了：

- `SourceProjectIDs` 有序去重与追加。
- 写作范式兼容 template id 输入并解析为 version id。
- `PlanJSON.diagram_set_ids` 合并且保留 sibling key。
- dropped reference 的错误映射。
- command prompt 注入 goal。

本轮未修改测试断言，测试通过可证明移动 Implementation 未改变上述行为。

## 风险复核

- 未改 external Interface。
- 未改 `composerctx.PlanEffects`。
- 未改数据库、路由、前端或部署配置。
- `references.go` import 已经由 gofmt / 编译验证清理。
