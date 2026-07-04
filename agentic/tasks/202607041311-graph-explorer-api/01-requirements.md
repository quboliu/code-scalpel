# 01 需求分析 — graph-explorer-api（P 级）

task-id：`202607041311-graph-explorer-api`
分支：`feat/graph-explorer-api`（基于 `feat/studio-nodes`）

## 背景

前端 v1 的 `/codesets/[id]/graph` 页面要升级为融合 Nebula Graph Explorer 与 Neo4j Browser 精髓的图探索器（三栏：实体目录 + 探索画布 + 属性面板，G6 v5 引擎）。调研结论：探索器需要的地基能力（邻居展开、多选取子图、全路径、schema 内省、图统计、全文实体搜索）**后端 query seam 层均已实现**（`pkg/graph/query/*.go` + `neo4jstore` adapter），仅被 agent 工具 / RAG / MCP 内部消费，没有 REST 端点。本任务把这六项能力以只读 REST 端点暴露给前端，并给高危的裸 Cypher 端点补上限流。

## 目标

1. 新增六个只读 REST 端点（统一挂 `/api/v1/projects/:id/graph` 前缀，走既有 authMiddleware 与项目归属校验）：
   - `GET /graph/neighbors` — 批量节点邻居展开（方向 / 边类型 / 数量上限可控）
   - `GET /graph/subgraph` — 按 elementId 集合取导出子图（节点 + 其间全部边）
   - `GET /graph/analysis/all-paths` — 两点间全部调用路径（区别于既有 call-path 只有最短路）
   - `GET /graph/schema` — 图 schema 内省（label 集 / 关系类型集 / 属性键）
   - `GET /graph/statistics` — 图统计（节点边总量、按类型分布、密度、平均度数）
   - `GET /graph/search` — 实体全文 / 关键词搜索（跨类型，画布搜索框用）
2. 给 `POST /graph/query`（裸 Cypher）加限流（graph 路由现状零限流，该端点直打 Neo4j 且校验器脆弱）。

## 非目标

- 不改 Neo4j schema、不加索引、不动布局管线。
- 不改动任何既有端点的路径与响应契约。
- 不做写操作端点；六件套全部只读。
- 前端消费（探索器 UI）属任务 ②（`graph-explorer-fusion`，前端仓库），不在本任务。

## 用户故事

- 作为工程师，我在探索画布上双击一个函数节点，能按「出边 / 入边 / 双向 + 边类型 + 上限」拉出邻居，逐步长出调用图（Nebula Expand 范式）。
- 作为工程师，我框选多个节点后点「补全一度边」，画布自动补齐它们之间实际存在的全部关系。
- 作为工程师，我选定 A、B 两个函数查「全部调用路径」，回答「A 到底有几条路走到 B」。
- 作为工程师，我打开 graph 页面即可在左栏看到本项目有哪些实体类型 / 关系类型及数量，点一下就能上手（Neo4j Database Information 范式，零查询冷启动）。
- 作为工程师，我在画布搜索框输入关键词即可跨类型搜到实体并上图。

## 输入输出（契约草案，详见 03-design）

六个端点全部：入参走 query string；出参 JSON（`/graph/schema`、`/graph/statistics` 无入参）；错误统一走既有 `ErrorResponse` 形态；全部要求项目归属校验（复用既有 handler 的 project ownership 检查路径）。

## 影响范围

- `pkg/api/graph/`：新增 handler 与 DTO，`RegisterRoutes` 注册六条路由 + query 限流中间件。
- `pkg/graph/`（Service 层）：为六项能力补薄透传方法（handler → Service → 既有 Reader seam）。
- `pkg/api/middleware/rate_limit.go`：复用既有限流器给 `/graph/query` 挂配置。
- 不触碰：数据库 migration、worker、既有端点、鉴权。

## 约束

- P 级（新增公共接口）：需风险评估 / 回滚 / 灰度 / 监控四件套（见 03-design）。
- 只读铁律：全部端点不得产生写路径；all-paths / neighbors 必须有 depth / limit 钳位，防 Neo4j 爆炸查询。
- 响应 DTO 与既有 `GraphNode` / `GraphEdge` 形态对齐，前端免二次适配。

## 风险

- 全路径查询在稠密图上可能指数爆炸 → maxDepth / limit 双钳位（服务端硬上限，不信任前端入参）。
- neighbors 高扇出节点（如工具函数被数千处调用）→ 每节点邻居数上限 + truncated 标记。
- `/graph/query` 加限流可能影响既有消费方 → 全仓 grep 确认目前只有前端 `api.graph.query`（v1 前端 graph 路由零消费）与测试在调，限流阈值按交互式使用设定即可。

## 验收标准

1. 六个端点在 live 栈（`:8080`）对 demo 项目（prometheus sample）逐个 curl 验证：返回 200、字段完整、数量与 Neo4j 实况自洽。
2. 钳位生效：超限入参被钳到上限并可观察（响应字段或日志）。
3. `/graph/query` 限流触发时返回 429。
4. `make test-unit` 通过；新增 handler 有单测（memstore fake 驱动）。
5. 既有端点回归：`GET /graph`、catalog 三件、analysis 抽查若干，行为不变。
