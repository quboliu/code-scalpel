# 需求分析

## 背景

`pkg/api/doccreation/service.go` 已完成 template、preset、Plan 等多片切分，但仍有 2225 行。DLP 相关类型、scanner 接口、草稿扫描/脱敏方法和持久化 helper 仍散落在 `service.go`，而 DLP 同时被草稿接口、模板创建和 web search 查询脱敏复用。

## 目标

- 把 Doc Creation 的 DLP scanner 接口、请求/结果类型、severity 常量和执行持久化逻辑集中到独立文件。
- 保持现有 HTTP 路由、DTO、数据库 schema、错误语义和测试行为不变。
- 降低后续拆 Document CRUD / Proposal helper 时的噪音。

## 非目标

- 不改变 DLP 检测策略、redaction 规则或 severity 统计规则。
- 不修改 `pkg/dlp` 底层服务。
- 不改 handler、DTO、数据库模型或 migration。
- 不把 DLP 抽成新 package；本片只做同 package 文件布局重构。

## 用户故事

作为维护者，我希望敏感信息扫描/脱敏的接口、类型和执行路径集中在一个文件里，以便排查 DLP 行为或复用 `runAndPersistDLP` 时，不需要在巨型 `service.go` 里定位。

## 输入输出

输入是当前 `service.go` 中的 DLP 类型和方法；输出是新增 `pkg/api/doccreation/dlp.go`，并从 `service.go` 删除对应实现。

## 影响范围

- `pkg/api/doccreation/service.go`
- 新增 `pkg/api/doccreation/dlp.go`
- 本任务文档目录

## 约束

- 先完成需求、现状、设计文档，再改代码。
- 仅做机械搬迁，不改行为。
- 文档使用新加坡中文。
- 不派生子代理；当前工具规则要求用户明确要求子代理时才可派生。

## 风险

- DLP 方法依赖 Document revision 查询、`computeWordCount`、`marshalTraceJSON` 等 helper，移动时 import 需要精确。
- `runAndPersistDLP` 被 `templates.go` 和 `web_search.go` 复用，必须保持 package 内方法签名不变。

## 验收标准

- `DocumentDLPScanner`、`DocumentDLPScanRequest`、`DocumentDLPRedactionResult`、`DocumentDLPFinding` 和 DLP severity 常量位于 `dlp.go`。
- `ScanDraftDLP`、`RedactDraftDLP`、`draftMarkdownForDLPWithDB`、`runAndPersistDLP`、`dlpSeverityCounts` 位于 `dlp.go`。
- `service.go` 不再包含上述 DLP 类型和实现。
- `go test -count=1 ./pkg/api/doccreation` 通过。
- `go test -count=1 ./pkg/api/... ./pkg/agent/...` 通过。
- `go build ./cmd/server` 通过。
- `git diff --check` 通过。
