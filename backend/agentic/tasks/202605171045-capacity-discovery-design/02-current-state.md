# 现状分析：v1 已建能力与本任务需补足的差距

## 文档信息

- Task ID: 202605171045-capacity-discovery-design
- 日期: 2026-05-17

## v1 已建压测能力（本任务全部复用）

v1（`202604091030-perf-benchmark-system`，2026-04-09 交付）落地了 6 层资产。

### Layer 1 — 单元 Benchmark

| 文件 | 覆盖热路径 |
| --- | --- |
| `pkg/analyzer/golang/bench_test.go` | LoadPackages → SSA → CallGraph → IR |
| `pkg/graph/neo4j/bench_test.go` | 节点分组、哈希计算、批写入 |
| `pkg/rag/bench_test.go` | RRF 融合、图距离推升 |
| `pkg/agent/bench_test.go` | Agent 上下文压缩 |
| `pkg/api/middleware/bench_test.go` | 限流器并发性能 |

入口：`make bench` / `make bench-baseline` / `make bench-compare`。

### Layer 2 — k6 负载脚本（已建，但目标不同）

| 文件 | 当前用途 | 与容量发现的差距 |
| --- | --- | --- |
| `benchmarks/layer2_load/scripts/graph_queries.js` | 固定 VU 数验证查询 SLO | 不是渐进加压，无法找拐点 |
| `benchmarks/layer2_load/scripts/mixed_workload.js` | 混合负载 SLO 验证 | 同上，且变量不是"项目数"或"并发分析任务数" |
| `benchmarks/layer2_load/config/slo.json` | SLO 阈值定义 | 仅用于通过/失败判定，不输出"上限值" |

### Layer 3 — 集成基准

`benchmarks/layer3_integration/pipeline_bench_test.go`：端到端 4 算法对比（CHA / RTA / VTA / Static），build tag `integration`。

### Layer 4 — Profiling

`benchmarks/profiling/pprof_server.go` + `profile.sh`，build tag `pprof`，独立端口 :6060。

### Layer 5 — CI 回归

`benchmarks/ci/bench_regression.sh`：benchstat 对比 + 15% 退化阈值。

### Layer 6 — 可观测性

- Prometheus 指标（`pkg/metrics/metrics.go`）：
  - `codescalpel_http_requests_total{method,path,status}`
  - `codescalpel_http_request_duration_seconds{method,path}`
  - `codescalpel_http_requests_in_flight`
  - `codescalpel_worker_pool_size{language}` / `_busy` / `_target`
  - `codescalpel_worker_jobs_processed_total{language}`
  - `codescalpel_analysis_stage_duration_seconds{stage}`
- Grafana dashboard：`code-scalpel.json`（全局） + `performance.json`（性能 6 面板）
- pprof 端点：API server 在 :8080，Worker 在 :9091-9094

## 系统架构关键事实（影响容量设计）

### 服务拓扑（14 个 docker-compose 服务）

| 类别 | 服务 | 容量相关属性 |
| --- | --- | --- |
| 关系存储 | PostgreSQL 16 (5433) | 任务队列 + 元数据；可能在元数据量大时成为列表查询瓶颈 |
| 图存储 | Neo4j 5 Community (7687) | Community 版本写并发是已知瓶颈，社区版无 Causal Cluster |
| 对象存储 | MinIO (9000) | 项目 ZIP 存储；磁盘容量 = 单机磁盘容量 |
| Worker | code-scalpel-worker × 4 容器 | Go 2-4 / Java 1-2 / Rust 1-2 / Generation |
| 观测 | Prometheus + Grafana | 已就绪，6 面板 |

### Worker 并发模型（`pkg/worker/worker.go:100-250`）

- 自适应池：`target = pending_jobs + busy_workers`，每 5s 扩缩一次
- 单语言上限：Go 4 / Java 2 / Rust 2
- Worker 沙箱：CPU 300s / Memory 2GB / Files 1024（`docker-compose.yml:196-200`）

### Neo4j 写入协调（`pkg/coordination/coordinator.go`）

- PostgreSQL `pg_try_advisory_lock`，**语言粒度单锁**
- 默认 `GRAPH_WRITE_MAX_CONCURRENCY=1`（串行写入）
- 心跳 30s，超时 10 分钟自动恢复

### 关键 API（容量剧本调用入口）

| 功能 | 路径 | Handler | 容量相关说明 |
| --- | --- | --- | --- |
| 申请上传 URL | `POST /projects/:id/upload-url` | `pkg/api/upload/handler.go:GetUploadURL` | MinIO 预签名 URL，1h 过期 |
| 确认上传 | `POST /projects/:id/upload-complete` | `pkg/api/upload/handler.go:ConfirmUpload` | 哈希 + 元数据持久化（PostgreSQL 写） |
| 触发分析 | `POST /projects/:id/analyze` | `pkg/api/job/handler.go:Create` | 写 job 表 + NOTIFY worker |
| 图查询 | `GET /projects/:id/graph/catalog` | `pkg/api/graph/handler.go:GetCatalogEntities` | Neo4j 查询，支持采样 |

## 本任务需补足的差距

| 差距 | v1 状态 | 容量发现所需 |
| --- | --- | --- |
| 渐进加压剧本 | 无 | 4 个 ramp-up 剧本（存储 / 单语言并发 / 多语言并发 / Soak） |
| 拐点自动判定 | 无 | 多准则矩阵 + 拐点检测逻辑 |
| 真实大型语料 | 无 | 5 档真实开源仓库 + 下载脚本 |
| AdvisoryLock 可观测 | 无（仅有 worker pool 指标） | 新增指标 + PromQL + Grafana 面板 |
| Pending Jobs 趋势可视化 | 数据在 Postgres 但 dashboard 没显示 | 新增 Pending Jobs over time 面板 |
| MinIO PUT 延迟 | 无 | 新增 MinIO 延迟指标与面板 |
| 容量结论文档模板 | 无 | `docs/perf-capacity-baseline.md` 模板 |
| Soak（长时）测试 | 无 | 新增剧本 D，12-24h 跑 |

## 不在本任务覆盖范围的存量问题

- v1 已知遗留（见 v1 `05-delivery.md`）：基线 `baseline.txt` 需首次运行生成、k6 需 server 在跑、pprof 需 build tag
- draw-v2 性能工作（`docs/perf-plan-draw-v2.md`）：方法论可借鉴，但 draw-v2 是独立模块，本任务不重述其设计
- CI pipeline 集成：v1 标注"待 CI 上线后接入"，本任务保持现状
