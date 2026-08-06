# 现状分析：v1 架构事实清单

> 由 Explore subagent 于 2026-06-11 对 main 分支全库勘察产出，作为 v2 概要设计的事实底座。仅记录现状，处置策略见 `docs/design/v2-overall-design.md` 第二章。

## 1. 代码库顶层结构

| 目录 | 职责 |
|------|------|
| `cmd/` | 13 个可执行入口（server/worker/mcp/cli/healthcheck/ir-inspect/bench-*/spike-*） |
| `internal/` | bootstrap（迁移+seed）、config、database、models（GORM 模型） |
| `pkg/` | agent、analyzer、api、graph、mcp、queue、rag、routine、storage 等 25 个子包 |
| `web/app/` | Next.js 14 前端，App Router |
| `proto/ir/v1/` | IR proto 定义（analysis.proto） |
| `deployments/` | docker-compose 族（主/HA/perf/ci/smoke/verify），Prometheus/Grafana 配置 |
| `skills/` | 7 个产品内置技能（SKILL.md，seed 入库） |
| `docs/adr/` | 18 个 ADR（0001–0018） |

## 2. 后端服务拓扑

| 入口 | 职责 | 通信方式 |
|------|------|----------|
| `cmd/server` | HTTP API（Gin，`:8080`，BasePath `/api/v1`） | HTTP/SSE；PG LISTEN/NOTIFY |
| `cmd/worker` | 分析 worker，多模式：`generation`/`space-backfill`/`<language>` | PG SKIP LOCKED（`jobs` 表）+ LISTEN/NOTIFY 唤醒，写 Neo4j |
| `cmd/mcp` | MCP stdio 服务，直连 Neo4j，暴露 10 类分析工具（`pkg/mcp/server.go`） | stdio |
| 其余 | cli / healthcheck / ir-inspect / bench-* / spike-* | 本地 |

server 经 `pg_notify(job_ready_<lang>)` 通知 worker；worker 完成后经 `pg_notify(job_completed)` 通知 server 失效 Redis 缓存。

主 compose 容器：postgres、neo4j、minio、redis、server、decompiler（`:8090`）、hocuspocus（Yjs `:1234`）、worker × 7（go/java/rust/c/cpp/python/ts）+ generation-worker、frontend（`:3000`）、plantuml-server、d2-renderer、mermaid-renderer、prometheus（`:9090`）、grafana（`:3001`）。

## 3. 多语言分析引擎

| 语言 | 引擎 | 代码位置 | IR 产出 |
|------|------|---------|---------|
| Go | go/packages + SSA + 类型系统 | `pkg/analyzer/golang/` | 进程内直接产 `AnalysisResult` |
| Java | SootUp（默认）/ JDT（备选） | `pkg/analyzer/javasoot/`、`javajdt/` | fork subprocess → stdout proto |
| Rust | Joern v4（默认）/ rust-analyzer（备选） | `pkg/analyzer/joern/`、`rustanalyzer/` | rust2cpg → cpg-to-ir.sc |
| C / C++ | Joern v4（c2cpg） | `pkg/analyzer/joern/` | 同 Joern 路径 |
| Python | Joern v4（pysrc2cpg） | `pkg/analyzer/joern/` | 同 Joern 路径 |
| TS/JS | TypeScript Compiler API | `pkg/analyzer/typescript/` | fork Node → stdout proto |
| 通用 fallback | tree-sitter（仅符号节点，不产调用边） | `pkg/analyzer/treesitter/` | 节点 IR |

Neo4j 写入：worker → `pkg/graph/neo4j/writer.go`（`WriteIR`/`WriteIRIncremental`）→ `validate_ir.go` 校验 → 分阶段 Cypher upsert；`GraphWriteLimiter`（PG advisory lock）控制并发写。

## 4. 数据存储清单

