# 0005 — 指标规范化目录（Metrics Catalog）

> 状态：设计稿（Draft）
> 版本：v1.1-p0.4-design-r1
> 关联：`pkg/metrics/metrics.go`、`deployments/prometheus/`、`deployments/grafana/dashboards/`
> 任务来源：用户特别强调"benchmark 体系不仅是 agent 领域，性能压测指标和压测体系都要规范化"

---

## 1. 文档目的

本文档是 CS 性能指标的**单一事实来源**（Single Source of Truth）。所有新增 / 修改 / 废弃指标必须先更新本文档再改代码。

本文档解决三个问题：

1. **命名漂移**：现有 `pkg/metrics/metrics.go` 30+ metric 已经按 `codescalpel_<subsystem>_<metric>_<unit>` 风格写，但无规范文档；v1.1 加新指标若无规范容易乱
2. **覆盖缺口**：v1.1 P0.1（封闭词表）/ P0.2（fingerprint skip）/ P0.3（agent graph-first）需要的指标尚未存在
3. **运维不知何时报警**：现有 metric 没有对应 SLO 与 alert 规则文档

---

## 2. 总体范围

CS 当前已暴露的 metric 模块（按 `metrics.go` 子系统）：

| Subsystem | 当前数 | 状态 |
|---|---|---|
| `http` | 4 | ✅ 已有 |
| `worker` | 7 | ✅ 已有 |
| `generation` | 4 | ✅ 已有 |
| `graph` | 8 | ✅ 已有 |
| `storage` | 2 | ✅ 已有 |
| `agent` | 8 | ✅ 已有 |
| `files` | 1 | ✅ 已有 |
| `analysis` | 2 | ✅ 已有 |
| **`fingerprint`** | 0 | **❌ v1.1 P0.2 新增** |
| **`mcp`** | 0 | **❌ v1.1 P1.1 新增** |
| `info` | 1 | ✅ 已有 (build_info) |

本文档把上面所有现有指标重新校对一遍（命名 / label / unit / SLO），并把缺口指标补齐。最终目标：≥ 50 个标准化 metric。

---

## 3. 命名规范（强制）

### 3.1 namespace + subsystem + name

CS 强制使用 `client_golang` 的 `Namespace` / `Subsystem` / `Name` 三段式：

```go
prometheus.HistogramOpts{
    Namespace: "codescalpel",          // 全产品统一，禁改
    Subsystem: "<module>",             // http | worker | graph | agent | ...
    Name:      "<metric>_<unit>",      // request_duration_seconds
    Help:      "<必填，中英不限，说明含义和单位>",
    Buckets:   [...],                  // 见 §3.5
}
```

最终指标全名 `codescalpel_<subsystem>_<metric>_<unit>`，例：

- `codescalpel_http_request_duration_seconds`
- `codescalpel_worker_jobs_processed_total`
- `codescalpel_graph_query_duration_seconds`

### 3.2 单位后缀（必须 base unit）

Prometheus convention：值用 base unit，**指标名尾缀写明单位**。

| 维度 | base unit | 尾缀 | 反例 |
|---|---|---|---|
| 时间 | seconds | `_seconds` | ❌ `_ms` / `_milliseconds` |
| 字节 | bytes | `_bytes` | ❌ `_mb` |
| 计数 | 1（无量纲）| `_total`（counter）/ 无后缀（gauge）| — |
| 比率 | 0..1 ratio | `_ratio`（gauge）| ❌ `_percent` |
| info | 1 | `_info`（gauge=1）| — |

### 3.3 指标类型选择

| 类型 | 何时用 | 例 |
|---|---|---|
| **Counter** | 单调递增的事件计数 | `http_requests_total`, `jobs_processed_total` |
| **Gauge** | 可上可下的瞬时值 | `requests_in_flight`, `pool_size`, `cache_hit_ratio` |
| **Histogram** | 时延 / size 分布，要 quantile 必选 | `request_duration_seconds`, `result_size` |
| **Summary** | 客户端 quantile，仅在 server-side 算 quantile 代价过大时用 | 慎用，CS 默认走 Histogram |

**规则**：CS 一律选 Histogram 不用 Summary（client-side quantile 不可聚合）。

