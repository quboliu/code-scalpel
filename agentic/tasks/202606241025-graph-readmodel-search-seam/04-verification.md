# 验证记录：Graph read-model SearchReader seam 收口

## 构建与测试

已执行：

- `go test -count=1 ./pkg/graph/readmodel ./pkg/rag ./pkg/api`
- `go test ./pkg/api/...`
- `go test ./pkg/graph/query/... ./pkg/graph/readmodel ./pkg/rag`
- `go build -o /tmp/code-scalpel-server ./cmd/server`
- `git diff --check`

## 实际结果

- `pkg/graph/readmodel` 新测试通过。
- `pkg/rag` 测试通过，说明 `NewPipeline` 签名迁移未破坏 RAG 包编译。
- `pkg/api` 与 `pkg/api/...` 测试通过，说明 router 和 Unified QA runtime wiring 编译及现有单测未回归。
- graph query/readmodel/RAG 相关包测试通过。
- server build 成功。
- `git diff --check` 无空白问题。

## 验证结论

本切片达到最低验收：SearchReader 生产 Adapter 构造已从 RAG pipeline 和 Unified QA runtime 收口到 `pkg/graph/readmodel`，现有 API/RAG/graph query 测试和 server build 均通过。

## 未覆盖风险

- 未启动真实 Neo4j/LLM/embedding 依赖做端到端 QA 对话冒烟；本切片为 wiring 重构，已用编译与单测覆盖内部 contract。
- Graph API、MCP、worker、artifact、lexicon 的 Neo4j 直连仍未迁移，留给后续 Graph read-model 切片。
