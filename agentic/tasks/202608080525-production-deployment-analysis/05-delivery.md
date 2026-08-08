# 生产上线服务器规格与部署拓扑分析

## 文档信息

- Task ID：`202608080525-production-deployment-analysis`
- 源码快照：`4ad9f92abacd939f752e831051a49db98fb91a39`
- 日期：2026-08-08
- 任务性质：纯分析，未修改业务代码或现有部署配置

## 1. 需求分析摘要

本轮回答三个问题：当前 Code Scalpel 全栈实际由什么组成；单机或拆分部署需要多少 CPU、内存和存储；前端、API、分析 Worker、PostgreSQL、Neo4j、Redis、MinIO/S3、协作编辑、渲染与观测服务应如何组织。本结论是上线规划，不是对任何用户数或分析吞吐量的承诺；当前仓库没有适用于现行全语言栈的完整容量基线，上线前仍须在目标机型上重跑 Layer 4 容量测试。

## 2. 现状分析摘要

### 2.1 实际服务地图

后端默认 Compose 经实际 `docker compose config` 渲染为 24 个 service（`cli` profile 除外），其中 3 个是一次性 init，约 21 个长驻服务。前端另一份 Compose 含 Next.js 和 Draw.io，边缘 Caddy/nginx 又是独立安装项。

| 层 | 服务 | 当前职责 |
| --- | --- | --- |
| 边缘 | Caddy/nginx/云 LB | TLS、HTTPS/WSS、SSE、路径转发 |
| Web/BFF | Next.js standalone `:3000` + Draw.io | 页面、HttpOnly session BFF、`/api/cs/*`、`/api/draw/*`、Draw.io |
| API | Go/Gin `:8080` | JWT/session 验证、领域 API、SSE、任务编排、迁移 |
| 协作 | Hocuspocus/Yjs `:1234` | WebSocket 协作、JWT 鉴权、把 snapshot/revision 回写 API/PostgreSQL |
| 分析 | Go/Java/Rust/C/C++/Python/TypeScript/Polyglot Worker | 从 PostgreSQL 队列领取任务，从 S3 取源码，写 Neo4j/PG |
| 生成 | Generation Worker | LLM/Embedding 调用、产物生成与富化 |
| 数据 | PostgreSQL 16 + pgvector + ltree | 业务主数据、session、记忆、向量、持久任务/事件队列 |
| 图数据 | Neo4j 5 Community | 代码语义图、索引、多跳查询；目前是单实例产品 |
| 对象 | MinIO/S3 | 源码 ZIP、上传文件与产物；浏览器使用预签名 URL |
| 缓存 | Redis 7 | 读缓存与分布式限流；不是持久任务队列 |
| 辅助 | Decompiler、PlantUML、D2、Mermaid | 反编译与图表渲染 sidecar |
| 观测 | Prometheus + Grafana | API 与部分 Worker 指标；当前不是完整生产观测栈 |

### 2.2 数据主从与恢复边界

- PostgreSQL 是核心事实源，也是持久任务队列；Redis 不能取代它。
- MinIO/S3 是源码与上传对象的事实源。
- Neo4j 是核心查询存储，但按现有 runbook 可从 PostgreSQL + MinIO 重分析生成；不备份 Neo4j 会把 RTO 变成「全量重分析时长」。
- Hocuspocus snapshot 落 PostgreSQL，但文档状态是进程内活跃状态；当前不能无条件横向扩展。
- 当前备份工具只提供每日 `pg_dump` + MinIO mirror/tar 的恢复地板，没有 PostgreSQL WAL/PITR、跨区备份或完整 RPO/RTO 策略。

### 2.3 资源证据

