# 现状分析：写作范式发布布局

## 当前实现位置

`pkg/api/doccreation/paradigm.go` 当前包含：

- 读路径入口：`ListParadigms`、`GetParadigm`、`ListBoundParadigmDocuments`。
- 写路径：`CreateParadigm`、`CreateParadigmVersion`、`SetParadigmDefaultVersion`、`ArchiveParadigm`。
- 发布路径：`PublishParadigm`、`UnpublishParadigm`、`documentTemplatePublishConfig`。
- 写入校验 helper：`prepareParadigmForWrite`、`normalizeParadigmSchemaVersion`、`hasParadigm`。

上一轮已将读侧查询 helper 移到 `paradigm_queries.go`。当前剩余最独立的 Implementation 是发布指针逻辑。

## 领域约束

`CONTEXT.md` 定义写作范式是共享一等实体，存在 private / public 资产语义。ADR 0011 明确模板是写作范式，绑定和历史版本分离。发布逻辑必须继续保持：

- 只有可变更的 owner 资产能发布。
- 发布时冻结当前 default version。
- 没有有效 default version 时发布失败。
- 公开读侧只读 published version，草稿修改不影响公开版本。

## 关键路径

- `PublishParadigm` 先通过 `findMutableTemplate` 做 owner-only mutate 校验，再调用 `assets.PublishPointer`。
- `UnpublishParadigm` 同样先校验 owner，再调用 `assets.UnpublishPointer`。
- `documentTemplatePublishConfig` 指定 `PublicValue` / `PrivateValue`、资产 ID、owner ID 和 `Freeze` 规则。

## 已有测试

`pkg/api/doccreation/paradigm_service_test.go` 已覆盖：

- 发布后草稿修改不改变公开写作范式。
- 无版本发布失败。
- 手工写作范式生命周期。

这些测试能兜住发布指针和公开版本冻结行为。

## 当前问题

从 Module 角度看，发布指针是一个相对独立的 Adapter 配置：它把写作范式模型接到 `assets.PublishPointer` 的通用发布 seam 上。把它留在 `paradigm.go` 会让主流程文件继续混合资产发布机制细节，Locality 不够集中。

## 上下游影响

本次只改变 package 内文件布局，不改变 HTTP handler、请求响应结构、数据库结构、发布规则或可见性 Scope。上下游行为应保持不变。