### 3.4 label 命名规则

| 规则 | 说明 |
|---|---|
| label 名 lowercase snake_case | `status_code`、`task_type` |
| label value 必须低 cardinality | `endpoint=/projects/:id` 而非 `/projects/abc-uuid-真值` |
| **禁用**作为 label：user_id / project_id / session_id / IP / 任何业务主键 | 高 cardinality 直接干爆 Prometheus TSDB（v1.1 决策：graph metrics 也不开 project_id 例外，见 §4.4） |
| label 名稳定，不轻易改 | 改 label 名 = 不兼容变更，需走 §6 演进流程 |

### 3.5 Histogram bucket 选择

按指标用途选 bucket，**不用** Prometheus 默认（0.005..10s）：

| 场景 | 推荐 bucket | 现有代码出处 |
|---|---|---|
| 快速 HTTP（< 1s 主）| `[0.001, 0.005, 0.01, 0.05, 0.1, 0.5, 1, 2, 5, 10]` | `metrics.go:33` |
| LLM 调用 | `[0.5, 1, 2, 5, 10, 20, 30, 60]` | `metrics.go:404` |
| 长 job（分钟级）| `[1, 5, 10, 30, 60, 120, 300, 600]` | `metrics.go:80` |
| Tool 调用 | `[0.05, 0.1, 0.5, 1, 2, 5, 10, 30]` | `metrics.go:370` |
| Neo4j query | `[0.01, 0.05, 0.1, 0.5, 1, 2, 5]` | `metrics.go:228` |
| Size（节点数 / 边数）| `[10, 50, 100, 500, 1000, 5000, 10000, 50000]` | `metrics.go:486` |

bucket 不能频繁改（改了历史数据不可比），改时写 ADR。

### 3.6 Help 文本

`Help` 字段必填，至少包含：
- 含义（"Total number of …"）
- 单位（如果非 base unit 或非 1）
- 关键 label 说明（如何切片）

例：

```go
Help: "HTTP request duration in seconds. Labels: method, path (templated, not raw URL)."
```

### 3.7 与现有代码的兼容性

`metrics.go` 内 namespace 用 `codescalpel`（不是 `code_scalpel`）。v1.1 沿用，**不**改名。

例外：本文档行文里写 `code_scalpel_*` 是 typo，最终代码 / Prometheus 一律是 `codescalpel_*`。

---

## 4. 标准指标清单（≥ 50 个）

> 已有 = `metrics.go` 已实现；
> 新增 = v1.1 必须落地；
> 提议 = v1.1 范围内但可视优先级延后。

### 4.0 "新增"指标的 v1.1 任务归属（kickoff 必读）

agy r3 review C3 blocker 3 指出：catalog 中标"新增"的项如果不绑定到具体 v1.1 sprint
子任务，PR reviewer 可能误以为"这些指标已经在哪里实现了"或"本 PR 应当一次性全落地"。
本节明确每条"新增"指标的归属子任务，作为 v1.1 sprint kickoff 的对齐表：

| 子任务 | 新增指标（属于该任务交付的一部分）| 个数 |
|---|---|---|
| `T11-P0.1-vocab` | #35 graph_nodes_total / #36 graph_edges_total / #37 graph_query_errors_total | 3 |
| `T12-P0.2-fingerprint` | #17 worker_fingerprint_skip_total / #18 worker_fingerprint_skip_ratio / #19 worker_fingerprint_compute_seconds | 3 |
| `T12-P0.2-fingerprint`（增量锁监控）| **新增** `codescalpel_project_lock_heartbeat_failures_total` (Counter, label `language`) + `codescalpel_project_lock_held_duration_seconds` (Histogram, label `language`) —— 来自 ADR-0005 §4.6 修订 | 2 |
| `T13-P0.3-agent` | #49 agent_graph_first_ratio / #50 agent_tool_calls_per_session | 2 |
| `T17-P1.1-mcp` | #51 mcp_tool_invocations_total / #52 mcp_tool_invocation_duration_seconds / #53 mcp_initialize_total | 3 |
| `T18-P0.4-perf` | #25 generation_tokens_consumed_total（agent eval 用）+ #5 http_response_size / #6 http_request_size（API loadtest 配套）| 3 |
| catalog meta | #60 metrics_catalog_version + #57 storage_db_open_connections（基建项 + observability）| 2 |

