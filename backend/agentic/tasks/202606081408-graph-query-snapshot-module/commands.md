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

## S-2/S-3/S-4 + 验证（第二波）

| 序号 | 命令/工具 | 用途 | 结果 |
| --- | --- | --- | --- |
| 16 | Write query/{traversal,insight}.go + neo4jstore + memstore + 改 graph_advanced.go + register.go | S-2 扩缝 + 切工具 | 成功 |
| 17 | go test tools -run GraphStatistics\|FindAllPaths | S-2 内存 fake 单测 | PASS ×2 |
| 18 | commit+push 66138a1d | S-2 land | 成功 |
| 19 | Write query/cfg.go + neo4jstore/cfg_adapter + 改 service.go CFG + 删死代码 | S-3 封插值 | 成功 |
| 20 | grep 确认无 function_id:'%s' | S-3 验证 | ✅ 已消除 |
| 21 | commit+push 8f607469 | S-3 land | 成功 |
| 22 | Write query/raw.go + neo4jstore/raw_adapter + memstore/raw_fake + 收口 5 调用方 | S-4 逃生口收口 | 成功 |
| 23 | grep ExecuteCypherQuery 调用方 | S-4 验证 | 仅剩 RawAdapter 一处 ✅ |
| 24 | commit+push 9e534093 | S-4 land | 成功 |
| 25 | docker compose up -d --build server | 重建带 S-2/3/4 | healthy |
| 26 | curl /graph/query 读 + CREATE 拦截 | S-4 live | 读返回真实行；CREATE 被只读校验拦截 ✅ |
| 27 | curl /graph/cfg 含引号 function_id | S-3 live | 干净 no-data（参数化注入安全）✅ |
| 28 | curl /graph/qa 统计 + agent-loop-smoke.sh | S-2 统计 + agent 回归 | 真实统计返回；smoke exit 0 ✅ |
| — | S-5 评估 | 三轴塌缩可行性 | 延期独立 follow-up（面大/风险高/无法自主对等验证 MCP）|
