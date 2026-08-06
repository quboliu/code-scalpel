# 需求分析

## 背景

`pkg/api/doccreation/handler.go` 已拆出多组 handler，但写作范式（Paradigm）相关 HTTP handler 仍集中在总文件中。`CONTEXT.md` 与 ADR 0011 已将模板重定义为写作范式，并明确蒸馏、范式版本、发布/下架等能力属于同一个领域概念。

## 目标

- 将写作范式相关 HTTP handler 从 `handler.go` 迁移到独立文件。
- 保持 `/doc-creation/paradigms`、`/doc-creation/distill`、`/doc-creation/paradigm-turn` 等路由行为不变。
- 继续降低 `handler.go` 的体积和概念混杂度。

## 非目标

- 不修改写作范式数据模型。
- 不修改蒸馏、范式对话、发布、下架、归档或默认版本逻辑。
- 不调整路由注册、DTO 或 Service 调用。
- 不处理 `ListTemplates` 与 `CreateTemplateFromDraft`，它们留给后续模板 handler 切片。

## 用户故事

作为维护者，我希望写作范式相关 HTTP 入口集中在一个文件中，这样排查范式视图、蒸馏工作室、版本和发布状态时，可以直接从 `handler_paradigms.go` 进入。

## 输入输出

- 输入：`handler.go` 中的 `DistillParadigm`、`ParadigmTurn`、`ListParadigms`、`GetParadigm`、`ListParadigmDocuments`、`CreateParadigm`、`CreateParadigmVersion`、`SetParadigmDefaultVersion`、`ArchiveParadigm`、`PublishParadigm`、`UnpublishParadigm`。
- 输出：新增 `handler_paradigms.go`，并从 `handler.go` 删除上述函数。

## 影响范围

- `pkg/api/doccreation/handler.go`
- `pkg/api/doccreation/handler_paradigms.go`
- 本任务文档目录

## 约束

- 只做同包机械搬迁。
- `RegisterRoutes` 不变。
- 先落任务文档，再改代码。
- 验证范围与前序 handler 拆分保持一致。

## 风险

- `SetParadigmDefaultVersion` 解析 request body 中的 `version_id`，新文件需保留 `uuid` import。
- 函数数量多，搬迁时需避免遗漏 `DistillParadigm` 和 `ParadigmTurn` 这两个非 `/paradigms` 前缀但语义同属写作范式的入口。
- `CreateTemplateFromDraft` 和 `ListTemplates` 仍留在总 handler，本切片不误动。

## 验收标准

- 11 个 Paradigm handler 只存在于 `handler_paradigms.go`。
- `RegisterRoutes` 未发生行为变更。
- 必要测试、构建与空白检查通过。
