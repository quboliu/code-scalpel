# 现状分析

## 当前实现位置

- `pkg/generation/embedding.go`
  - `NewOpenAIEmbeddingClient` 从 `config.EmbeddingConfig` 读取 base URL、API key、模型名与 `Dimensions`。
  - `Embed` 构造 `openAIEmbeddingRequest` 并 POST 到 `<baseURL>/embeddings`。
- `internal/config/config.go`
  - `EmbeddingConfig.Dimensions` 绑定 `EMBEDDING_DIMENSIONS`，默认 `1536`，校验范围 `[1, 16000]`。

## 一手代码取证

`pkg/generation/embedding.go` 当前请求构造为：

```go
payload := openAIEmbeddingRequest{
	Model:      c.model,
	Input:      texts,
	Dimensions: c.dimensions,
}
```

`openAIEmbeddingRequest.Dimensions` 虽有 `omitempty`，但 `NewOpenAIEmbeddingClient` 会把 `dims <= 0` 兜底成 `1536`，因此只要客户端可用，`dimensions` 实际会无条件出现在请求体中。

## 关键路径

```text
config.Load()
  -> cfg.Embedding
  -> generation.NewOpenAIEmbeddingClient(cfg.Embedding)
  -> Embed(ctx, texts)
  -> POST /embeddings JSON body
  -> parse response data[].embedding
```

## 已知问题

- `EMBEDDING_DIMENSIONS` 同时承担了本系统向量列宽/期望维度与上游请求参数两个语义。
- 对固定维度模型，发送 `dimensions` 会触发 SiliconFlow 400 `The parameter is invalid`。
- 当前没有校验 `data[].embedding` 的实际长度，维度不一致会延后到存储或检索阶段暴露。
- 当前 `pkg/generation` 未发现 embedding 客户端单测，缺少请求体回归保护。

## 上下游影响

- 上游：OpenAI-compatible embedding provider，尤其是 SiliconFlow `BAAI/bge-m3`。
- 下游：diagram embedding 写库、向量检索、enrich 轨。
- 配置：`EMBEDDING_DIMENSIONS` 继续是系统期望维度，不再默认等价为上游请求 `dimensions` 参数。