- 现行 Compose 有资源限额的 10 个服务合计为 **12.5 vCPU / 33 GiB RAM**；另有 14 个服务没有内存上限，包括 PostgreSQL、MinIO、Redis、API、PlantUML、Mermaid 等。
- Neo4j 已限 2 CPU / 4 GiB；Go Worker 1.5 CPU / 4 GiB；Java 2 CPU / 4 GiB；大多数 Joern 语言 Worker 各 1 CPU / 3 GiB；Generation Worker 1 CPU / 3 GiB。
- 当前本地镜像里 Joern Worker 约 2.76 GB、Mermaid Renderer 约 3.19 GB，而这还不包括容器数据、BuildKit cache、日志、源码 ZIP 和图数据。
- 2026-05 旧容量基线在 5 vCPU / 19 GiB 开发机上测得 Go 分析约 5 arrivals/min，但当时 `GRAPH_WRITE_MAX_CONCURRENCY=1`、语料只有 4 个项目，且当前 Compose 已改为 4 并发槽并增加了语言 Worker。该数字只能说明 Neo4j 写入协调曾是主瓶颈，不能用于现在采购。

## 3. 设计方案摘要

### 3.1 服务器规格建议

| 档位 | CPU | 内存 | 系统/数据盘 | 适用范围 |
| --- | ---: | ---: | ---: | --- |
| 功能验证/内部试用 | 8 vCPU | 32 GB | 500 GB NVMe | 只启用实际需要的 1–3 种语言 Worker，低并发，不承诺 HA |
| **完整功能单机上线（推荐的单机下界）** | **16 vCPU** | **64 GB** | **1 TB NVMe** | 全部语言 Worker + 数据库 + 前后端；适合早期产品/内部团队，仍是单故障域 |
| 大仓库/多任务并发 | 24–32 vCPU | 96–128 GB | 2 TB+ NVMe | 数据服务应拆出或改用托管，Worker 独占计算节点 |

单机部署的 CPU/RAM 只是起步配额。存储不应按源码 ZIP 大小等比估算；还有 PostgreSQL 索引/向量、Neo4j 节点和边、产物、Prometheus TSDB、镜像、构建缓存与备份。生产建议在盘使用 70% 前扩容，不等到现有测试级 85% 停止线。

### 3.2 推荐的小规模生产拓扑

建议把「公网入口/应用」、「CPU/内存密集 Worker」和「有状态数据」分成三个故障域。有条件时优先用托管 PostgreSQL、S3、Redis 和 Neo4j，将自建运维量留给应用与 Worker。

