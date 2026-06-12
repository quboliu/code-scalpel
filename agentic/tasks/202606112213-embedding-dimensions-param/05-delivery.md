# 交付总结

## 变更说明

- `internal/config/config.go`
  - 新增 `EmbeddingConfig.SendDimensions`，绑定 `EMBEDDING_SEND_DIMENSIONS=false`。
- `pkg/generation/embedding.go`
  - `dimensions` 请求字段改为条件发送。
  - 默认不向上游发送 `dimensions`。
  - 仅当 `EMBEDDING_SEND_DIMENSIONS=true` 且模型支持 `dimensions`（`text-embedding-3-small` / `text-embedding-3-large`）时发送。
  - 对响应 `data[].embedding` 长度做 `EMBEDDING_DIMENSIONS` 一致性断言，不一致明确报错并 fail-closed。
  - 对响应 index 越界、重复、缺失做 fail-closed 防护。
- `pkg/generation/embedding_test.go`
  - 新增 OpenAI-compatible embedding 客户端单元测试，覆盖请求体与维度错误。
- `docs/guides/draw-user-guide.md`、`README.md`
  - 补充 `EMBEDDING_SEND_DIMENSIONS` 与固定维度模型使用说明。
- `/tmp/emb-fix-report.md`
  - 写出本任务报告。

## 闭环结论

已闭环。

根因是 embedding 客户端把 `EMBEDDING_DIMENSIONS` 无条件作为上游 `dimensions` 参数发送；该参数不是 OpenAI-compatible embedding 的通用字段，SiliconFlow `BAAI/bge-m3` 等固定维度模型会拒绝。修复后，默认请求体与用户手测成功的裸 `{"model","input"}` 路径一致；同时保留 OpenAI `text-embedding-3-*` 的显式降维能力，并在客户端边界校验响应向量长度。

验证结果：

- `GOCACHE=/tmp/go-build-cache go build ./...` 通过。
- `GOCACHE=/tmp/go-build-cache go test ./...` 通过。
- 未运行 git/docker，符合用户约束。