**v1.1 "新增"指标合计：18 项**（含 ADR-0005 §4.6 修订 2 项，原 catalog 16 项 + 增 2）。

**精核与 agy r3 数字差异**：agy r3 报 16 项、codex r2 报 13 项；实际逐项精核后 v1.1 P0+P1.1
sprint 范围内"新增"指标为 18 项（含 v1.1 r3 review 后新增的 lock heartbeat 双指标）。
所有"新增"项必须由对应子任务在 sprint 内一并落地到 `pkg/metrics/`，**不允许只更 catalog 不实施代码**。

### 4.1 API / HTTP（subsystem=http）

| # | 指标 | 类型 | label | 说明 | 状态 |
|---|---|---|---|---|---|
| 1 | `codescalpel_http_requests_total` | Counter | `method, path, status` | HTTP 请求总数；`path` 必须 templated（`/projects/:id`） | 已有 |
| 2 | `codescalpel_http_request_duration_seconds` | Histogram | `method, path` | HTTP 请求延迟 | 已有 |
| 3 | `codescalpel_http_requests_in_flight` | Gauge | — | 当前并发请求 | 已有 |
| 4 | `codescalpel_http_rate_limited_total` | Counter | `scope` | 被限流拒绝的请求 | 已有 |
| 5 | `codescalpel_http_response_size_bytes` | Histogram | `method, path` | 响应体大小 | 新增 |
| 6 | `codescalpel_http_request_size_bytes` | Histogram | `method, path` | 请求体大小（上传场景重要）| 新增 |

### 4.2 Worker / 分析（subsystem=worker、analysis）

| # | 指标 | 类型 | label | 说明 | 状态 |
|---|---|---|---|---|---|
| 7 | `codescalpel_worker_jobs_processed_total` | Counter | `status, language` | job 完成数 | 已有 |
| 8 | `codescalpel_worker_job_duration_seconds` | Histogram | `language` | job 总耗时 | 已有 |
| 9 | `codescalpel_worker_jobs_in_progress` | Gauge | — | 当前并发 job | 已有 |
| 10 | `codescalpel_worker_job_queue_depth` | Gauge | `language` | pending job 深度 | 已有 |
| 11 | `codescalpel_worker_job_retries_total` | Counter | `language` | 重试次数 | 已有 |
| 12 | `codescalpel_worker_pool_size` | Gauge | `language` | 当前 pool 大小 | 已有 |
| 13 | `codescalpel_worker_pool_busy` | Gauge | `language` | 忙碌 worker 数 | 已有 |
| 14 | `codescalpel_worker_pool_target` | Gauge | `language` | autoscaler 目标 | 已有 |
| 15 | `codescalpel_analysis_stage_duration_seconds` | Histogram | `stage` | 各阶段耗时（见 `0003 §4.2`）| 已有 |
| 16 | `codescalpel_analysis_result_size` | Histogram | `kind` | 结果大小（nodes / edges）| 已有 |
| 17 | **`codescalpel_worker_fingerprint_skip_total`** | Counter | `language` | **二次分析命中 skip 的次数（P0.2 新增）** | **新增** |
| 18 | **`codescalpel_worker_fingerprint_skip_ratio`** | Gauge | `language` | **24h 滚窗 skip / total 比例（P0.2 新增）** | **新增** |
| 19 | **`codescalpel_worker_fingerprint_compute_seconds`** | Histogram | `language` | **fingerprint 计算自身耗时（P0.2 新增）** | **新增** |
| 20 | `codescalpel_worker_sandbox_prepare_seconds` | Histogram | `language` | sandbox 启动时间 | 提议 |

### 4.3 Generation（subsystem=generation）

| # | 指标 | 类型 | label | 说明 | 状态 |
|---|---|---|---|---|---|
| 21 | `codescalpel_generation_runs_processed_total` | Counter | `status, provider` | generation run 完成数 | 已有 |
| 22 | `codescalpel_generation_run_duration_seconds` | Histogram | `provider` | run 总耗时 | 已有 |
| 23 | `codescalpel_generation_runs_in_progress` | Gauge | — | 并发 run | 已有 |
| 24 | `codescalpel_generation_run_queue_depth` | Gauge | — | 队列深度 | 已有 |
| 25 | `codescalpel_generation_tokens_consumed_total` | Counter | `provider, model, token_type` | token 用量（与 agent 同字段命名一致）| 新增 |