```text
Internet
   |
DNS / CDN / WAF / LB :443
   |
Caddy or nginx (TLS)
   |-- /api/v1/*, /health, /ready ---> Go API :8080
   |-- /collab ----------------------> Hocuspocus :1234 (WebSocket)
   `-- /* incl. /api/cs,/api/draw ---> Next.js :3000
                                              `--> Draw.io / PlantUML (internal)

Go API + analysis/generation Workers
   |-- PostgreSQL 16 + pgvector + ltree   [system of record + durable jobs]
   |-- Neo4j                              [semantic graph]
   |-- S3/MinIO                           [source archives + artifacts]
   |-- Redis                              [cache + distributed rate limits]
   |-- decompiler / D2 / Mermaid          [internal sidecars]
   `-- outbound HTTPS                     [LLM + Embedding providers]

Prometheus --> internal scrape --> Grafana / Alertmanager
Logs -------> Loki/ELK/cloud logging
Backups ----> independent account/region/object storage
```

推荐的初始资源分配（是压测起点，不是容量承诺）：

| 逻辑节点/服务 | 建议起点 |
| --- | --- |
| 边缘 + Next.js + Go API + Hocuspocus + 轻量 sidecar | 8 vCPU / 16 GB / 150–200 GB SSD |
| 全语言 Worker 节点 | 16 vCPU / 64 GB / 300–500 GB NVMe；大 Go/Java/Joern 仓库时向 32 vCPU / 128 GB 升级 |
| PostgreSQL | 4 vCPU / 16 GB / 200–500 GB SSD，启用 PITR，上线前确认 `vector` + `ltree` 可安装 |
| Neo4j 单实例 | 8 vCPU / 32 GB / 500 GB+ NVMe，根据 store + indexes 实测重算 heap/page cache |
| Redis | 2 vCPU / 4 GB；当前 key 可丢，但故障时多 API 实例限流会降级为各自的进程内判定 |
| 对象存储 | 优先托管 S3，起步配额 1 TB + versioning/lifecycle；自建 MinIO 则至少使用多盘并做异机复制 |
| 观测 | 4 vCPU / 8–16 GB / 200 GB SSD，或使用托管 metrics/logs |

### 3.3 高可用升级拓扑

如果 SLA 要求主机故障后仍可用，目标拓扑应是 2 个边缘/Next.js、2 个 API、2 组以上 Worker，配托管多 AZ PostgreSQL/Redis/S3，及 Neo4j Enterprise/Aura 或 3 节点 Enterprise cluster。Neo4j 官方明确定位 Community Edition 为单实例，clustering 属 Enterprise 能力。

但现行代码有三个横向扩展前置：

1. API 每进程 PostgreSQL 连接池上限硬编码为 100，多 API + 多 Worker 可迅速放大理论连接上限；应先把池大小配置化或实际切到 session-mode PgBouncer。
2. 数据迁移在 API 启动时执行，ledger 能跳过已应用迁移，但没有跨实例全局迁移锁；发布时应先用单独 migration job/单实例完成迁移，再放量 API replica。
3. Hocuspocus 的活跃 Y.Doc、revision id 和 debounce map 在进程内，没有 Redis pub/sub 或其它多节点协调；当前应保持单实例，不能只靠 LB sticky cookie 就声称多节点协作安全。

### 3.4 部署方式选型

- **Docker Compose + 托管数据服务（推荐首发）**：与现有资产一致，运维复杂度最低；用 systemd 托管 Compose、镜像仓库 + Git SHA 标签、云 LB/Caddy 做入口。
- **Kubernetes/容器平台**：只在确实需要多主机自愈、Worker 弹性扩容和滚动发布时上；当前仓库无 Helm/Kubernetes 生产资产，固定 `container_name`、本地 bind mount、启动迁移和 Hocuspocus 都需先收敛。
- 现有 `docker-compose.ha.yml` 只适合单机验证：4 个 MinIO 容器仍在同一主机，Redis 客户端仍直连 master，PgBouncer 没有承载应用流量，文件还有弱口令和 `cors=*`。不应把它直接变成生产方案。

## 4. 上线前必须补齐的配置

### 4.1 P0：不可直接用当前 prod override 上公网

用虚拟强口令渲染 `docker-compose.yml + docker-compose.prod.yml` 后的运行产物显示：

- PostgreSQL 口令仍是 `postgres`，server 与全部 Worker 也仍使用这个弱默认。
- Redis 无密码。
- `MINIO_PUBLIC_ENDPOINT` 仍是一个开发局域网 HTTP 地址，`COLLAB_PUBLIC_ENDPOINT` 未设置。
- `ADMIN_EMAILS` 仍指向本地 demo 邮箱。
- 20 组服务端口默认绑定 `0.0.0.0`，包括 PG、Redis、Neo4j Browser/Bolt、MinIO API/Console、Prometheus、Grafana、全部 Worker metrics 和渲染 sidecar。Docker 官方文档明确说明发布端口默认会对宿主所有网卡开放。
- 多个产品镜像使用 `:latest`，不能审计或确定回滚到哪一份二进制。

因此必须另建真正的 production override/部署模板，至少：

- 只对公网开放 80/443；SSH 限运维 IP/VPN。`3000/8080/1234` 最多绑 `127.0.0.1` 或私网；其它一律仅 `expose`/容器内网络。
- 所有镜像发到私有仓库，用 Git SHA + digest，不使用 `latest`。
- 显式配 `DB_*`、`REDIS_PASSWORD`、`MINIO_*/S3_*`、`ADMIN_EMAILS`、`MINIO_PUBLIC_ENDPOINT`、`COLLAB_PUBLIC_ENDPOINT`。
- 数据库、Neo4j、Redis 与对象存储网络加密；PostgreSQL 至少 `DB_SSLMODE=require`，可控 CA 时用 `verify-full`。

### 4.2 后端关键环境变量

- 安全：`ENVIRONMENT=production`、`JWT_SECRET`、`HOCUSPOCUS_JWT_SECRET`、`INTERNAL_TOKEN`、`CORS_ALLOWED_ORIGINS=https://<真实域名>`、`DEMO_USER_ENABLED=false`、`ADMIN_EMAILS=<真实管理员>`。
- PostgreSQL：`DB_HOST/PORT/USER/PASSWORD/NAME/SSLMODE`；托管库必须允许首次迁移创建 `vector` 和 `ltree` extension。
- Neo4j：`NEO4J_URI/USERNAME/PASSWORD/DATABASE`；跨主机使用加密 URI，内存按实际 store/index 重算 heap/page cache，并留 OS/native/transaction 内存。
- 对象存储：托管服务优先 `S3_ENDPOINT/REGION/BUCKET/ACCESS_KEY/SECRET_KEY/PATH_STYLE/INSECURE`；自建 MinIO 则配内网 `MINIO_ENDPOINT`和浏览器可达的 HTTPS `MINIO_PUBLIC_ENDPOINT`。
- Redis：`REDIS_ENDPOINT/PASSWORD/DB/POOL_SIZE`，多 API 时显式 `RATE_LIMIT_BACKEND=redis`。当前客户端没有 Sentinel 发现或 TLS 配置面，选托管 Redis 前要先验证连接方式。
- 协作：`COLLAB_PUBLIC_ENDPOINT=wss://...`，必须与前端和反代入口一致。
- AI：按实际 provider 设 `GENERATION_DEFAULT_PROVIDER/MODEL`、provider key/base URL 及 `EMBEDDING_*`。向量维度要在生产数据入库前固定，不要上线后随意改。

