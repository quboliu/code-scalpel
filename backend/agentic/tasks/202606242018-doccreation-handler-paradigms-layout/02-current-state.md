# 现状分析

## 当前实现位置

`handler.go` 当前仍包含 route registration、source documents、template-from-draft、Paradigm、Template 与共享辅助函数。Paradigm 相关函数位于 `CreateTemplateFromDraft` 与 `ListTemplates` 之间。

## Paradigm 相关函数

- `DistillParadigm`
- `ParadigmTurn`
- `ListParadigms`
- `GetParadigm`
- `ListParadigmDocuments`
- `CreateParadigm`
- `CreateParadigmVersion`
- `SetParadigmDefaultVersion`
- `ArchiveParadigm`
- `PublishParadigm`
- `UnpublishParadigm`

## 关键路径

- `RegisterRoutes` 注册 `/paradigms` CRUD/版本/发布状态路由，以及 `/distill` 与 `/paradigm-turn`。
- handler 通过 `currentUserID`、`parseIDParam`、`writeServiceError` 处理用户、id 与错误。
- Service 层已分布在 `paradigm.go` 与 `distill.go`，测试也分别覆盖 `paradigm_service_test.go` 与 `distill_test.go`。

## 已知问题

- 写作范式 HTTP 入口仍在总 handler 文件中，函数数量多，使 `handler.go` 的领域混杂度偏高。
- 总 handler 文件仍有 434 行，需要继续收敛。

## 影响上下游

- 上游路由注册保持不变。
- 下游 Service、DTO 和响应转换函数保持不变。
- 现有测试应继续通过。
