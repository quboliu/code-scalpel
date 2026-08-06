# 0001 — Code Scalpel 性能压测与基准体系总览（v1.1 P0.4 设计稿）

> 状态：设计稿（Draft）
> 版本：v1.1-p0.4-design-r1
> 决策日期：2026-05-25
> 关联：`docs/research/v1.1-rd-guidance.md` §5（P0.4 minimal eval / benchmark harness）
> 落地路径：`docs/engineering/perf/0001` ~ `0005`（本目录共 5 份）

---

## 0. 一页摘要（TL;DR）

Code Scalpel 在 v1.1 之前的 benchmark 体系处于"基本缺失"状态：

- ✅ 已有 Prometheus + Grafana（21 service compose stack）
- ✅ 已有 30+ `codescalpel_*` Prometheus metric（`pkg/metrics/metrics.go`）
- ❌ 无 retrieval / agent 改进的 A/B harness
- ❌ 无 API 压测脚本（k6 / wrk / vegeta 任何一种都没接入）
- ❌ 无 Worker 吞吐量基准（每次 release 凭感觉）
- ❌ 无 Neo4j 查询性能基准（MCP 20+ tool 的 latency / QPS 都没体系化测过）
- ❌ 无指标命名规范文档（现有 30 个 metric 命名风格相对一致但无 ADR）
- ❌ 无 SLO 文档（哪个 endpoint 多快算"合格"无定义）

**v1.1 P0.4 范围 = 把"benchmark 仅 agent eval"扩展到"agent eval + 性能压测"完整体系**。本设计稿覆盖：

| # | 域 | 触发时机 | 关键工具 | 文档 |
|---|---|---|---|---|
| 1 | Agent eval（LLM-driven）| nightly + manual label | `scripts/agent-eval/` shell + python | 已并行由 X3 codex 设计 |
| 2 | API loadtest | PR（轻量）+ nightly（重型）| k6 | `0002-api-loadtest.md` |
| 3 | Worker throughput | PR（small fixture）+ release（large）| `scripts/perf/worker-bench.sh` + 标准 fixture | `0003-worker-throughput-benchmark.md` |
| 4 | Neo4j query | PR + release | `scripts/perf/neo4j-bench.sh`（cypher-shell + 时间打点）| `0004-neo4j-query-benchmark.md` |
| 5 | Storage bench | release | bombardier / pg_bench / redis-benchmark | `0005-metrics-catalog.md` §3 |
| 6 | E2E smoke perf | release | playwright + 时序埋点 | `0005-metrics-catalog.md` §3 |
| 7 | Metrics 规范化 | 常态 | Prometheus naming convention | `0005-metrics-catalog.md` |

**核心 ADR**：

- **k6** 而非 wrk / vegeta / hey（见 `0002 §2.1`）
- **k6 + JSON output → Postgres benchmark_runs 表 + Grafana 趋势板**（无第三方 SaaS）
- **PR gate** 仅卡 API loadtest（轻量）+ Worker small fixture，**不卡** LLM benchmark（成本高、provider 方差大）
- **指标命名 `codescalpel_<subsystem>_<metric>_<unit>` 强制**（与现有代码一致，写成 ADR 防漂移）

---

## 1. 体系范围与分类

CS 是一个 21-service 的多模块系统，性能维度天然多。本节把"性能压测"切成 6 大类，明确每一类的"测什么 / 怎么测 / 谁负责 / 何时跑"。

### 1.1 Agent eval（LLM-driven，retrieval/prompt/tool 改进验收）

- **测什么**：同一个问题在 `baseline` 与 `with-feature-X` 两个 arm 下，token / wall-clock / tool-call 数 / answer accuracy 的差异
- **怎么测**：3-5 fixture × 3 标准问题 × ≥2 runs，中位数对比
- **何时跑**：nightly（fixed set）+ PR `benchmark/llm` label 触发
- **不跑**：每个 PR 自动跑（cost-prohibitive）
- **owner**：Agent / Generation 模块改动者
- **设计稿**：本目录之外（X3 codex 平行任务），本文档仅在 `0005 §5.2 Agent metrics` 给出相应 metric 规范

### 1.2 API loadtest（HTTP endpoint 压测）

- **测什么**：每个核心 endpoint 在不同并发档（50 / 200 / 500 RPS）下的 p50/p95/p99 latency、error rate、API server CPU/MEM
- **怎么测**：k6 脚本 + `setup()` 预登录拿 JWT + 多场景 ramp-up
- **何时跑**：
  - PR：smoke 档（30 RPS × 60 秒）
  - nightly：标准档（200 RPS × 5 分钟）
  - release：长档（500 RPS × 30 分钟）
