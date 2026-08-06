# 交付总结：迁移 FileGraphReader DTO ownership

本任务将 `FileGraphReader` 返回类型从 `pkg/graph/neo4j` DTO 迁移到 `pkg/graph/query` DTO，并在 `neo4jstore.FileGraphAdapter` 中集中完成映射。`memstore.FileGraphFake`、fake 测试、Graph API file graph readmodel test 和 `FileGraphResponse` 的 node/edge 类型已改用 query DTO，新增 adapter 映射测试锁住节点、边和元数据字段保留。FileGraph HTTP route、query 参数、状态码和 JSON 字段保持不变。验证已通过静态搜索、相关包测试、更宽 API/agent 回归、`go build ./cmd/server` 和 `git diff --check`。本切片已闭环，Dependabot 漏洞按用户既定策略继续延后处理。
