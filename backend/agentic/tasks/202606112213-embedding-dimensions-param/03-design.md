# 方案设计

## 候选方案

### 方案 A：按 base URL 判断 provider，SiliconFlow 不发送

- 优点：最小影响当前 live 问题。
- 缺点：把 provider 域名知识写死，其他固定维度 OpenAI-compatible 模型仍会踩坑。

### 方案 B：新增显式开关，默认不发送，且模型白名单限制

- 优点：符合 `dimensions` 是 OpenAI `text-embedding-3-*` 扩展字段的事实；默认兼容固定维度模型；需要降维时仍可显式开启。
- 缺点：依赖该降维能力的 OpenAI 部署需要新增配置。

### 方案 C：完全删除 `dimensions` 请求参数

- 优点：最简单，兼容固定维度模型。
- 缺点：失去 OpenAI `text-embedding-3-*` 的可选降维能力。

## 最终方案

采用方案 B：

- `EmbeddingConfig` 增加 `SendDimensions bool`，绑定 `EMBEDDING_SEND_DIMENSIONS`，默认 `false`。
- `OpenAIEmbeddingClient` 增加 `sendDimensions`。
- 请求体中 `dimensions` 改为指针字段 `*int`，只有 `sendDimensions && supportsEmbeddingDimensions(model)` 时设置。
- 支持模型范围收敛为 `text-embedding-3-small` 与 `text-embedding-3-large`（大小写归一后判断）。
- `Embed` 解析响应后，对每个返回向量执行 `len(item.Embedding) == c.dimensions`；不一致直接返回明确错误。
- 对缺失、越界、重复 index 做 fail-closed 防护，避免返回 nil 或被静默覆盖。

## 实施切片

1. 配置与客户端字段：新增 `EMBEDDING_SEND_DIMENSIONS`。
2. 请求体条件发送：默认不带；显式开关 + 支持模型才带。
3. 响应维度校验：在客户端边界失败。
4. 单元测试：httptest 捕获请求体并返回固定响应。
5. 文档与报告：更新 provider 指南和任务闭环文档，写 `/tmp/emb-fix-report.md`。

## 接口与数据结构变更

- 新增环境变量：`EMBEDDING_SEND_DIMENSIONS=false`
- 无公共 HTTP API 变更。
- 无数据库结构变更。

## 兼容性

- SiliconFlow `BAAI/bge-m3`：默认请求体只含 `model` 与 `input`，匹配 live 手测成功路径。
- OpenAI `text-embedding-3-*`：默认使用模型原生维度；如需上游降维，设置 `EMBEDDING_SEND_DIMENSIONS=true` 并保证 `EMBEDDING_DIMENSIONS` 与期望返回长度一致。
- 其他固定维度模型：默认不带 `dimensions`，响应长度仍必须等于 `EMBEDDING_DIMENSIONS`。

## 回滚

回滚代码即可恢复旧行为；但旧行为会再次对所有 provider 发送 `dimensions`，不建议用于 SiliconFlow `BAAI/bge-m3`。

## 验证方案

- `go test ./pkg/generation -run 'TestOpenAIEmbeddingClient'`
- `GOCACHE=/tmp/go-build-cache go build ./...`
- `GOCACHE=/tmp/go-build-cache go test ./...`

不运行 docker，不运行 git。
