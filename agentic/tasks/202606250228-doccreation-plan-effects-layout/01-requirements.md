# 需求分析

## 背景

`pkg/api/doccreation/references.go` 已经拆出 DiagramSet reference 相关实现，但文件内仍同时承载 Doc composer adapter、项目引用校验、写作范式版本读取、`composerctx.PlanEffects` 回填 `CreatePlanRequest`、以及 ordered set / plan JSON 合并工具。当前 `references.go` 的 Interface 名义上是 Doc Workbench 的结构化 `@` 引用入口，但 Implementation 仍混入 plan mutation 细节，Locality 不够集中。

## 目标

- 新增 `pkg/api/doccreation/references_plan_effects.go`。
- 将 `mergePlanEffectsIntoPlanReq`、`mergeDiagramSetIDsIntoPlanJSON`、`orderedStringSet`、`newOrderedStringSet`、`plansafeRaw` 等 plan effect 应用相关 Implementation 移入新文件。
- 保持函数名、可见性、参数、返回值、去重顺序、`plan_json.diagram_set_ids` 合并语义完全不变。
- 让 `references.go` 更专注于 Doc composer reference adapter 与错误映射。

## 非目标

- 不改变 `CreatePlanRequest` DTO。
- 不改变 `composerctx.PlanEffects` 语义。
- 不新增 Interface 或 Adapter。
- 不改数据库、路由、前端或部署配置。
- 不处理依赖安全告警。

## 用户故事

作为维护 Doc Workbench composer 的工程师，我希望“共享 composer 解析结果如何回填 Doc plan request”集中在一个内部 Module 中，这样后续调整 `diagram_set_ids` 合并、source project 去重或 template version 覆盖规则时，不需要在 composer adapter 文件里混查低层 JSON 合并细节。

## 输入与输出

- 输入：`references.go` 中的 plan effect merge Implementation。
- 输出：新增 `references_plan_effects.go`，承载 PlanEffects -> CreatePlanRequest 的内部应用逻辑。

## 影响范围

- `pkg/api/doccreation/references.go`
- `pkg/api/doccreation/references_plan_effects.go`
- 本任务目录文档

## 约束

- 必须先完成需求、现状和设计文档，再改代码。
- 只移动 Implementation，不改行为。
- 必须通过 `doccreation` 包测试、更宽 API / agent 测试、server 构建和 diff 检查。

## 风险

- 移动 helper 时遗漏 import，导致编译失败。
- 误改 ordered set 返回 nil / empty slice 的语义，影响持久化字段。
- 误改 `plan_json` sibling key 保留逻辑，影响 selection anchor 等未来字段。

## 验收

- `mergePlanEffectsIntoPlanReq` 与相关 helper 位于 `references_plan_effects.go`。
- `references.go` 不再包含 plan effect merge 与 ordered set helper。
- 现有 composer reference 测试通过。
- `go test -count=1 ./pkg/api/doccreation`、`go test -count=1 ./pkg/api/... ./pkg/agent/...`、`go build ./cmd/server` 通过。
