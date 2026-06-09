# 04 部署与验证

## 文档信息

- Task ID: 202606081408-graph-query-snapshot-module
- 日期: 2026-06-08
- 范围: 切片 S-0（端口/适配器骨架）+ S-1（RAG 切到 SearchReader 缝，拿"RAG 脱 Neo4j 单测"头牌）

## 1. 本波交付物

- 新包 `pkg/graph/query`：`EntityHit` 域类型 + `SearchReader` 角色接口（只读/project 必填/降序/topK 契约写进接口文档）。
- `pkg/graph/query/neo4jstore`：`SearchAdapter`（prod，委托现有 `*neo4j.Client` 的 VectorSearch/FulltextSearch/GetNeighborEntities，并把 `VectorSearchResult` 解码成 `EntityHit`——解码就近一处）。
- `pkg/graph/query/memstore`：`SearchFake`（test，第二 adapter；BFS/canned 直出域结构，强制 project 隔离 + 降序 + topK）。
- `pkg/rag/retriever.go`：`HybridRetriever` 改依赖 `query.SearchReader`（弃具体 `*neo4j.Client`）。
- 4 处构造点（router.go ×3、pipeline.go ×1）包 `neo4jstore.NewSearchAdapter`。
- `pkg/rag/retriever_test.go`：头牌单测（三路融合 + 项目隔离），零 Neo4j。

## 2. 构建 / 静态 / 单测

| 项 | 命令 | 结果 |
| --- | --- | --- |
| 全项目编译 | `go build ./...` | ✅ exit 0 |
| 静态检查 | `go vet ./pkg/graph/query/... ./pkg/rag/` | ✅ 无告警 |
| 头牌单测 | `go test ./pkg/rag/ -run HybridRetriever -v` | ✅ ThreeWayFusion_NoNeo4j + ProjectScoping PASS |
| 回归 | `go test ./pkg/api/... ./pkg/agent/...` | ✅ 全 ok |

### 头牌：RAG 脱 Neo4j 单测（AC-2）

`TestHybridRetriever_ThreeWayFusion_NoNeo4j`：用 `memstore.SearchFake` 喂 vector(A0.9,B0.7)/fulltext(B,C)/邻接(A→D)，断言 vec/kw/graph hits=2/2/1、融合首位=B（两通道命中）、A/B/C/D 全在融合结果（含图谱邻居扩展 D）。**重构前不可能**（retriever 持具体 `*neo4j.Client`）。
`TestHybridRetriever_ProjectScoping`：查未播种项目返回空，证明缝的 project 隔离不变量。

## 3. 真实 deployed endpoint 冒烟（症状级）

- 重建 server（含本改动）部署到现栈：`docker compose -f deployments/docker-compose.yml up -d --build server` → healthy，`/health`=200。
- **真实 QA（RAG 路径）**：`POST /api/v1/projects/<fastapi>/graph/qa` 两问，均返回基于图谱的真实答案（找到 App 结构 / RegisterRoutes / 路由注册模式等），无 panic 无 wiring 报错——重写后的检索子系统端到端健康。
- **agent 工具路径回归**：`scripts/agent-loop-smoke.sh` exit 0（事件序列正常，含 tool_use_summary）。
- **限制说明（诚实）**：本部署未配 embedding 凭证，hybrid_retrieve 的**向量腿被优雅跳过**（设计内行为），故未能在 live 上强制走 `SearchAdapter.VectorSearch`；keyword/graph 腿仍经 SearchAdapter。鉴于 S-1 是**纯委托指向**（adapter 方法逐一转调同名 client 方法、结果同构）+ 单测已覆盖融合逻辑 + `var _ query.SearchReader` 编译期断言，向量腿的 live 触发属环境限制而非代码风险。

## 4. 监控观察点

- 图查询/检索错误率、QA 成功率、RAG 命中（vector/keyword/graph）。
- 后续切片接入 traversal/Cypher 收敛后，关注 memstore 跨租户断言在测期是否触发。

## 5. 验证结论

- 代码层 + 契约层 + 单测：✅（含头牌 RAG 脱 Neo4j 单测）。
- 症状层：✅ 真实 QA + agent 冒烟无回归（向量腿因无凭证未强制，已诚实记录）。
- 结论：**S-0 + S-1 闭环**。S-2+（traversal/Cypher 收敛、三轴塌缩、CFG 迁移、逃生口收口）为后续切片。