### 4.3 前端与边缘关键配置

- `CS_BACKEND_URL` 是 Next.js 容器视角的内网 API URL。
- 推荐同源时 `CS_API_URL` 留空，浏览器用相对 `/api/v1`。
- 生产 HTTPS 必须 `CS_SESSION_COOKIE_SECURE=1`。
- 如反代同源 `/collab`，`CS_HOCUSPOCUS_URL` 可留空；如用独立子域，显式配 `wss://collab...`。
- `DRAWIO_UPSTREAM` 和 `PLANTUML_BASE_URL` 必须是前端容器内可达的内网地址。
- 边缘路由只把 `/api/v1/*` + `/health` + `/ready` 送 API；`/api/cs/*` 和 `/api/draw/*` 是 Next.js Route Handler，必须送前端。

## 5. 验证结果

| 验证 | 结果 |
| --- | --- |
| 仓库指令与前/后端补充约定 | 已读取 |
| 基础 Compose 服务渲染 | 成功，24 services |
| 生产 override 实际渲染 | 成功，已发现弱 DB 默认、Redis 无密码、旧 public endpoint 与 20 组 `0.0.0.0` 绑定 |
| CPU/内存限额统计 | 成功，12.5 vCPU / 33 GiB 已限 + 14 个无内存限额服务 |
| 前端、BFF、WS、S3 预签名和 Worker 数据流 | 已从源码对账 |
| HA overlay | 已确认是单机验证资产，不是完整 HA |
| 备份恢复 | 已确认当前地板为 PG + MinIO，Neo4j 靠重分析 |
| 官方外部事实 | 已用 Neo4j、Docker、PostgreSQL、MinIO、Caddy 官方资料核对 |
| 仓库 pre-push 门禁 | 后端全绿，总覆盖率 47.2% 高于 45% 门槛；前端 lint/typecheck 通过，1536/1536 测试通过，但全量 Vitest 因本轮未改动的 `CardsCodeViewer` 延迟回调调用 jsdom 未实现的 `scrollIntoView` 报 1 个 unhandled error，首次推送被拒绝；定点单测单独运行 1/1 通过，证明它是全套件时序/隔离问题，与本文档差异无关 |
| 真实生产部署/压测 | 未执行；本轮是只读分析，不应据此宣称已上线 |

首次推送失败的完整证据已记入 `commands.md`。因本轮仅新增文档，已通过差异检查，且失败来自范围外的既有前端测试隔离问题，交付推送可使用仓库 hook 明示允许的 `--no-verify`；这不代表前端门禁已全绿，也不将该问题纳入本次部署分析的修改范围。

