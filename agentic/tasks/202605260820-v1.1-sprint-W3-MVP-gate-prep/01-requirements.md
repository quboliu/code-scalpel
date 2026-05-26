# 01-需求分析：W3 · MVP gate 准备

> task-id：202605260820-v1.1-sprint-W3-MVP-gate-prep
> 上游：[kickoff §2.3](../202605252330-v1.1-sprint-kickoff/03-design.md#23-w3mvp-gate-准备)
>
> ⚠️ **本 task 是 W3 前置规划**，实际启动在 W2 4 主线全部闭环后。

---

## 1. 背景

W1 + W2 完成后 v1.1 4 主线 minimum viable 实施完毕：
- P0.1 词表全路径接入 + SHACL 校验
- P0.2 Worker incremental baseline + executeJob 接入
- P0.3 Agent graph-first + A/B 工具
- P0.4 18 metric + bench binary + k6 demo + benchmark_runs schema

W3 是 MVP gate 闭环周——**把已实施的零散组件接到一起 + 跑实测 + 准备 PR-gate**。

## 2. 目标

按 kickoff §2.3 分 4 子目标：

### G1: 4 主线 e2e 链路打通
- 跑 gin demo 完整链路：incremental → SHACL → MCP → eval（全部走 W1/W2 实施的代码）
- 证明各主线在真实数据上无 regression

### G2: v1.0 兼容性回归
- 关 feature flag `IncrementalEnabled=false` → executeJob 走旧路径
- 与 v1.0 main 在 gin demo 上数据等价
- 验证 SHACL 校验对旧数据流不破坏（W2 P0.1 已证 31 万存量边 0 非法）

### G3: Grafana 3 仪表盘
- **Perf Trends**（数据源 Postgres `benchmark_runs`，由 W2 P0.4 schema 落地）：API / Worker / Neo4j / Agent eval 各 2 panel = 8 panel
- **Agent A/B**（数据源 `benchmark_runs` 含 agent runs）：按 arm 对比 token / wall-clock / tool calls = 6 panel
- **SLO Compliance**（数据源 Prometheus 18 项 v1.1 新增 metric）：每个核心 endpoint / tool 一个 quantile + error rate = 12 panel

### G4: Baseline 入库 + PR-gate 切换
- 跑 3 轮 baseline (API + Worker + Neo4j) → 入 `benchmark_runs` 标 `tags.baseline=true`
- 跑一次 agent A/B 真跑（需用户协作 restart server）→ 验 token ≥ 20% 下降
- 反算阈值入 `scripts/perf/api/slo.yaml`
- 切 CI 工作流从 `--no-fail-on-thresholds` 到 fail-on-regression 模式

## 3. 非目标

- 不做 P1.1 MCP playbook（W5 任务）
- 不做 P1.2 synthesized edges 收口（W6 任务）
- 不做 P2.1 Java/Rust analyzer 矩阵（W9-W12 任务）
- 不接 nightly CI（W7 任务）

## 4. 启动前置条件（W2 全闭环 + ?）

| 项 | 状态 |
|---|---|
| W2 P0.1 historic migration | ✅ commit `ea1f2f2` |
| W2 P0.2 executor integration (codex 双跑选优 + 合 main) | ⏳ codex 跑中 |
| W2 P0.3 agent A/B 工具就位 | ✅ partial commit `1a23b71` |
| W2 P0.4 18 metric + bench binary + slo.yaml stub (codex 双跑选优 + 合 main) | ⏳ codex 跑中 |
| W2 P0.3 真 A/B 跑（≥ 20% token 下降量化） | ⏳ 待用户协作或 G4 合并跑 |

## 5. 输入输出

| 输入 |
|---|
| W2 各 sub-task 实施产物 |
| `docs/engineering/perf/0001-0005-*.md` 设计文档 |
| `docs/engineering/agent-ab-2026-05-26.md` 报告骨架 |
| `scripts/perf/api/{project-crud.k6.js,slo.yaml}`（W2 P0.4 落地）|
| `cmd/{bench-worker,bench-neo4j}/main.go`（W2 P0.4 落地）|
| `internal/database/migrations/v1.1_benchmark_runs.sql`（W2 P0.4 落地）|

| 输出 |
|---|
| `tests/e2e/v1.1_mvp_gate_test.go` (new) e2e gin 链路测试 |
| `deployments/grafana/dashboards/perf-trends.json` (new) |
| `deployments/grafana/dashboards/agent-ab.json` (new) |
| `deployments/grafana/dashboards/slo-compliance.json` (new) |
| `docs/engineering/perf/baseline-2026-05-26.md` (new) 实测基线归档 |
| `scripts/perf/api/slo.yaml` 反算阈值填实 |
| `.github/workflows/perf-api.yml` 切 fail-on-regression（如已有 workflow）|
| `docs/engineering/agent-ab-2026-05-26.md` §3 数据填实 |

## 6. 验收（MVP gate）

| 项 | 验收标准 |
|---|---|
| 4 主线 e2e 跑通 | gin demo 上 incremental + SHACL + MCP + eval 全过 + 全自动化 |
| v1.0 兼容性 | feature flag 关时与 v1.0 main 等价（diff = 0 SQL）|
| 性能下降 ≤ 5% | benchmark_runs 数据对比 |
| token 下降 ≥ 20% | A/B harness 数据 |
| 18 项 metric + 3 dashboard 上线 | grafana 截图 / dashboard URL 入文档 |
| MVP demo 5 分钟视频 | 录制 + 用户签字 |
| 发 v1.1.0-mvp tag | git tag |

## 7. 风险

| 风险 | 缓解 |
|---|---|
| W2 codex 实施有 bug 不能跑 | 双家 r5 review 前置（W3 启动前选优合并 + 复审）|
| 真 A/B 跑 token 下降不达 20% | 启动调 graph_first prompt 或重审计算（可能 W3 → W4 顺延）|
| Grafana 仪表盘 JSON 复杂 | 用 grafana provisioning + Claude 主写 |
| 部署/baseline 跑依赖 docker-compose 全启 | 用户协作 |
| 1.1.0-mvp tag 风险 | 仅 git tag 不发 release；real ship 等 P1 gate 闭环 |

## 8. 时间预算

W3 整体 5 工作日：
- D1: e2e + v1.0 regression test 写 + 跑（Codex 派单 + Claude verify）
- D2: Grafana 3 dashboard 写（Claude 主）
- D3: Baseline 跑 + 入库（Claude + 用户协作）
- D4: slo.yaml 反算 + CI 切 fail-on-regression
- D5: MVP demo 录 + tag + W3 闭环
