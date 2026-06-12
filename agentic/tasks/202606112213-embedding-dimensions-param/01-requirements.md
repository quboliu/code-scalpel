# 需求分析

## 背景

live enrich 轨在 SiliconFlow OpenAI-compatible embedding 端点使用 `BAAI/bge-m3` 时返回 400：

```text
{"code":20015,"message":"The parameter is invalid"}
```

同端点同模型用裸 `{"model","input"}` 请求手测成功，并返回 1024 维向量。用户判断高概率是客户端携带了 `dimensions` 参数；该参数属于 OpenAI `text-embedding-3-*` 的可选降维扩展，固定维度模型（如 `BAAI/bge-m3`）不接受。

## 目标

- 取证确认 `pkg/generation` 的 OpenAI-compatible embedding 客户端是否无条件携带 `dimensions`。
- 修改请求构造：默认不发送 `dimensions`；只有配置显式要求且模型支持时才发送。
- 保留 `EMBEDDING_DIMENSIONS` 作为本系统期望向量维度，并对响应向量长度做 fail-closed 校验。
- 增加单元测试覆盖请求体带/不带 `dimensions` 与响应维度不匹配错误。
- 使用 `/tmp` Go cache 跑 `go build ./...` 与 `go test ./...`。
- 不运行 git，不运行 docker。
- 写出 `/tmp/emb-fix-report.md`。

## 非目标

- 不改数据库 schema、pgvector 列宽迁移、索引重建流程。
- 不接入 live SiliconFlow 端点，不读取或输出任何密钥。
- 不调整 enrich 轨业务编排。

## 用户故事

- 作为部署者，我切换到 SiliconFlow `BAAI/bge-m3` 并设置 `EMBEDDING_DIMENSIONS=1024` 时，客户端不会发送上游不接受的 `dimensions` 字段。
- 作为维护者，如果模型返回向量长度与系统配置不一致，错误应在 embedding 客户端边界明确暴露，避免后续写库或检索阶段才失败。
- 作为使用 OpenAI `text-embedding-3-*` 的部署者，如确实需要上游降维能力，可以通过显式开关发送 `dimensions`。

## 输入输出

- 输入：`EmbeddingConfig` 中的 base URL、模型名、API key、期望维度，以及新增的显式发送开关。
- 输出：OpenAI-compatible `/embeddings` 请求体；`Embed` 返回的二维 float32 向量或明确错误。

## 影响范围

- 主要代码：`pkg/generation/embedding.go`
- 配置：`internal/config/config.go`
- 文档：embedding provider 切换说明、任务文档
- 测试：`pkg/generation` 单元测试

## 约束

- 不跑 git/docker。
- `GOCACHE` 使用 `/tmp`。
- 单测禁止 `t.Skip`。
- 不能用 build/test 通过替代请求体与维度错误的症状级断言。

## 风险

- 对依赖 OpenAI `text-embedding-3-*` 降维的部署，如果之前只设置 `EMBEDDING_DIMENSIONS` 期待上游降维，现在需要显式开启发送开关。
- 配置维度与模型原生维度不一致会更早 fail-closed，这可能暴露既有错误配置。

## 验收

- 单测能断言默认请求体不含 `dimensions`。
- 单测能断言显式开关 + 支持模型时请求体包含 `dimensions`。
- 单测能断言响应向量维度不等于 `EMBEDDING_DIMENSIONS` 时返回明确错误。
- `go build ./...` 与 `go test ./...` 全量通过，或如实记录失败和原因。