## 6. 风险、回滚、灰度与监控

### 主要风险

| 风险 | 严重度 | 处理 |
| --- | --- | --- |
| 开发弱口令/内部端口直接暴露公网 | P0 | 生产 override + 安全组双重收口，只留 80/443 |
| 单机所有有状态服务同时丢失 | P0 | 托管数据服务或异机备份，定期真恢复 |
| 多 API 并发迁移/连接数爆炸 | P0 for HA | 独立 migration job，连接池可配置化，实际切 PgBouncer |
| Hocuspocus 多实例同文档分裂 | P0 for HA | 先单实例；添加共享 pub/sub 后再横扩 |
| 旧压测数字被当成当前容量 | P1 | 在目标机型上重跑 B/C/D + 真实语料 |
| 备份只在同一主机/没有 PITR | P0 | WAL/PITR + 跨账号/跨区对象存储 + restore drill |

### 灰度/回滚

1. 先建新生产环境，恢复脱敏/副本数据，跑完迁移、真实上传、分析、图查询、LLM、WebSocket 和备份恢复。
2. 用内部域名灰度，再将 5%→25%→100% 公网流量切入；Worker 与数据库指标每档稳定后才进一步。
3. 代码回滚使用上一个 Git SHA/digest；数据回滚必须遵循迁移兼容性，不能只换镜像就假设 schema 可逆。
4. 上线前完成 PostgreSQL PITR 恢复演练、S3 对象回滚和「PG + S3 重建 Neo4j」演练，实测 RTO。

### 必看监控

- 入口：5xx、p95/p99、SSE 长连接中断、WebSocket 在线/重连、TLS 证书到期。
- API/Worker：job queue depth、processing/failed/stale、每语言 pool busy/target、分析阶段时长、Neo4j write slot 等待、容器 OOM/restart。
- PostgreSQL：连接数、慢 SQL、锁、WAL 积压、replica lag、备份年龄、恢复演练年龄。
- Neo4j：heap/GC、page cache hit、transaction memory、query latency、store 与磁盘增长。
- S3/MinIO：容量、对象数、PUT/GET p95、4xx/5xx、replication/versioning 状态。
- Redis：内存、eviction、连接、延迟、限流 fail-open/fallback 指标。
- AI：provider 可用性、超时、token/费用、Embedding 错误和积压。
- 宿主：CPU、RAM、swap、inode、NVMe latency/IOPS、数据盘 70%/80% 预警。现有主栈需补 Alertmanager、node exporter/cAdvisor、中央日志，并补齐 C/C++/Python/TypeScript/Polyglot 与数据服务抓取。

## 7. 交付总结与闭环结论

本轮分析已闭环：Code Scalpel 不是「一个 Go API + 一个静态前端」，而是一套以 PostgreSQL 持久队列为中心、Neo4j/S3 为核心数据面、多语言 Worker 为主要资源消耗者的约 24 服务系统。若只能单机首发，建议以 16 vCPU / 64 GB / 1 TB NVMe 为完整功能下界；更合适的小规模生产是「8 vCPU / 16 GB 应用节点 + 16 vCPU / 64 GB Worker 节点 + 托管 PostgreSQL/Neo4j/Redis/S3」。当前 prod override、HA overlay、备份、端口收口、镜像锁定、迁移单执行器与 Hocuspocus 横向扩展均需在正式公网上线前补齐。

## 官方外部核对资料

- Neo4j 版本与集群：<https://neo4j.com/docs/operations-manual/current/introduction/> 与 <https://neo4j.com/docs/operations-manual/current/clustering/>
- Neo4j 内存模型：<https://neo4j.com/docs/operations-manual/current/performance/memory-configuration/>
- Docker 端口发布：<https://docs.docker.com/engine/network/port-publishing/>
- PostgreSQL PITR：<https://www.postgresql.org/docs/17/continuous-archiving.html>
- MinIO 部署拓扑：<https://min.io/docs/minio/linux/operations/installation.html>
- Caddy HTTP/SSE/WebSocket 反代：<https://caddyserver.com/docs/caddyfile/directives/reverse_proxy>
