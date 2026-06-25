# 现状分析

## 当前实现位置

Web search / snapshot production implementation 位于：

- `pkg/api/doccreation/web_search.go`
- `pkg/api/doccreation/handler_plans.go`
- `pkg/api/doccreation/service.go`

测试当前分布为：

- `service_web_test.go`：web search / snapshot / public URL validation 测试函数
- `service_test.go`：`fakeWebSearchAdapter` 与 `fakeWebSnapshotFetcher`

## 关键路径

测试 fake adapter 覆盖以下行为：

- 捕获 redacted web search query，确认敏感信息没有进入外部 adapter。
- 为指定 URL 返回 deterministic snapshot，确认 snapshot 元数据被持久化。

## 已知问题

`service_web_test.go` 是 web 测试的目标文件，但 fake adapter 仍放在 `service_test.go`，降低 web 测试 slice 的 locality。删除 `service_test.go` 中这两个 fake 后，复杂度不会回流到其它调用点，只会集中到 web 测试文件。

## 影响上下游

本次只移动测试 fake adapter。同 package 下的测试发现与执行行为保持不变。`service_test.go` 仍需要 `context` import，因为该文件中 `TestCreateTemplateFromDraftSanitizesWorkbenchProvenance` 使用 `context.Background()`。

## 架构判断

`service_web_test.go` 不是新 seam。真实 seam 仍是 `WebSearchAdapter` 与 `WebSnapshotFetcher` Interface，两个 fake adapter 是测试 implementation。把测试 adapter 与使用它们的测试放在同一文件，可以提升 locality。
