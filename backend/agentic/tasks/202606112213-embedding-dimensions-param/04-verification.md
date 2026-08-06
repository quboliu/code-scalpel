# 验证记录

## 计划

- 单测覆盖请求体默认不带 `dimensions`。
- 单测覆盖显式开启且模型支持时带 `dimensions`。
- 单测覆盖响应向量维度不匹配时报明确错误。
- 全量执行：
  - `GOCACHE=/tmp/go-build-cache go build ./...`
  - `GOCACHE=/tmp/go-build-cache go test ./...`

## 实际结果

### 取证

- 已确认 `pkg/generation/embedding.go` 旧实现会在每次请求中设置 `Dimensions: c.dimensions`。
- 因 `NewOpenAIEmbeddingClient` 会把空/非法维度兜底成 `1536`，`json:",omitempty"` 实际不会省略该字段。
- 该行为与 live 证据吻合：SiliconFlow `BAAI/bge-m3` 裸 `{"model","input"}` 成功，但携带 `dimensions` 时返回 400 参数非法。

### 单元测试

执行：

```bash
GOCACHE=/tmp/go-build-cache go test ./pkg/generation -run 'TestOpenAIEmbeddingClient'
```

结果：通过。

覆盖点：

- 默认请求体不含 `dimensions`。
- `EMBEDDING_SEND_DIMENSIONS=true` 且模型为 `text-embedding-3-small` 时，请求体包含 `dimensions`。
- `EMBEDDING_SEND_DIMENSIONS=true` 但模型为 `BAAI/bge-m3` 时，请求体仍不含 `dimensions`。
- 响应向量长度与 `EMBEDDING_DIMENSIONS` 不一致时报 `embedding response dimension mismatch`，包含 `got` 与 `want`。

初次使用 `httptest.NewServer` 的测试在当前 sandbox 中失败：

```text
httptest: failed to listen on a port: listen tcp6 [::1]:0: socket: operation not permitted
```

已改为自定义 `http.RoundTripper`，不监听端口、不访问网络，仍断言真实 HTTP 请求对象与 JSON body。未使用 `t.Skip`。

### 全量验证

执行：

```bash
GOCACHE=/tmp/go-build-cache go build ./...
GOCACHE=/tmp/go-build-cache go test ./...
```

结果：均通过。

### 限制

- 按用户要求未运行 git。
- 按用户要求未运行 docker。
- 未直连 live SiliconFlow；本次症状级验证在客户端 HTTP 边界完成，请求体行为与维度 fail-closed 都有单测断言。
