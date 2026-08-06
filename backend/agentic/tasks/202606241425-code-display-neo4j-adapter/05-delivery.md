# 交付总结：补齐 CodeDisplayReader Neo4j adapter

本任务新增 `neo4jstore.CodeDisplayAdapter`，并将 `readmodel.NewNeo4j` 的 `Code` reader 从直接注入 `*neo4j.Client` 改为注入 `neo4jstore.NewCodeDisplayAdapter(client)`。`query.CodeDisplayReader`、Cards CodeGraph endpoint、`CodeDisplayProjection` DTO、builder 和缓存行为保持不变。验证已通过 direct injection 静态搜索、相关包测试、更宽 API/agent 回归、`go build ./cmd/server` 与 `git diff --check`。本切片已闭环，Dependabot 漏洞按用户既定策略继续延后处理。
