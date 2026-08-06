# 现状分析：Web / Discovery handler 混入 Plan handler

## 当前实现位置

`handler_plans.go` 当前包含：

- Plan 主闭环：`CreatePlan`、`GetPlan`、`UpdatePlan`、`ConfirmPlan`、`GeneratePlan`
- 外部取证入口：`RunPlanWebSearch`、`DiscoverPlanProjects`、`GetWebSnapshot`

相关文件：

- `web_search.go`：`RunPlanWebSearch`、`GetWebSnapshot` service Implementation。
- `project_discovery.go`：`DiscoverPlanProjects` service Implementation。
- `dto_web.go`：Web search / discovery request 和 response。
- `handler.go`：route 注册仍引用上述 handler 方法名。

## 领域约束

`CONTEXT.md` 中 Plan 是创作意图规格，Web search 和 Project discovery 是 Plan 上下文补充路径，属于取证 / 上下文扩展能力。ADR 0015 也说明 doc 表面会把结构化上下文折叠进 Plan 字段。本轮只移动 HTTP handler 文件归属，不调整这些领域语义。

## 问题

- `handler_plans.go` 同时承载 Plan 主闭环和外部取证入口，Module 命名与职责不完全一致。
- Web search / Discovery 的 DTO 和 service 已独立，handler 仍留在 Plan 文件，形成文件布局上的 Locality 断裂。
- 后续修改 Web search handler 时需要从 Plan 文件中定位，增加维护跳转成本。

## 结论

适合新增 `handler_web.go`，把 Web search、Project discovery、Web snapshot handler 集中起来。由于 handler 方法名和 route 注册不变，这是低风险纯布局重构。