### 4.4 Graph / Neo4j（subsystem=graph）

| # | 指标 | 类型 | label | 说明 | 状态 |
|---|---|---|---|---|---|
| 26 | `codescalpel_graph_nodes_written_total` | Counter | `type` | 写入节点数 | 已有 |
| 27 | `codescalpel_graph_edges_written_total` | Counter | `type` | 写入边数 | 已有 |
| 28 | `codescalpel_graph_query_duration_seconds` | Histogram | `operation` | 查询延迟（按 MCP tool / op kind 切片）| 已有 |
| 29 | `codescalpel_graph_write_wait_duration_seconds` | Histogram | `language` | 等写槽 | 已有 |
| 30 | `codescalpel_graph_write_slots_held` | Gauge | `language` | 已持有写槽 | 已有 |
| 31 | `codescalpel_graph_insights_build_duration_seconds` | Histogram | `result` | insights 构建耗时 | 已有 |
| 32 | `codescalpel_graph_insights_snapshot_requests_total` | Counter | `source` | insights 命中 cache / 现算 | 已有 |
| 33 | `codescalpel_graph_insights_prebuild_total` | Counter | `language, result` | 后台预构建 | 已有 |
| 34 | `codescalpel_graph_cache_requests_total` | Counter | `result` | graph cache hit/miss | 已有 |
| 35 | **`codescalpel_graph_nodes_total`** | Gauge | `label` | **当前活跃节点数（按 NodeType 切片，跨项目聚合）** | **新增（v1.1 P0.1 收益体现，task: T11-vocab）** |
| 36 | **`codescalpel_graph_edges_total`** | Gauge | `edge_kind` | **当前活跃边数（按封闭词表 edge_kind 切片，跨项目聚合）** | **新增（v1.1 P0.1 收益体现，task: T11-vocab）** |
| 37 | **`codescalpel_graph_query_errors_total`** | Counter | `operation, error_class` | **查询失败计数（neo4j timeout / syntax / 其它）** | **新增（task: T11-vocab）** |
| 38 | `codescalpel_graph_indexes_online_count` | Gauge | — | 在线索引数（健康检查用）| 提议 |

**关于 graph metrics 不带 project_id label 的决策（v1.1 r3 修订）**：

原设计开了 `project_id` label 例外（"v1.1 < 1000 项目，可控"），但 agy r3 review C3 blocker 4 指出：
1000 项目 × ~20 NodeType + ~32 EdgeType = 数万 active series，会显著放大 Prometheus 内存压力 +
违反 Prometheus 高 cardinality 最佳实践。

修订：
- Prometheus 系列**禁止**携带 `project_id` label，graph metrics 仅按 NodeType / EdgeType 聚合
- 项目级细粒度数据走 **Postgres `benchmark_runs` 表 + 应用日志/trace**（已有渠道）
- 如需"某 project 的 NodeType 分布"等细粒度查询：走 `MATCH ... WHERE project_id` Cypher 实时算（已有路径），
  不在时序库里固化

### 4.5 Agent（subsystem=agent）

