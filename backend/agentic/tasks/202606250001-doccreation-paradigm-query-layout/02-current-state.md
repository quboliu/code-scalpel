# 现状分析：写作范式读侧布局

## 当前实现位置

`pkg/api/doccreation/paradigm.go` 当前包含以下函数：

- 读路径：`ListParadigms`、`GetParadigm`、`ListBoundParadigmDocuments`。
- 写路径：`CreateParadigm`、`CreateParadigmVersion`、`SetParadigmDefaultVersion`、`ArchiveParadigm`。
- 发布路径：`PublishParadigm`、`UnpublishParadigm`、`documentTemplatePublishConfig`。
- 读侧 helper：`findVisibleParadigmTemplate`、`paradigmTemplateVersions`、`defaultParadigmVersion`、`documentTemplateOwnedBy`、`publishedParadigmVersion`、`visibleParadigmTemplateVersions`、`paradigmListVersion`、`toParadigmListItem`、`countBoundParadigmDocuments`、`toParadigmVersionResponse`。
- 写入校验 helper：`prepareParadigmForWrite`、`normalizeParadigmSchemaVersion`、`hasParadigm`。

## 领域约束

`CONTEXT.md` 定义「模板（写作范式 / Document Template）」为共享一等实体，存于 `document_templates` / `document_template_versions`，一个模板绑定多篇 Document。ADR 0011 明确写作范式主路径是 markdown，`paradigm_json` / `schema_version` 保留作兼容和未来结构化逃生窗口。

因此读侧逻辑需要继续保持：

- owner 能看到自身写作范式的所有版本。
- 非 owner 只能看到发布指针指定的公开版本。
- 列表展示 default / published / bound document count 等字段。
- 绑定文档列表只统计当前用户拥有的 Document。

## 关键路径

- `ListParadigms` 通过可见性 Scope 获取模板列表，再调用 `toParadigmListItem`。
- `GetParadigm` 通过 `findVisibleParadigmTemplate` 与 `visibleParadigmTemplateVersions` 返回详情。
- `ListBoundParadigmDocuments` 查出模板所有版本，再反查绑定文档。
- `toParadigmVersionResponse` 调用 `paradigm.Normalize` 形成响应中的范式结构。

## 已有测试

`pkg/api/doccreation/paradigm_service_test.go` 已覆盖：

- 手工写作范式生命周期与绑定文档。
- 发布后草稿修改不改变公开写作范式。
- 无版本发布失败。

这些测试覆盖了 owner / public 版本选择、默认版本、发布版本、绑定文档和响应组装的核心行为。

## 当前问题

从 Module 角度看，`paradigm.go` 的外部 Interface 尚可，但 Implementation 内部 Locality 不够。写侧流程与读侧版本选择混在同一个文件，导致维护者阅读创建或发布逻辑时必须跨过大量查询和 mapper helper。

## 上下游影响

本次只改变 package 内文件布局，不改变 HTTP handler、请求响应结构、数据库结构、可见性 Scope 或发布指针行为。上下游行为应保持不变。
