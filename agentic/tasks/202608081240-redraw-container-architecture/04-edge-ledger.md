# 逐箭头源码账本

> task-id: `202608081240-redraw-container-architecture`
>
> 规则：图中没有账本证据的箭头一律不画。方向表达调用、claim、读写或 scrape 语义，不把 `depends_on` 冒充业务数据流。

## 1. 接入与协同

| 图中箭头 | 语义 | 唯一事实依据 |
|---|---|---|
| Browser → Caddy Edge `:8000` | 当前统一同源入口 | `backend/deployments/reverse-proxy/dev/docker-compose.edge.yml` 与 `Caddyfile` |
| Edge → Next.js `:3000` | 页面、`/_next`、`/api/cs`、`/api/draw` | `Caddyfile` 默认 `handle` |
| Edge → Gin API `:8080` | `/api/v1/*`、health、ready | `Caddyfile` 的 `@backend` |
| Edge → Hocuspocus `:1234` | `/collab` WebSocket | `Caddyfile` 的 `@collab` |
| Next.js → Gin API | BFF/SSR 服务端调用 | `frontend/docker-compose.yml` 的 `CS_BACKEND_URL`；`frontend/src/app/api/cs/[...path]/route.ts` |
| Hocuspocus → Gin API | internal snapshot/revision callback | `backend/deployments/hocuspocus/index.js` 的 `postJson('/internal/space/collab/...')` |

## 2. API 辅助工具与存储

| 图中箭头 | 语义 | 唯一事实依据 |
|---|---|---|
| Gin API ↔ PostgreSQL | 业务真相、session、Job、revision | `backend/cmd/server/main.go`、`backend/internal/database/postgres.go` |
| Gin API ↔ Neo4j | 图查询与部分写路径 | `backend/pkg/api/router.go` 的 graph client/read model 装配 |
| Gin API ↔ Redis | cache、rate limit | `backend/pkg/api/router.go` cache/rate limiter 装配 |
| Gin API ↔ MinIO/S3 | 上传、下载、预签名与对象元数据协同 | `backend/pkg/api/router.go` 与 storage client 装配 |
| Gin API → Decompiler `:8090` | class 文件反编译 HTTP 调用 | `backend/pkg/api/files/service.go` 的 `requestDecompile`；compose `DECOMPILER_URL` |
| Gin API → D2/PlantUML/Mermaid Renderers | API proxy、校验、thumbnail reconcile | `backend/pkg/api/render_proxy.go`、`backend/pkg/diagramsets/thumbnail.go`、`backend/pkg/api/router.go` |

## 3. Analysis Workers

| 图中箭头 | 语义 | 唯一事实依据 |
|---|---|---|
| PostgreSQL ↔ Analysis Workers | 按语言 claim Job、heartbeat、status/run 回写 | `backend/pkg/queue/postgres_queue.go`；`backend/cmd/worker/main.go` |
| MinIO/S3 ↔ Analysis Workers | 下载源码对象、读取/写入分析相关对象 | `backend/cmd/worker/main.go` 的 S3 client；worker download/store 路径 |
| Analysis Workers → Neo4j | IR 图写入 | `backend/pkg/worker/worker.go`、`incremental_executor.go` |

以下不是图中箭头：

- Go、Java、Rust、C、C++、Python、TypeScript、Polyglot 是独立 Analysis Worker 容器；
- Java/Joern/TypeScript 等 analyzer subprocess 在各自 worker 容器内运行，不存在中央 Analysis Worker 通过网络调用 `Language Runtimes` 的链路；
- 证据为 `backend/deployments/docker-compose.yml` 各 `worker-*-runtime` service 及其 `LANGUAGE`、DB、Neo4j、MinIO 配置。

## 4. Generation Worker

| 图中箭头 | 语义 | 唯一事实依据 |
|---|---|---|
| PostgreSQL ↔ Generation Worker | claim `generation_runs` 与 artifact jobs，持久化 run/context/artifact | `backend/pkg/generation/processor.go`、`backend/pkg/artifact/processor.go`、`backend/pkg/generation/orchestrator.go` |
| Neo4j → Generation Worker | graph read model、project structure、lexicon/code context | `backend/cmd/worker/main.go` 的 `buildArtifactHandlers` 与 Neo4j readers |
| MinIO/S3 ↔ Generation Worker | evidence 读取、文件/产物发布 | `backend/pkg/generation/exports.go`、`backend/cmd/worker/main.go` 的 `artifactSpacePublisher` |

禁止画 Generation Worker → Renderers：当前 renderer client/thumbnail runner 装配在 Gin API 进程，Generation Worker 生成并持久化 artifact/diagram source，不是这些 renderer 容器的专属调用方。

## 5. 观测旁路

| 图中箭头 | 语义 | 唯一事实依据 |
|---|---|---|
| Gin API → Prometheus | scrape `server:8080/metrics` | `backend/deployments/prometheus/prometheus.yml` |
| Analysis Workers (Go/Java/Rust) → Prometheus | scrape 三个已配置 worker target | 同文件 `worker-go`、`worker-java`、`worker-rust` |
| Generation Worker → Prometheus | scrape `generation-worker:9094/metrics` | 同文件 `worker-generation` |
| Prometheus → Grafana | Grafana datasource/dependency | compose 与 `backend/deployments/grafana/provisioning` |

图中 metrics 箭头必须注明 `Go / Java / Rust`，不能暗示 Prometheus 已抓取所有语言 worker。
