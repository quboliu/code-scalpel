# 01-需求分析：W2 · P0.4 benchmark baseline 实施

> task-id：202605260815-v1.1-sprint-W2-P0.4-benchmark-baseline
> 上游：kickoff §2.2 W2 P0.4

---

## 1. 背景

W1 已完成 P0.4 设计文档（5 份 `docs/engineering/perf/0001-0005-*.md`）+ eval harness (`scripts/agent-eval/*`)。但**真实 baseline 还未采**：
- 18 项 v1.1 新增 metric 在 `pkg/metrics/` 未定义（仅 catalog 文档）
- k6 demo (`scripts/perf/api/project-crud.k6.js`) 未真跑过（payload fix 后只是 docs 改了）
- Worker bench binary 未实现
- Neo4j query benchmark binary 未实现

W2 P0.4 把这些"骨架"变成"跑得起来 + 真有 baseline 数据"。

## 2. 目标

- 落地 18 项 v1.1 新增 metric 到 `pkg/metrics/`（按 `docs/engineering/perf/0005-metrics-catalog.md` §4.0 任务归属表分组）
- 创建 `scripts/perf/api/project-crud.k6.js` k6 脚本（按 ADR-0002 §4 demo 落地版）
- 创建 Worker bench binary `cmd/bench-worker/main.go`（按 0003 设计）
- 创建 Neo4j read benchmark binary `cmd/bench-neo4j/main.go`（按 0004 设计）
- 跑 3 轮 baseline → 入 `benchmark_runs` 表（migration 已有）→ 反算 SLO 阈值入 `scripts/perf/api/slo.yaml`

## 3. 非目标

- 不动 0001-0005 设计文档（已稳）
- 不接 Grafana 仪表盘（W3 任务）
- 不开 CI fail-on-regression（W3 任务，待 baseline 入库后切）
- 不做 E2E / Storage benchmark（v1.2 范围）

## 4. 输入输出

| 输入 |
|---|
| `docs/engineering/perf/0001-0005-*.md` 设计 |
| `docs/engineering/perf/0005-metrics-catalog.md` §4.0 任务归属表 |
| `pkg/metrics/*.go` 现有 metric 注册（参考风格）|
| ADR-0005 §4.6.3 lock heartbeat 监控点 |
| `internal/database/migrations/` 看是否要加 `benchmark_runs` 表 schema |

| 输出 |
|---|
| `pkg/metrics/*.go` 增 18 项 metric（按归属分组：P0.1 / P0.2 / P0.3 / P1.1 / catalog meta）|
| `scripts/perf/api/project-crud.k6.js` 可跑 k6 脚本 |
| `cmd/bench-worker/main.go` (new) Worker bench binary |
| `cmd/bench-neo4j/main.go` (new) Neo4j read bench binary |
| `scripts/perf/api/slo.yaml` (new) PR-gate 阈值（baseline 跑完反算后填）|
| `internal/database/migrations/v1.1_benchmark_runs.sql` (new) benchmark_runs 表 schema |
| `_test.go` 覆盖 metric 注册 + 命名规范 |

## 5. 约束

- Metric 命名严格按 `0005-metrics-catalog.md` §3 命名规范（subsystem + name + suffix）
- 不开 PR-gate（仅 observability，按 W3 才切 fail-on-regression）
- baseline 数据存 Postgres `benchmark_runs` 表（不存 Prometheus 时序）
- k6 脚本要在 docker-compose stack 真能跑（不能 mock）

## 6. 风险

| 风险 | 缓解 |
|---|---|
| 18 项 metric 命名漂移 | 严格 catalog 对照；CI 加 metric naming lint（W3）|
| Worker bench binary 跑得不稳（依赖 testdata）| 用 gin demo + 一个稳定 input；多跑 3 轮取中位数 |
| Neo4j benchmark 数据依赖词表（v1.1 未清理脏数据）| 在 0004 §3 设计中已说明，跑前先 migrate 一遍 |
| baseline 数据偏差大 | 多跑 3 轮，按中位数 × 1.3 ~ 1.5 buffer 反算阈值 |
| 双模型实现差距大 | Claude 选优 |

## 7. 验收

- ✅ `go build ./...` + `go test ./pkg/metrics/...`
- ✅ 18 项 metric 通过 metrics 单测注册 + 命名规范校验
- ✅ k6 脚本能 `k6 run --no-thresholds` 跑通（至少 create 200/201）
- ✅ Worker bench 跑出基线（中位数 + p95 数据）
- ✅ Neo4j read bench 跑出基线
- ✅ `benchmark_runs` 表 schema 落地 + sample row 写入
- ✅ `slo.yaml` 含初始 SLO 数值（baseline 反算）
- ✅ 合 main 后全局 gate 通过