| # | 指标 | 类型 | label | 说明 | 状态 |
|---|---|---|---|---|---|
| 39 | `codescalpel_agent_sessions_total` | Counter | `status, strategy, task_type` | session 完成数 | 已有 |
| 40 | `codescalpel_agent_session_duration_seconds` | Histogram | `strategy, task_type` | session 总耗时 | 已有 |
| 41 | `codescalpel_agent_sessions_in_progress` | Gauge | — | 并发 session | 已有 |
| 42 | `codescalpel_agent_tool_calls_total` | Counter | `tool_name, status` | tool 调用计数 | 已有 |
| 43 | `codescalpel_agent_tool_call_duration_seconds` | Histogram | `tool_name` | tool 延迟 | 已有 |
| 44 | `codescalpel_agent_tool_errors_total` | Counter | `tool_name` | tool 错误 | 已有 |
| 45 | `codescalpel_agent_llm_calls_total` | Counter | `phase, status` | LLM 调用计数 | 已有 |
| 46 | `codescalpel_agent_llm_call_duration_seconds` | Histogram | `phase` | LLM 延迟 | 已有 |
| 47 | `codescalpel_agent_tokens_consumed_total` | Counter | `phase, token_type` | token 用量；建议补 `provider, model` label | 已有（增强提议）|
| 48 | `codescalpel_agent_event_drops_total` | Counter | — | SSE 事件丢弃 | 已有 |
| 49 | **`codescalpel_agent_graph_first_ratio`** | Gauge | `task_type` | **Agent 首选 graph tool 而非 file tool 的比例（P0.3 验收用）** | **新增** |
| 50 | **`codescalpel_agent_tool_calls_per_session`** | Histogram | `task_type` | **每 session 的 tool 调用次数分布（A/B 验收 + 异常长 session 早发现）** | **新增** |

### 4.6 MCP（subsystem=mcp，v1.1 P1.1 新增子系统）

| # | 指标 | 类型 | label | 说明 | 状态 |
|---|---|---|---|---|---|
| 51 | **`codescalpel_mcp_tool_invocations_total`** | Counter | `tool_name, client_name, status` | **MCP tool 调用计数（不同 client 切片：Claude / Codex / Cursor）** | **新增** |
| 52 | **`codescalpel_mcp_tool_invocation_duration_seconds`** | Histogram | `tool_name` | **MCP 端到端时延（含 server-instructions playbook 解析）** | **新增** |
| 53 | **`codescalpel_mcp_initialize_total`** | Counter | `client_name, version` | **MCP initialize 次数（看 client 流量分布）** | **新增** |

### 4.7 Storage（subsystem=storage、cache）

| # | 指标 | 类型 | label | 说明 | 状态 |
|---|---|---|---|---|---|
| 54 | `codescalpel_storage_s3_operation_duration_seconds` | Histogram | `operation` | S3 / MinIO 操作时延 | 已有 |
| 55 | `codescalpel_storage_s3_bytes_transferred_total` | Counter | `direction` | 字节传输 | 已有 |
| 56 | `codescalpel_files_cache_requests_total` | Counter | `kind, result` | files cache hit/miss | 已有 |
| 57 | `codescalpel_storage_db_open_connections` | Gauge | `db` | DB 连接池占用（postgres / redis）| 新增 |
| 58 | `codescalpel_storage_db_query_duration_seconds` | Histogram | `query_class` | DB 慢查询追踪 | 提议 |

### 4.8 Info / Meta

| # | 指标 | 类型 | label | 说明 | 状态 |
|---|---|---|---|---|---|
| 59 | `codescalpel_build_info` | Gauge=1 | `version, component, git_sha` | 构建信息；建议补 `git_sha` label | 已有（增强提议）|
| 60 | `codescalpel_metrics_catalog_version` | Gauge=1 | `version` | 本文档版本号（变更可追溯）| 新增 |

---

**合计：60 个 metric（已有 38 + v1.1 新增 13 + 提议 9）**。超过任务要求的 30。

---

## 5. Grafana 仪表盘建议

### 5.1 现有

- `deployments/grafana/dashboards/code-scalpel.json`：模块综览
- `deployments/grafana/dashboards/performance.json`：性能视图（v1.0 已有但 panel 不全）

### 5.2 v1.1 新增 / 修订

| Dashboard | 路径 | Panel 数（估）|
|---|---|---|
| **Module Overview**（修订 code-scalpel.json）| `deployments/grafana/dashboards/code-scalpel.json` | ≥ 20，按 §4 子系统各 1 块 |
| **SLO Compliance**（新增）| `deployments/grafana/dashboards/slo.json` | 12（每个核心 endpoint / tool 一块 quantile + error rate）|
| **Perf Trends**（新增，数据源 Postgres `benchmark_runs`）| `deployments/grafana/dashboards/perf-trends.json` | 8（API / Worker / Neo4j / Agent eval 各 2）|
| **Agent A/B**（新增）| `deployments/grafana/dashboards/agent-ab.json` | 6（按 arm 对比 token / wall-clock / tool calls）|

