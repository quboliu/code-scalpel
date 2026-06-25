# 需求分析：拆出写作范式发布布局

## 背景

长期重构目标要求持续降低 `pkg/api/doccreation` 的大文件压力，并提高 Module 的 Depth、Locality 与可维护性。上一轮已将写作范式读侧查询与响应组装从 `paradigm.go` 拆到 `paradigm_queries.go`。当前 `paradigm.go` 中仍混有写作范式主流程、发布指针逻辑、发布配置和写入校验 helper。

## 目标

将写作范式 publish / unpublish 与 `assets.PublishPointer` 配置从 `paradigm.go` 拆到独立文件，形成更清晰的发布内部 Module：

- publish / unpublish 入口与发布指针配置放在同一处。
- `paradigm.go` 更聚焦写作范式读写主流程。
- 不改变 `PublishParadigm` / `UnpublishParadigm` 的外部 Interface。

## 非目标

- 不改写发布语义。
- 不改写 `assets.PublishPointer` / `assets.UnpublishPointer` 调用。
- 不改写默认版本校验规则。
- 不改写请求响应结构、数据库结构或 HTTP handler。
- 不处理 `dto.go`、`dto_responses.go`、`web_search.go` 等其他热点。

## 用户故事

作为维护写作范式资产生命周期的工程师，我希望发布指针相关 Implementation 集中在一个文件中，从而在调整公开 / 私有切换、发布版本冻结规则时获得更好的 Locality。

## 输入输出

- 输入：现有 `pkg/api/doccreation/paradigm.go` 中的 publish / unpublish 与 publish config。
- 输出：新增 `pkg/api/doccreation/paradigm_publish.go`，`paradigm.go` 行数下降，现有测试行为保持不变。

## 影响范围

- `pkg/api/doccreation/paradigm.go`
- `pkg/api/doccreation/paradigm_publish.go`（新增）
- 本任务文档目录

## 约束

- 先完成需求、现状与设计文档，再改业务代码。
- 保持 package 内未导出配置函数，不扩大公共接口。
- 保持发布缺省版本校验、错误映射、资产可见性字段不变。
- 使用现有测试覆盖，不为纯移动新增测试。

## 风险

- 移动配置时可能遗漏 import，导致编译失败。
- 若误改 `Freeze` 逻辑，可能允许无版本写作范式发布，或冻结错误版本。
- 若误改 `PublicValue` / `PrivateValue`，可能影响公开资产可见性。

## 验收

- `paradigm.go` 不再直接包含 publish / unpublish 与 `documentTemplatePublishConfig`。
- `paradigm_publish.go` 集中承载写作范式发布指针 Implementation。
- `go test -count=1 ./pkg/api/doccreation` 通过。
- `go test -count=1 ./pkg/api/... ./pkg/agent/...` 通过。
- `go build ./cmd/server` 通过。
- `git diff --check` 通过。
