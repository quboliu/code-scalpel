# 现状分析

## 当前实现位置

- `pkg/api/doccreation/handler.go` 注册：
  - `/paradigms` 生命周期相关 route
  - `/paradigms/:id/publish` 与 `/paradigms/:id/unpublish`
  - `/paradigm-turn`
  - `/distill`
- `pkg/api/doccreation/handler_paradigms.go` 当前包含全部写作范式相关 handler。
- `pkg/api/doccreation/distill.go`、`distill_auto_select.go`、`distill_prompts.go`、`distill_output.go` 已承载蒸馏 service implementation。
- `pkg/api/doccreation/paradigm.go`、`paradigm_queries.go` 已承载生命周期 service implementation。
- `pkg/api/doccreation/paradigm_publish.go` 已承载 Publish / Unpublish service implementation。

## 关键路径

### 蒸馏路径

1. `POST /doc-creation/distill` 进入 `Handler.DistillParadigm`。
2. `POST /doc-creation/paradigm-turn` 进入 `Handler.ParadigmTurn`。
3. Handler 绑定对应 request，调用 `Service.DistillParadigm` 或 `Service.ParadigmTurn`。

### 生命周期路径

1. `/doc-creation/paradigms` 和 `/doc-creation/paradigms/:id/*` 进入生命周期 handler。
2. Handler 解析用户、范式 ID、版本 ID 或 request。
3. Handler 调用 `Service.ListParadigms`、`GetParadigm`、`CreateParadigm`、`CreateParadigmVersion`、`SetParadigmDefaultVersion`、`ArchiveParadigm` 等。

### 发布路径

1. `POST /doc-creation/paradigms/:id/publish` 进入 `Handler.PublishParadigm`。
2. `POST /doc-creation/paradigms/:id/unpublish` 进入 `Handler.UnpublishParadigm`。
3. Handler 调用 `Service.PublishParadigm` 或 `Service.UnpublishParadigm`。

## 领域约定

ADR 0011 明确：DocumentTemplate 已重定义为写作范式，是高层写作方法论，不是 markdown 大纲，也不是产品 Skill。

ADR 0013 明确：范式属于方法论层资产；版本化资产的公共语义是快照发布，半成品不漏；写作范式落在 `/doc-collections` 的文档范式视图。

## 当前问题

`handler_paradigms.go` 的 Interface 名义上是“写作范式 handler”，但 Implementation 中混入了蒸馏对话、生命周期管理和发布状态三类不同变化原因。按 deletion test，如果删除这个文件，复杂度不会消失，而会按蒸馏、生命周期、发布三条路径自然回流到已有 service 文件。因此它当前是较浅的聚合文件。

## 上下游影响

- route registration 不需要变化。
- service method、DTO 和 mapper 不需要变化。
- 测试 surface 仍通过 package tests 与构建覆盖。
