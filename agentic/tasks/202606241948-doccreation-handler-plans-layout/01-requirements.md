# 需求分析

## 背景

`pkg/api/doccreation/handler.go` 已经在前序切片中拆出 Document / Draft / Revision 相关 handler，但文件内仍混杂 Plan、Preset、Comment、Proposal、DLP、Paradigm 等多个接口簇。当前任务继续处理代码之外的目录与文件布局问题，不改变业务行为。

## 目标

- 将 Plan 生命周期相关 HTTP handler 从 `handler.go` 迁移到独立文件。
- 保持 `/doc-creation/plans`、Plan web search、Plan project discovery、web snapshot 查询等既有路由、响应与错误处理不变。
- 降低 `handler.go` 的阅读负担，让文件布局更贴近文档创作领域概念。

## 非目标

- 不修改 `RegisterRoutes` 的路由契约。
- 不调整 Plan、Proposal、web search、project discovery 的业务逻辑。
- 不处理 `dto.go`、`service_test.go` 等大型文件。
- 不处理已知依赖安全告警。

## 用户故事

作为维护者，我希望 Plan 相关 handler 有独立文件承载，这样阅读文档创作 HTTP 层时，可以按 Plan、Document、Proposal 等概念定位实现，而不是在一个总文件中查找。

## 输入输出

- 输入：现有 `pkg/api/doccreation/handler.go` 中的 Plan 相关 handler。
- 输出：新增 `pkg/api/doccreation/handler_plans.go`，并从 `handler.go` 删除对应实现。

## 影响范围

- `pkg/api/doccreation/handler.go`
- `pkg/api/doccreation/handler_plans.go`
- 本任务文档目录

## 约束

- 只做机械搬迁，不做行为重构。
- 迁移后必须通过 doccreation 包测试、相关 API/agent 测试和 server 构建。
- 落盘文档使用新加坡中文。

## 风险

- 搬迁时可能遗漏 import 或误删相邻 handler。
- Plan-adjacent 的 `GetWebSnapshot` 路由路径不在 `/plans/:id` 下，但数据来源与 Plan web search 强相关；本次纳入同一文件，需在设计中说明。

## 验收标准

- Plan 相关 handler 已迁移到独立文件。
- `RegisterRoutes` 行为不变。
- `go test -count=1 ./pkg/api/doccreation` 通过。
- `go test -count=1 ./pkg/api/... ./pkg/agent/...` 通过。
- `go build ./cmd/server` 通过。
- `git diff --check` 通过。