- **owner**：API 模块改动者
- **设计稿**：`0002-api-loadtest.md`

### 1.3 Worker throughput（分析吞吐量 + 增量收益）

- **测什么**：
  - 标准 fixture（small / medium / large）的端到端分析时长
  - 各阶段耗时分布（zip 解压 → 静态分析 → IR 序列化 → Neo4j 写入 → embedding）
  - Worker CPU / MEM 峰值、Neo4j 写入 QPS、Postgres 写入 QPS
  - **v1.1 P0.2 增量场景**：同 fixture 二次分析（零变化）→ UpdateSkip → 耗时应 < 5 s
- **怎么测**：脚本驱动 CLI `code-scalpel projects upload` + `projects analyze --wait`，前后 query Prometheus 拿 timeseries
- **何时跑**：
  - PR：仅 small fixture（gin demo）
  - nightly：small + medium
  - release：small + medium + large
- **owner**：Worker / Analyzer 改动者
- **设计稿**：`0003-worker-throughput-benchmark.md`

### 1.4 Neo4j query benchmark（图查询性能）

- **测什么**：对应 MCP 20+ tool（`search_entities` / `get_callers` / `get_call_path` / `analyze_impact` / `get_hotspots` / `detect_circular_deps` …）的查询 p50/p95/p99
- **怎么测**：fixed dataset（medium fixture 分析后的图谱）+ 直接打 cypher 通过 bolt driver，避开 API 层抖动
- **何时跑**：
  - PR：核心 7 个 tool（覆盖单跳 + 多跳 + 聚合三类）
  - release：全 20+ tool
- **owner**：`pkg/graph/` 或 cypher 改动者
- **设计稿**：`0004-neo4j-query-benchmark.md`

### 1.5 Storage benchmark（Postgres / Redis / MinIO）⛔ **v1.1 暂不落地，推迟至 v1.2**

> 推迟理由（agy r3 review C3 blocker 5）：本类只给最低验收门槛，没具体 harness 脚本，
> 在 v1.1 sprint W3 交付不出可跑的 CI 流程。避免画饼，正式标 v1.2 立项。
>
> 当前 v1.0 的 storage 层已有 docker-compose 起 Postgres + Redis + MinIO 的健康检查；
> 性能瓶颈靠现有 Prometheus 指标（如 `db_open_connections`）观察，不阻塞 v1.1。

- **v1.2 起立项**：见 `docs/engineering/perf/v1.2-roadmap.md`（v1.1 实施收尾时建立）
- **v1.1 范围**：**❌ 不落地**（既无 PR 也无 release 触发）

### 1.6 E2E smoke perf（用户从上传到出图全链路）⛔ **v1.1 暂不落地，推迟至 v1.2**

> 推迟理由（agy r3 review C3 blocker 5）：playwright 端到端脚本未写，"暂留空"使 v1.1 sprint
> W3 没法交付。v1.1 用现有 Agent eval (1.1) + Worker throughput (1.3) 覆盖端到端的代理路径，
> 真 E2E 推 v1.2。

- **v1.2 起立项**：见 `docs/engineering/perf/v1.2-roadmap.md`
- **v1.1 范围**：**❌ 不落地**（既无 PR 也无 release 触发）

---

## 2. 触发时机矩阵

下表是 v1.1 v1 落地的目标，**所有时长包括"测试 + 报告生成"**，不含 CI 排队。

| 域 | PR | nightly | release | 手动 label |
|---|---|---|---|---|
| Agent eval (1.1) | ❌ | ✅ 30 分钟内 | ✅ 1 小时 | `benchmark/llm` |
| API loadtest (1.2) smoke | ✅ < 2 分钟 | — | — | — |
| API loadtest 标准档 | — | ✅ 8 分钟 | — | `benchmark/api-full` |
| API loadtest 长档 | — | — | ✅ 30 分钟 | — |
| Worker throughput small (1.3) | ✅ < 2 分钟 | ✅ | ✅ | — |
| Worker throughput medium | — | ✅ 10 分钟 | ✅ | `benchmark/worker-medium` |
| Worker throughput large | — | — | ✅ 30 分钟 | `benchmark/worker-large` |
| Neo4j query benchmark (1.4) | ✅ < 2 分钟（核心 7）| ✅ 5 分钟 | ✅ 全量 15 分钟 | — |
| Storage benchmark (1.5) | ❌ | ❌ | ❌ | ❌ — v1.2 起立项 |
| E2E smoke perf (1.6) | ❌ | ❌ | ❌ | ❌ — v1.2 起立项 |