### 5.3 dashboard 设计原则

- 每个 panel 标题包含 metric 全名（方便复制）
- 时间窗默认 1h / 24h / 7d 三档
- 告警面板 / SLO 面板用 stat panel 给"健康度"红绿灯
- 不堆 80 个 panel 到一个 dashboard（认知超载），按模块拆

---

## 6. 报警规则

落地路径：`deployments/prometheus/perf_alerts.yml`（实施时新增，类比 `space_alerts.yml`）。

### 6.1 SLO 类（P1 / P2）

```yaml
groups:
  - name: cs_slo
    rules:
      # P1: 用户面 5xx burst
      - alert: APIErrorRateHigh
        expr: |
          sum(rate(codescalpel_http_requests_total{status=~"5.."}[5m]))
          /
          sum(rate(codescalpel_http_requests_total[5m]))
          > 0.01
        for: 5m
        labels:
          severity: P1
        annotations:
          summary: "API 5xx rate > 1% for 5m"

      # P2: latency SLO 违规
      - alert: APIP99LatencyHigh
        expr: |
          histogram_quantile(0.99,
            sum by (le, path) (rate(codescalpel_http_request_duration_seconds_bucket[5m]))
          ) > 2
        for: 10m
        labels:
          severity: P2
        annotations:
          summary: "API p99 > 2s for path={{ $labels.path }}"

      # P2: Worker fingerprint skip ratio 突降（增量退化检测）
      - alert: WorkerFingerprintSkipRatioRegression
        expr: |
          avg_over_time(codescalpel_worker_fingerprint_skip_ratio[1h])
          <
          0.7 * avg_over_time(codescalpel_worker_fingerprint_skip_ratio[7d] offset 1d)
        for: 30m
        labels:
          severity: P2
        annotations:
          summary: "fingerprint skip ratio dropped > 30% vs 7d baseline"

      # P2: Neo4j query p95（见 0004 §8）
      - alert: Neo4jQueryP95Regression
        expr: |
          histogram_quantile(0.95,
            sum by (le, operation) (rate(codescalpel_graph_query_duration_seconds_bucket[5m]))
          ) > 1.0
        for: 10m
        labels:
          severity: P2

      # P2: Agent SSE drop spike
      - alert: AgentEventDropsSpike
        expr: rate(codescalpel_agent_event_drops_total[5m]) > 1
        for: 5m
        labels:
          severity: P2
```

### 6.2 资源饱和类

```yaml
  - name: cs_saturation
    rules:
      - alert: WorkerQueueBacklog
        expr: sum(codescalpel_worker_job_queue_depth) > 100
        for: 15m
        labels: { severity: P2 }
        annotations: { summary: "worker queue > 100 for 15m" }

      - alert: AgentSessionStuck
        expr: codescalpel_agent_sessions_in_progress > 50
        for: 30m
        labels: { severity: P2 }
```

### 6.3 配置流程

新增 alert：
1. 改 `perf_alerts.yml`
2. `promtool check rules deployments/prometheus/perf_alerts.yml` 本地校验
3. 走 PR review（severity P1 必须二人 review）
4. dashboard 同步加 alert 状态 panel

---

## 7. 指标版本化与生命周期

### 7.1 加新指标流程

| 步 | 内容 |
|---|---|
| 1 | 在本文档 §4 对应子系统加一行 |
| 2 | 在 `pkg/metrics/metrics.go` 加 `promauto.New*` 声明 |
| 3 | 调用方加埋点；写单测验证 metric 被触发 |
| 4 | 若需要 dashboard / alert，同步更新 §5 / §6 |
| 5 | PR review 必看：命名是否符合 §3、是否高 cardinality、Help 是否清楚 |

### 7.2 废弃流程

| 步 | 内容 |
|---|---|
| 1 | 本文档对应行加 `Deprecated since v1.X, removed in v1.Y` |
| 2 | `metrics.go` 在声明上加 `// Deprecated: see 0005-metrics-catalog.md §X` |
| 3 | 在 metric Help 文本里也加 `[DEPRECATED]` |
| 4 | 等待至少 1 个 minor version；其间 dashboard 标黄；alert 改 P3 |
| 5 | 下一个 minor version 才删除 |

