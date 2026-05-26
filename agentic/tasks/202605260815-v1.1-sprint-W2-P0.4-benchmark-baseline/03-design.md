# 03-方案设计：benchmark baseline 实施 + 双 codex 模型

> task-id：202605260815-v1.1-sprint-W2-P0.4-benchmark-baseline

---

## 1. 双 codex 策略

| Track | Worktree | 模型 |
|---|---|---|
| A | `feat/v1.1-sprint.W2.P0.4-benchmark.spark` | `gpt-5.3-codex-spark` |
| B | `feat/v1.1-sprint.W2.P0.4-benchmark.gpt55h` | 默认 |

跑同 prompt + 同文件清单。Claude 选优。

## 2. 18 项 metric 实施清单（按 catalog §4.0）

### T11-vocab (P0.1) — 3 项
- `codescalpel_graph_nodes_total` (Gauge, label `label`)
- `codescalpel_graph_edges_total` (Gauge, label `edge_kind`)
- `codescalpel_graph_query_errors_total` (Counter, label `operation, error_class`)

### T12-fingerprint (P0.2) — 5 项（含 ADR-0005 §4.6.3 新增 2 项）
- `codescalpel_worker_fingerprint_skip_total` (Counter, label `language`)
- `codescalpel_worker_fingerprint_skip_ratio` (Gauge, label `language`)
- `codescalpel_worker_fingerprint_compute_seconds` (Histogram, label `language`)
- `codescalpel_project_lock_heartbeat_failures_total` (Counter, label `language`)
- `codescalpel_project_lock_held_duration_seconds` (Histogram, label `language`)

### T13-agent (P0.3) — 2 项
- `codescalpel_agent_graph_first_ratio` (Gauge, label `task_type`)
- `codescalpel_agent_tool_calls_per_session` (Histogram, label `task_type`)

### T17-mcp (P1.1) — 3 项
- `codescalpel_mcp_tool_invocations_total` (Counter, label `tool_name, client_name, status`)
- `codescalpel_mcp_tool_invocation_duration_seconds` (Histogram, label `tool_name`)
- `codescalpel_mcp_initialize_total` (Counter, label `client_name, version`)

### T18-perf (P0.4) — 3 项
- `codescalpel_generation_tokens_consumed_total` (Counter, label `provider, model, token_type`)
- `codescalpel_http_response_size_bytes` (Histogram, label `method, path`)
- `codescalpel_http_request_size_bytes` (Histogram, label `method, path`)

### Catalog meta — 2 项
- `codescalpel_metrics_catalog_version` (Gauge=1, label `version`)
- `codescalpel_storage_db_open_connections` (Gauge, label `db`)

**总计：18 项**。

## 3. 文件落点

### 3.1 Metrics

按 subsystem 分文件：
- `pkg/metrics/graph.go` (new) — 3 项 graph
- `pkg/metrics/worker.go` 已存在 → 追加 fingerprint + lock 5 项
- `pkg/metrics/agent.go` 已存在 → 追加 2 项 agent
- `pkg/metrics/mcp.go` (new) — 3 项 mcp
- `pkg/metrics/http.go` 已存在 → 追加 2 项 http size
- `pkg/metrics/metrics.go` 主入口加 3 项 catalog meta + storage + generation

每个 subsystem `_test.go` 验注册成功 + label 命名。

### 3.2 k6 脚本

`scripts/perf/api/project-crud.k6.js` (new)：把 0002 §4 demo 内容落到独立文件，路径与 0002 §6 baseline 流程引用一致。包含：
- VU 主体（create/list/get）含 W1 P0.1 修后的 payload（visibility/source_type）
- thresholds 仅 observability（k6 启动用 `--no-fail-on-thresholds`，按 0002 §5.3 PR-gate 前置条件）

### 3.3 Worker bench binary

`cmd/bench-worker/main.go` (new)：跑 gin demo（或 spring-boot-demo）做 N 次 fingerprint compute + 单次完整 analyze。输出 JSON：
```json
{"tool":"bench-worker","scenario":"gin","fingerprint_median_ms":X,"analyze_median_seconds":Y,...}
```

### 3.4 Neo4j read bench binary

`cmd/bench-neo4j/main.go` (new)：跑 0004 §3 列的核心 7 个查询（list_packages / search_entities / get_callers / get_call_path / 等），N 次取中位数 + p95。输出同样 JSON 格式。

### 3.5 benchmark_runs 表

`internal/database/migrations/v1.1_benchmark_runs.sql` (new)：
```sql
CREATE TABLE IF NOT EXISTS benchmark_runs (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tool         VARCHAR(32) NOT NULL,      -- bench-worker / bench-neo4j / k6
    scenario     VARCHAR(64) NOT NULL,      -- gin / spring-boot / project-crud
    git_sha      VARCHAR(40) NOT NULL,
    tags         JSONB DEFAULT '{}'::jsonb, -- 如 {baseline:true}
    metrics      JSONB NOT NULL,            -- 主要数据 median/p95/etc
    started_at   TIMESTAMPTZ NOT NULL,
    ended_at     TIMESTAMPTZ NOT NULL,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_benchmark_runs_tool_scenario ON benchmark_runs(tool, scenario, started_at DESC);
CREATE INDEX idx_benchmark_runs_baseline ON benchmark_runs((tags->>'baseline')) WHERE tags->>'baseline' = 'true';
```

### 3.6 slo.yaml

`scripts/perf/api/slo.yaml` (new, stub)：
```yaml
# baseline 跑完反算后填实际数值；初版仅含 endpoint 名 + placeholder
endpoints:
  POST /auth/login:
    p95_ms: TBD  # baseline × 1.3
    p99_ms: TBD
```

## 4. Codex 双模型 prompt 共用

要点：
- 严格按 03 §2 18 项 metric 实施（不增不减）
- 按 0005 catalog 命名规范（subsystem + name + suffix）
- k6 脚本能 `k6 run --no-thresholds` 至少跑 create 200/201 通过
- 不跑真实 baseline（依赖部署，Claude 端跑），仅落地 binary + 单测
- 18 项 metric 必须有 `_test.go` 覆盖注册 + label

## 5. Claude 端任务（codex 跑时同步）

| 子项 | 内容 | 验收 |
|---|---|---|
| 跑 3 轮 baseline（依赖 docker-compose stack）| `scripts/perf/api/project-crud.k6.js` × 3 + bench-worker × 3 + bench-neo4j × 3 | runs/baseline-{1,2,3}.json |
| 入库 benchmark_runs | 写一个简易 ingest 脚本 | sample row 入库 |
| 反算阈值入 slo.yaml | 实测中位数 × 1.3 ~ 1.5 写入 | 文件填实数据 |

Claude 端这部分依赖部署可用；若 docker-compose Neo4j/PG 不能起，留 stub 文档"待用户协作跑"。

## 6. 选优合并标准

按 W1 同样标准。倾向更工整 + 测试更全 + 严格按 catalog 命名的版本。

## 7. 风险

| 风险 | 缓解 |
|---|---|
| 18 项 metric 命名漂移 | 严格 catalog 对照；codex prompt 强制传 catalog § 引用 |
| Worker bench 不稳 | 多跑取中位数 + 标准差报警 |
| 部署不通 baseline 跑不了 | Claude 端文档 stub，留 W3 做 |
| 双模型分歧大 | Claude 选优 |