- **PostgreSQL**（pgvector/pg16 + ltree）：users、projects（owner+visibility）、jobs、skills（统一技能表）、agent_sessions/steps/trace_events、conversations + conversation_messages（ADR 0016 统一会话）、document_collections/documents、diagram_sets/versions/embeddings（pgvector 1536 维 content/style 双轴）、diagram_templates/versions、routines + routine_runs、project_space_items/revisions/blobs（ltree + CAS）、generation_runs/artifacts、graph_insight_snapshots、studio_labels 等。`advisor_conversations`/`advisor_messages` 表已 drop（结构体保留作 DTO 适配）。
- **Neo4j**（5-community + APOC）：代码知识图谱；`entity_embedding` VECTOR 索引 + `entity_fulltext` FULLTEXT 索引。
- **MinIO**：代码 zip、Space CAS blob、diagram 缩略图、generation artifact。
- **Redis**：Space 读穿缓存（NoopClient 兜底），512MB allkeys-lru。
- **文件系统记忆**：`pkg/agent/global_memory.go`，JSON 文件（`.data/server-memories` 卷挂载），无向量检索。

## 5. Agent/Harness 现状

- 统一 Engine（`pkg/agent/engine.go`）= AgentLoop（native tool_use，streaming/batch 双 producer）+ Planner legacy fallback（`runPlannerBased`，`planner.go` 未删除）。
- contextmanager（窗口预算 + Compactor 压缩）已落地。
- Cody：`pkg/agent/advisor.go` 包装统一 Engine（surface=`cody`），经 `codyHeadToAdvisor()` 适配旧 DTO；前端 `useAdvisorStore` + `/advisor/*` API 命名残留。
- Draw chat：strangler——有 conversation_id 走统一 Engine（surface=`draw`），否则回落旧单发路径（`drawchat/service.go:57`）。
- Graph QA：`unified_qa.go` 存在但 `UNIFIED_QA_ENABLED=false` 默认关闭。
- Skill：统一 `skills` 表 + `seed_skills.go`/`seed_engine_skills.go` idempotent seed。
- Provider Registry：DeepSeek/OpenAI/Claude/Qwen/MiniMax/GLM/Custom。

## 6. 前端结构

Next.js 14 + React 18 + TS + Zustand 5。主要路由：`/codesets`、`/graph-db/[codesetId]`、`/doc-collections`、`/diagram-sets`、`/skills`、`/market`、`/tasks`（+agent/all/routines/services）、`/tack`（llm/memory/skills/tools/workflows）、`/studio`、`/workbench`（code/doc/draw）、`/assistant`。Cody 组件 `components/cody/Cody.tsx` 消费 `useAdvisorStore`。

## 7. MCP / API 对外表面

- MCP：已实现（go-sdk，stdio transport，10 类图谱工具 + Playbook instructions），无 HTTP 形态。
- REST：`/api/v1` + JWT Bearer；服务间 `INTERNAL_TOKEN`；分级限速中间件。

## 8. Routine / Hook / 记忆现状

- Routine：模型、调度器（SKIP LOCKED）、API、Cody 工具、前端 `/tasks/routines` 全部已合 main 并运行；预制 handler 仅 `AutomationDigest` 一个。
- Hook：`pkg/agent/hooks.go` 为 Agent 循环内部钩子（metrics/持久化），非平台级事件 hook。
- 记忆：仅用户级 JSON 文件（GlobalMemoryStore），无项目级记忆，无语义检索。

## 9. 已识别技术债（带代码证据）

| # | 技术债 | 证据 |
|---|--------|------|
| 1 | visibility 词表收敛未彻底，query 层仍查 `'system'` | `pkg/api/market/service.go:72,84,181,340` 等 |
| 2 | Planner 旧路径残留 | `pkg/agent/planner.go`；`loop.go:920` fallback |
| 3 | Draw chat strangler 未收口 | `drawchat/service.go:57-58` |
| 4 | advisor 命名残留（前后端） | `internal/models/advisor.go`；`useAdvisorStore.ts`；`/advisor/*` 路由 |
| 5 | Unified QA 默认关闭，旧 text-to-Cypher 路径并存 | `docker-compose.yml:169` |
| 6 | Space blob backfill 长期挂账 | `cmd/worker/main.go:64-65` |
| 7 | markdown 模板双目录重复 | `bootstrap/templates/markdown/` 与 `markdown_examples/` |
| 8 | Neo4j `entity_embedding` 向量索引空置（WriteIR 不写 embedding） | `pkg/graph/neo4j/client.go:393` 查询 vs writer 不 SET |