**禁止**：直接删除一个被 dashboard / alert / 外部 collector 引用的 metric。

### 7.3 改名 / 改 label 流程

视为"先废弃旧 → 引入新"两步走，**不**直接改。原因：Prometheus rate() 之类聚合函数对改名零容忍，dashboard 也会失效。

### 7.4 catalog 版本号

`codescalpel_metrics_catalog_version` gauge = 本文档版本（如 `1.1.0`），变更时同步改本文档头部 + bumpversion。Grafana annotation 自动标注版本号变更点。

---

## 8. SLO 表（汇总，单独维护页）

跨子系统的 SLO 一张表呈现，便于 oncall 一眼看完。

| Subsystem | metric | SLO | 报警 severity |
|---|---|---|---|
| http | p95 request_duration_seconds（用户面）| < 0.5 s | P2 |
| http | error rate（5xx）| < 1% | P1 |
| worker | job_duration_seconds p95（small fixture）| < 60 s | P2 |
| worker | fingerprint_skip_ratio | > 0.3（7d 均）| P2 退化报警 |
| graph | query_duration_seconds p95（single-hop）| < 0.1 s | P2 |
| graph | query_duration_seconds p95（multi-hop）| < 0.5 s | P2 |
| graph | query_errors_total rate | < 0.005 | P1 |
| agent | session_duration_seconds p95 | < 120 s | P2 |
| agent | tool_errors_total rate | < 0.02 | P2 |
| agent | event_drops_total rate | < 0.1/s | P2 |
| mcp | tool_invocation_duration_seconds p95 | < 1 s | P2 |
| storage | s3_operation_duration_seconds p95 | < 1 s | P2 |
| storage | db_open_connections | < 80% pool | P2 |

---

## 9. 与现有 dashboard / alert 的一致性核对清单

实施 v1.1 P0.4 时必须逐项核对：

- [ ] `metrics.go` 现有 30+ metric 全部命中本文档 §4
- [ ] `metrics.go` 没有未登记在本文档的 metric（如有，要么补登要么删除）
- [ ] `space_alerts.yml` 已有规则全部在本文档 §6 留位置（即使未列出也兼容）
- [ ] Grafana 现有 dashboard 引用的 metric 名与本文档一致（无漂移）
- [ ] PR template 加一行 "若新增 metric，是否更新 0005-metrics-catalog.md"

---

## 10. 风险与对策

| 风险 | 概率 | 对策 |
|---|---|---|
| 文档与代码漂移（改了 metric 没改本文档）| 高 | PR template checklist + CI lint：扫 `promauto.New*` vs §4 列表是否一致（脚本：`scripts/perf/validate-catalog.py`）|
| 高 cardinality label 误用让 Prometheus 撑爆 | 中 | code review 强卡；TSDB head series 监控（外加自监控 alert）|
| 报警风暴（多个 alert 串联触发）| 中 | alert 加 `for:` 时长 + alertmanager inhibit_rules（P1 抑制 P2） |
| dashboard 改坏让线上失盲 | 中 | dashboard JSON 走 PR review；prod 用 grafana-validator pre-commit hook |
| 新增 metric 性能负担（细粒度 histogram）| 低 | bucket 数 ≤ 10；高频路径用 `WithLabelValues` 时 cache labels（已是 prom client 默认）|

---

## 11. 不在 v1.1 范围

- OpenTelemetry tracing（distributed trace）→ v1.2 评估
- Continuous profiling（pyroscope / parca）→ v1.2 评估
- 用户级使用统计（DAU / WAU）→ 走业务事件而非 Prometheus
- Cost metrics（LLM 实际 $）→ 走 billing 模块，不混入 perf metrics

---

## 12. 参考

- 代码：`pkg/metrics/metrics.go`
- Prometheus naming：https://prometheus.io/docs/practices/naming/
- Prometheus client_golang：https://pkg.go.dev/github.com/prometheus/client_golang/prometheus
- Google SRE Workbook §5（SLI）/ §4（SLO）
- 现有 alert 模板：`deployments/prometheus/space_alerts.yml`
- v1.1 RD：`docs/research/v1.1-rd-guidance.md` §2 / §3 / §4 / §5
