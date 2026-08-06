# 现状分析：写作范式 DTO 分布

## 当前实现位置

写作范式协议分组当前分散在三处：

- `dto_requests.go`：`CreateTemplateFromDraftRequest`、`DistillParadigmRequest`、`ParadigmTurnRequest`、`CreateParadigmRequest`、`CreateParadigmVersionRequest`、`SetParadigmDefaultVersionRequest`
- `dto_responses.go`：`DocumentTemplateResponse`、`TemplateVersionResponse`、`ListTemplatesResponse`、`CreateTemplateFromDraftResponse`、`DistillParadigmVersionResponse`、`DistillParadigmResponse`、`ParadigmTurnSelectedSourceResponse`、`ParadigmTurnResponse`、`ParadigmVersionResponse`、`ParadigmListItemResponse`、`ListParadigmsResponse`、`ParadigmDetailResponse`、`BoundParadigmDocumentResponse`、`BoundParadigmDocumentsResponse`
- `dto.go`：`toDocumentTemplateResponse`、`toTemplateVersionResponse`、`toDistillParadigmResponse`

`templateVersionRecord` 位于 `dto.go` 顶部，但它被 `plans_generation.go`、`references.go`、`templates.go`、`proposal_render.go`、`evidence.go` 和测试共享，不是单纯响应 DTO。

## 关键路径

1. template handler 绑定 `CreateTemplateFromDraftRequest` 并返回 template / version response。
2. paradigm handler 绑定 distill、turn、create、version、default-version request。
3. service 产生 `DistillParadigmResult` 或 paradigm detail/list response。
4. mapper 函数负责将 models / record 转成 response。

## 领域约束

`CONTEXT.md` 与 ADR 0013 将写作范式定义为方法论层资产，且当前 owner / visibility 的统一收敛属于后续 P 级数据模型重构。本轮只移动协议代码，不触碰资产模型。

## 问题

- 写作范式 request / response / mapper 分散，Locality 不足。
- `dto_responses.go` 为了范式响应引入 `pkg/paradigm`，通用响应文件被领域类型污染。
- `dto.go` 继续承载 template / paradigm mapper，使通用 mapper 文件难以继续收缩。

## 结论

本轮适合新增 `dto_paradigm.go`，把写作范式协议 Module 收敛到一个文件。保留 `templateVersionRecord` 在原处，避免把共享内部 record 错放进 DTO 文件。