**总 PR 时长目标**：所有 PR-gated 加起来 ≤ 6 分钟（CI runner 友好）。

**实施约束**：

- PR-gated 必须 fail-on-regression（`p95 latency` 比 baseline + 30% 即 fail）
- nightly / release 失败不阻塞合入，但产出 issue（label `perf-regression`）
- 手动 label 触发的不进入 status check，仅生成报告 artifact

---

## 3. 数据流与存储

### 3.1 三层数据落点

```
┌────────────────────────────────────────────────────────────┐
│  benchmark runner (k6 / shell / playwright)                │
│  └→ stdout: 实时进度                                       │
│  └→ JSON / NDJSON 结果文件                                 │
└──────────────┬─────────────────────────────────────────────┘
               │
       ┌───────┴────────┬────────────────────┐
       ↓                ↓                    ↓
  CI artifact      Postgres                Prometheus
  （30 天保留）   benchmark_runs        （短期 timeseries，
                  （长期趋势查询）          15 天 retention）
                                            ↓
                                         Grafana
                                       (perf 趋势板)
```

### 3.2 Postgres benchmark_runs 表（新增）

落到 v1.1 实施时新增 migration，schema 草案：

```sql
CREATE TABLE benchmark_runs (
    id BIGSERIAL PRIMARY KEY,
    started_at TIMESTAMPTZ NOT NULL,
    finished_at TIMESTAMPTZ NOT NULL,
    domain TEXT NOT NULL,             -- 'api_loadtest' | 'worker_throughput' |
                                       -- 'neo4j_query' | 'storage' | 'agent_eval' | 'e2e'
    scenario TEXT NOT NULL,           -- 'api_login_p95' | 'worker_gin_small' | …
    fixture TEXT,                     -- 'gin-demo' | 'spring-boot-demo' | NULL
    arm TEXT,                         -- 'baseline' | 'feat-X'（agent eval 专用）
    git_sha TEXT NOT NULL,
    git_branch TEXT,
    ci_run_id TEXT,
    metrics JSONB NOT NULL,           -- {"p50_ms": 12, "p95_ms": 48, "p99_ms": 120, "rps": 198.3, ...}
    pass BOOLEAN NOT NULL,
    regression_pct NUMERIC(6,2),      -- 相对前 N 次中位数的偏离
    notes TEXT
);

CREATE INDEX idx_bench_domain_scenario_started ON benchmark_runs (domain, scenario, started_at DESC);
CREATE INDEX idx_bench_git_sha ON benchmark_runs (git_sha);
```

**何时不直接走 Prometheus**：
- Prometheus 留 15 天，benchmark 趋势要看半年；
- 一次 benchmark 通常 ≤ 100 个数据点，落 RDBMS 比 timeseries 合适；
- JSON / Markdown 报告便于 review，Prometheus 不擅长。

**何时走 Prometheus**：
- benchmark **过程中**的进程级指标（CPU/MEM/QPS）继续靠现有 `codescalpel_*` 上报；
- benchmark runner 只是从 Prometheus query 一次快照写到 benchmark_runs.metrics。

### 3.3 历史趋势：Grafana "Perf Trends" dashboard

新增 dashboard `deployments/grafana/dashboards/perf-trends.json`（实施时再做），数据源是 Postgres（Grafana 已支持 Postgres datasource）。包含 panel：

- API p95 latency 趋势（按 endpoint × git_sha）
- Worker analyze 总时长趋势（按 fixture）
- Neo4j 各 MCP tool p95 趋势
- Agent eval token 用量趋势（按 arm × fixture）

### 3.4 报警阈值（性能 regression）

| 规则 | 阈值 | 触发动作 |
|---|---|---|
| `api p95` 相对前 7 天中位数上涨 > 30% | nightly 起算 | 产 GH issue `perf-regression` label |
| `worker small fixture` 时长上涨 > 25% | nightly | issue + Slack 提醒 owner |
| `neo4j query p95` 上涨 > 50%（任一 MCP tool）| nightly | issue + Slack |
| `worker fingerprint skip ratio` 下降 > 30% | 24h 滑窗 | issue（**v1.1 P0.2 新增！增量退化指标**） |

报警规则文件 `deployments/prometheus/perf_alerts.yml`（实施时落地，类似已有的 `space_alerts.yml`）。

---

## 4. 与现有 CI / 监控体系整合

### 4.1 现状（v1.0 已有）

