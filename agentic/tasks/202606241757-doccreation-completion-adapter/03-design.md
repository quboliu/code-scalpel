# 方案设计

## 候选方案

### 方案 A：只把 fake provider 包起来，保留 service 使用 `generation.CompletionProvider`

优点：改动少。

缺点：service 仍知道 generation request/result，没有真正增加 locality。

### 方案 B：doccreation 拥有 completion interface，并由 adapter 包装 generation provider

优点：Doc Workbench 只面对自己的 Document AI completion interface；generation Module 变更集中到 adapter；distill tests 的 fake surface 更聚焦。

缺点：需要新增 adapter 与测试，并更新 router 注入。

## 最终方案

采用方案 B。

新增本地 interface：

```go
type DocumentCompletionProvider interface {
    Available() bool
    Complete(ctx context.Context, req DocumentCompletionRequest) (*DocumentCompletionResult, error)
}
```

本地 request/result：

```go
type DocumentCompletionRequest struct {
    Model        string
    SystemPrompt string
    UserPrompt   string
}

type DocumentCompletionResult struct {
    Model   string
    Content string
}
```

新增 adapter：

- `NewDocumentCompletionProvider(generation.CompletionProvider) DocumentCompletionProvider`
- adapter 只转换 model/system/user prompt，并回传 model/content。

## 实施切片

1. 在 `service.go` 定义本地 completion interface 与 request/result。
2. `Service.llm` 与 `WithLLM` 改成本地 interface。
3. `distill.go` 移除 `generationruntime` import，并用本地 request 调 provider。
4. 新增 `completion_adapter.go` 与 adapter 测试。
5. 更新 `distill_test.go` fake provider。
6. router 注入 `doccreationapi.NewDocumentCompletionProvider(dsClient)`。
7. 跑局部与宽回归。

## 接口与数据结构变更

- Go 内部注入 interface 变化。
- HTTP JSON 不变。
- 数据库 schema 不变。

## 兼容性

`WithLLM` 方法名保留，外部只需用 adapter 包装真实 generation provider。空 provider / unavailable / empty content 的错误语义保持。

## 回滚方案

- 恢复 `Service.llm generation.CompletionProvider` 与 `WithLLM(generation.CompletionProvider, model)`。
- `completeRawLLMWithModel` 改回构造 `generation.CompletionRequest`。
- 删除 `completion_adapter.go` 与 adapter 测试。
- distill tests fake 改回 `generation.CompletionProvider`。

## 验证方案

- `rg -n "generationruntime|pkg/generation|CompletionRequest|CompletionResult" pkg/api/doccreation/service.go pkg/api/doccreation/distill.go pkg/api/doccreation/distill_test.go`
- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/generation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `git diff --check`
