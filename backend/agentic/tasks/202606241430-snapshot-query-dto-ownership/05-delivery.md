# 交付总结：迁移 SnapshotReader DTO ownership

本任务将 `SnapshotReader` 返回类型从 `pkg/graph/neo4j` DTO 迁移到 `pkg/graph/query` DTO，并在 `neo4jstore.SnapshotAdapter` 中集中完成映射。`memstore.SnapshotFake`、fake 测试和 Graph API snapshot route tests 已改用 query DTO，新增 adapter 映射测试锁住 snapshot 与 diff entry 字段保留。两条 snapshot HTTP endpoint 的路由、查询参数、状态码和 JSON 字段保持不变。验证已通过静态搜索、相关包测试、更宽 API/agent 回归、`go build ./cmd/server` 和 `git diff --check`。本切片已闭环，Dependabot 漏洞按用户既定策略继续延后处理。
