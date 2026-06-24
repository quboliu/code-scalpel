# 现状分析

## 当前实现位置

`pkg/api/doccreation/handler.go` 当前承载路由注册、错误辅助、协作者、Proposal、Plan、Preset、Comment、DLP、Paradigm 等多个 handler 族。前序任务已将 Document / Draft / Revision 迁移到 `handler_documents.go`，但 Plan 相关实现仍留在总文件中。

## Plan 相关函数

当前位于 `handler.go` 的目标函数：

- `CreatePlan`
- `GetPlan`
- `UpdatePlan`
- `ConfirmPlan`
- `GeneratePlan`
- `RunPlanWebSearch`
- `DiscoverPlanProjects`
- `GetWebSnapshot`

## 关键路径

- `RegisterRoutes` 继续在 `handler.go` 中注册 `/doc-creation/plans` 系列路由。
- 每个 handler 通过 `currentUserID`、`parseIDParam`、`writeServiceError` 等共享辅助函数处理鉴权用户、参数与错误。
- Plan handler 调用 `h.service` 上的 Plan 生命周期、生成、联网搜索、项目发现、snapshot 查询方法。

## 已知问题

- `handler.go` 仍是多概念混杂文件，阅读某个领域切片时需要跨越不相关函数。
- Plan 生命周期函数和 Plan web search 函数被 Preset、Comment 等实现隔开，局部性不足。

## 影响上下游

- 上游：Gin 路由注册不变。
- 下游：`Service` 接口调用不变，DTO 转换函数不变。
- 测试：现有 API 层测试应继续覆盖相同行为。