- `deployments/docker-compose.yml`：21 个 service，含 Prometheus + Grafana
- `pkg/metrics/metrics.go`：30+ metric 已暴露
- `deployments/prometheus/prometheus.yml`：scrape 5 个 job（api-server / worker-go / worker-java / worker-rust / worker-generation）
- `deployments/grafana/dashboards/`：已有 `code-scalpel.json` + `performance.json`
- `deployments/prometheus/space_alerts.yml`：space 模块报警示范（**新增 perf_alerts 复用此模式**）

### 4.2 v1.1 增量

| # | 增量项 | 落地路径 |
|---|---|---|
| 1 | `scripts/perf/`（k6 + shell harness）| 新建目录 |
| 2 | `scripts/agent-eval/`（X3 codex 任务）| 新建目录 |
| 3 | Postgres `benchmark_runs` 表 + migration | `internal/db/migrations/` |
| 4 | Grafana `perf-trends.json` dashboard | `deployments/grafana/dashboards/` |
| 5 | `deployments/prometheus/perf_alerts.yml` | 新增 |
| 6 | CI workflow `.github/workflows/perf-pr.yml` + `perf-nightly.yml` + `perf-release.yml` | 新增 |
| 7 | `pkg/metrics/` 新增 5 个 P0.2 / P0.1 增量指标 | 见 `0005 §5.2` |

### 4.3 复用而非重造

- **不**新增 timeseries DB（Postgres + Prometheus 足够）
- **不**接入 k6 Cloud 或 BlazeMeter（成本 + 数据外流）
- **不**写自研 loadgen（k6 已成熟）
- **不**改 Prometheus naming convention（沿用现有 `codescalpel_*`，仅查漏补缺）

---

## 5. v1.1 P0.4b 落地节奏（建议）

| 周 | 内容 | 输出 |
|---|---|---|
| W1 | 0002 / 0003 / 0004 / 0005 设计稿评审 + 修订 | 本 5 份文档 r2 |
| W2 | `scripts/perf/` 骨架 + k6 demo 跑通 1 个 endpoint | `scripts/perf/api/login.k6.js` |
| W2 | Worker bench 跑通 gin small fixture | `scripts/perf/worker/run-small.sh` |
| W3 | benchmark_runs migration + Grafana dashboard 草稿 | DB 表 + dashboard json |
| W3 | nightly workflow 跑起来 | `.github/workflows/perf-nightly.yml` |

**总工时**：与 RD-guidance §5.5 一致（2-3 周），P0.4a 由 X3 codex 做 agent-eval，本任务（P0.4b）做性能压测体系。两者并行无冲突。

---

## 6. 不在 v1.1 范围（明确推延）

| 项目 | 推延理由 |
|---|---|
| Chaos engineering（pumba / chaos-mesh）| 单机部署还没进 K8s，先把基础 perf gate 立起来 |
| 多区域延迟测试 | 单 region 部署，无意义 |
| Browser real-user-monitoring | 用户基数还没到 |
| 自动 profile（continuous profiling, pyroscope / parca）| 基础 perf 没立起来前不引第三方 |
| FrostDB / ClickHouse 长期存储 | benchmark_runs 表 < 1M 行 / 年，Postgres 足够 |

---

## 7. 风险与对策

| 风险 | 概率 | 对策 |
|---|---|---|
| k6 PR-gate 因 CI runner 资源抖动假阳性 | 中 | regression 阈值偏宽（+30%），3 次重试 |
| benchmark fixture 漂移导致历史对比无效 | 中 | fixture 全部 vendored 到 `tests/fixtures/perf/`，commit lock |
| Worker fingerprint skip 指标计算口径变化 | 中 | 指标在 `pkg/metrics/` 加 ADR 注释；改动走 PR review |
| Grafana dashboard JSON merge 冲突 | 低 | dashboard 按 panel 拆 module；review 时强制 grafana-validator |
| LLM provider 方差让 agent eval 噪声大于信号 | 高 | n ≥ 3 runs；不同 provider/model 分别报；中位数 + IQR 双展示 |

---

## 8. 参考

- 现有 metrics：`pkg/metrics/metrics.go`
- 现有 Prometheus 配置：`deployments/prometheus/prometheus.yml`
- 现有 Grafana：`deployments/grafana/dashboards/`
- v1.1 RD：`docs/research/v1.1-rd-guidance.md` §5
- k6 官方：https://k6.io/docs/
- Prometheus naming convention：https://prometheus.io/docs/practices/naming/
- Google SRE Workbook §4 (SLI/SLO)：https://sre.google/workbook/implementing-slos/
