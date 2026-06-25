# 需求分析：拆分 web search 外部接入布局

## 背景

`pkg/api/doccreation/web_search.go` 当前同时承载 Plan web search 编排、DuckDuckGo 搜索 Adapter、网页快照 fetcher、URL 安全校验、HTML 文本清洗和通用 helper。单文件职责过密，维护者阅读业务流程时会被外部 HTTP 细节打断，调整 SSRF 防护或 HTML 清洗时也要穿过 Plan 持久化流程。

## 目标

- 将 web search 的外部接入 Implementation 从业务编排文件中拆出，提高 Locality。
- 保持现有 Interface、JSON contract、数据库写入语义、错误语义和测试行为不变。
- 继续按小切片推进 `doccreation` 重构，不引入跨 Module 的深层行为变更。

## 非目标

- 不更换搜索供应商。
- 不调整 DLP、Plan、Snapshot 的业务语义。
- 不新增公共 Interface 或 Adapter。
- 不处理统一资产模型等 P 级数据模型重构。

## 用户故事

- 作为维护者，我希望阅读 Plan web search 编排时只看到查询、DLP、snapshot 持久化和 PlanJSON 更新，而不是外部 HTTP 抓取细节。
- 作为维护者，我希望调整 DuckDuckGo HTML 解析、网页快照抓取或 URL guard 时能在一个更集中的文件内完成。
- 作为测试维护者，我希望现有 fake Adapter / fake fetcher 测试继续穿过同一个 seam 验证行为。

## 输入输出

- 输入：现有 `pkg/api/doccreation/web_search.go`、`service_web_test.go` 和相关 handler。
- 输出：拆分后的 web search 外部接入文件，以及保持通过的测试和构建。

## 影响范围

- `pkg/api/doccreation/web_search.go`
- 新增 `pkg/api/doccreation/web_search_adapters.go`
- 任务交付文档和命令记录

## 约束

- 必须保持包内函数名、类型名和现有测试引用可用。
- 必须使用现有测试覆盖验证行为未变。
- 必须避免扩大到业务语义重构。

## 风险

- imports 移动不完整导致编译失败。
- 将 helper 移出后，原文件与新文件的依赖关系不清晰。
- 纯布局拆分容易被误认为已经完成更深层的 Module 重塑，需要在交付中明确边界。

## 验收

- `go test -count=1 ./pkg/api/doccreation` 通过。
- `go test -count=1 ./pkg/api/... ./pkg/agent/...` 通过。
- `go build ./cmd/server` 通过。
- `git diff --check` 通过。
- 工作区最终提交并推送。
