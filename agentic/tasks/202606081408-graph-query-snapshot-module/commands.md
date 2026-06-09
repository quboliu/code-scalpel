# 命令与工具记录

| 序号 | 命令/工具 | 用途 | 结果 |
| --- | --- | --- | --- |
| 1 | 4× Design-It-Twice subagent（A 极简/B 灵活/C 目录/D 端口） | 并行出四版图谱模块 interface | 成功，产出对比 |
| 2 | grep client.go 导出方法 / Cypher 散落 / RAG 调用 | 核现状证据 | 26 方法、四处泄漏、RAG 三方法 |
| 3 | Read retriever.go / pipeline.go / router.go | 定 S-1 切点 + 签名 | VectorSearch/FulltextSearch/GetNeighborEntities |
| 4 | grep EmbeddingProvider / RRFFuse3 / 循环依赖 | 备 S-1 实现 | 无环 |
| 5 | Write pkg/graph/query/search.go | SearchReader 缝 + EntityHit | 成功 |
| 6 | Write neo4jstore/search_adapter.go | prod adapter（委托+解码） | 成功 |
| 7 | Write memstore/search_fake.go | test adapter（第二 adapter） | 成功 |
| 8 | Edit retriever.go（依赖缝）+ 4 处构造点包 adapter | RAG 切到缝 | 成功 |
| 9 | go build ./... | 编译 | exit 0 |
| 10 | Write retriever_test.go | 头牌：三路融合 + 项目隔离，零 Neo4j | 成功 |
| 11 | go test ./pkg/rag -run HybridRetriever -v | 头牌单测 | PASS ×2 |
| 12 | go test ./pkg/api/... ./pkg/agent/... | 回归 | 全 ok |
| 13 | docker compose up -d --build server | 重建带改动的 server | healthy |
| 14 | curl /projects/:id/graph/qa ×2（admin token） | 真实 RAG QA 冒烟 | 真实图谱答案，无报错 |
| 15 | ./scripts/agent-loop-smoke.sh | agent 路径回归冒烟 | ALL PASSED, exit 0 |
| — | 凭证 | 沿用 reference_agent_smoke_and_creds（.api_key + demo admin） | 未回显 |
