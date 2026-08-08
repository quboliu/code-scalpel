# 现状与源码证据

> task-id: `202608081240-redraw-container-architecture`

## 现图问题

- 四层容器分组存在，但全部节点和连线权重接近，主链不突出；
- Decompiler 为悬空节点；
- Hocuspocus 的 internal callback 没有表现；
- Prometheus 只连 API/Analysis Worker，未体现 Generation Worker scrape；
- Next.js BFF/SSR 到 Gin API 的服务端调用没有表现；
- 图适合源码维护，但视觉精度不足，不适合作为文章中的主展示图。

## 已核验拓扑

| 关系 | 正式证据 |
|---|---|
| Caddy Edge `:8000` → Next.js `:3000`、Gin API `:8080`、Hocuspocus `:1234` | `backend/deployments/reverse-proxy/dev/Caddyfile` |
| Next.js BFF/SSR → Gin API | `frontend/docker-compose.yml` 的 `CS_BACKEND_URL` |
| Gin API → PostgreSQL、Neo4j、Redis、MinIO | `backend/deployments/docker-compose.yml` server env/depends_on |
| Gin API → Decompiler `:8090` | 同文件 `DECOMPILER_URL`；`backend/pkg/api/files/service.go` |
| Hocuspocus → Gin internal collab API → PostgreSQL | `backend/deployments/hocuspocus/index.js`；`backend/pkg/api/space/collab.go` |
| PostgreSQL → 多语言 Analysis Worker 容器 | 每个语言容器自身都是完整 Go worker，独立 claim 对应语言 Job，再在本容器内启动 analyzer subprocess；不是一个中央 Analysis Worker 通过网络调用 runtime |
| Analysis Workers ↔ PostgreSQL/MinIO，→ Neo4j | `cmd/worker/main.go` 与 worker 写图实现 |
| PostgreSQL → Generation Worker；Neo4j → Generation Worker；Generation Worker ↔ PostgreSQL/MinIO | generation/artifact processor 以 `SKIP LOCKED` claim；读取图上下文，持久化 run/artifact，读取证据并写产物 |
| Gin、Go/Java/Rust Analysis Workers、Generation Worker metrics → Prometheus → Grafana | `backend/deployments/prometheus/prometheus.yml`；当前 scrape 配置没有 C/C++/Python/TypeScript/Polyglot worker |
| Gin API → PlantUML/D2/Mermaid renderers | `backend/pkg/api/render_proxy.go`、draw validation/render 实现和 `render-internal` 网络 |

## 口径边界

- 图展示的是当前本地多容器运行栈，不宣称是 Kubernetes 或微服务架构；
- Edge 与正式前端分属独立 compose，但共同构成当前访问路径；
- Mermaid renderer 只在 internal network；PlantUML/D2 有独立 renderer；
- `worker-*-runtime` 虽以 runtime 命名，但每个容器都运行完整 worker 主程序；图中统一画成 Analysis Workers 集群，禁止画成中央 worker 的网络下游；
- 实线用于主要业务/任务数据流，虚线用于 internal callback/辅助调用，点线用于 metrics。
