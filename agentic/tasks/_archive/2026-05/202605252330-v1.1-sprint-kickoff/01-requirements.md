# 01-需求分析：v1.1 实施 sprint kickoff

> task-id：202605252330-v1.1-sprint-kickoff
> 上游 task：
> - [202605251153-v1.1-p0-foundation](../202605251153-v1.1-p0-foundation/)（v1.1 P0 设计阶段）
> - [202605252300-v1.1-p0-blocker-fix](../202605252300-v1.1-p0-blocker-fix/)（r3 14 项 blocker 修复 + r4 双家 PASS）

---

## 1. 背景

v1.1 P0 的设计阶段（task `202605251153-v1.1-p0-foundation`）已经完成完整 4 主线（词表 canonical / Worker 增量 / Agent graph-first / Benchmark 体系）的 ADR + 实施代码 + 调研，约 7800 行。

随后 r3 双家 review 暴露 14 项 blocker，已在 task `202605252300-v1.1-p0-blocker-fix` 中通过 5 个并行 worktree 修复完毕，r4 双家复审（codex r4 / agy r4）均 PASS。

main HEAD：`f3aa9fe`。所有 v1.1 设计层、实施层基础设施、ADR、k6 demo、metrics catalog 都达到"可启动实施"状态。

本任务是 **v1.1 实施 sprint 的 kickoff**：把"设计就绪"切换为"实施进行中"，对齐 W1 启动条件，落盘团队/角色分工、W1-W4 详细计划、W5-W16 路线概览，开启完整 12-16 周的 sprint。

---

## 2. 目标

### 目标

- 明确 v1.1 实施 sprint 的范围（MVP gate / P1 gate / Optional gate 三段式）
- 明确角色分工：Claude / Codex spark / Agy review / Human 各自负责什么类型的任务
- 落盘 W1-W4 详细 milestone：每个主线的 W1 第一波代码 PR、W2-W4 后续 PR
- 落盘 W5-W16 路线概览：MVP gate 之后到 P1 gate / Optional gate 的关键里程碑
- 明确 sprint 启动条件（kickoff gate），并验证全部 ✅
- 创建 4 条主线（P0.1-P0.4）的子任务文档（不在本 task 范围，但本 task 列出索引）

### 非目标

- 不立刻派 W1 第一波 worktree（用户确认完编排后再派；本任务专注对齐）
- 不重新审视 v1.1 设计方向（设计已在上游 task 闭环 + r4 PASS）
- 不引入 v1.2 范围内容（E2E + Storage benchmark / Worker PARTIAL_UPDATE / 新的 ADR 等）

---

## 3. Sprint 范围（三段式 gate，引用 v1.1 指导书 §13）

### MVP gate（W1-W4，约 1 个月）

最小可发布的 v1.1：

- P0.1 词表 canonical：vocab_constraint.go 跑通 + 全部 32 边 SHACL 校验生效 + migrate 实测 100k+ 边不 OOM
- P0.2 Worker 增量：fingerprint baseline + unchanged-skip + full fallback，与 v1.0 兼容（feature flag 灰度）
- P0.3 Agent graph-first：system_prompt 段位置生效 + agent 行为可量化（step / tool_calls / accuracy / token 全 4 维度）通过 eval harness 监测；**重新定标**（W7 commit `2613978` 实测发现）：原"token 下降 ≥ 20%" 改为"**accuracy 不退化 + step 数可控 + token 趋势监控**"
- P0.4 Benchmark 基础：API loadtest + Worker throughput + Neo4j query + metrics catalog 4 项 baseline 入库

### P1 gate（W5-W8，约 1 个月）

完整 v1.1：

- P1.1 MCP playbook：initialize response 加 tool selection by intent / common chains / anti-patterns
- P1.2 Synthesized edges：现有 implements 标 provenance；其它合成边的 v1.1 改造（不是新 synthesizer）
- P0.4 完整 fixture：3 fixture × 3 question 跑 nightly + 趋势仪表盘

### Optional gate（W9-W16，最多 4 个月）

视优先级延后：

- P2.1 Java/Rust analyzer 矩阵填实（ADR-0003 真正落到 analyzer 实现）
- P2.2 Worker PARTIAL_UPDATE 设计立项（v1.2 主线）
- P2.3 二级 ontology layer（如果 ontology 调研报告有进一步推进）

---

## 4. 输入

| 输入 | 位置 | 用途 |
|---|---|---|
| v1.1 指导书 | `docs/research/v1.1-rd-guidance.md` | sprint 总体方向 |
| ADR-0001 词表 canonical | `docs/adr/0001-vocabulary.md` | P0.1 实施依据 |
| ADR-0002 演进规范 | `docs/adr/0002-vocabulary-evolution.md` | 后续词表改动流程 |
| ADR-0003 能力矩阵 | `docs/adr/0003-vocabulary-coverage-matrix.md` | P2.1 输入 |
| ADR-0004 domain/range（v1.1.0 已修后）| `docs/adr/0004-vocabulary-domain-range.yaml` | P0.1 SHACL 实施依据 |
| ADR-0005 增量分析（含 §4.6 TCP keepalive）| `docs/adr/0005-incremental-analysis.md` | P0.2 实施依据 |
| Worker 接入路线书 | `pkg/worker/incremental_design.md` | P0.2 工程师入口 |
| Neo4j vocab impl 实施代码 | `pkg/graph/neo4j/vocab_constraint.go` + `writer.go` | P0.1 已部分落地 |
| Agent graph-first prompt | `pkg/agent/prompts/graph_first.md` + `system_prompt.go` | P0.3 已部分落地 |
| Eval harness | `scripts/agent-eval/*` | P0.4 已部分落地 |
| Perf 体系 5 份文档 | `docs/engineering/perf/0001-0005-*.md` | P0.4 benchmark 实施依据 |
| Metrics catalog | `docs/engineering/perf/0005-metrics-catalog.md` §4.0 任务归属表 | 各主线指标落地依据 |

---

## 5. 输出

| 文档 | 内容 |
|---|---|
| [02-current-state.md](./02-current-state.md) | v1.1 设计+blocker fix 全部到位的现状（引用上游）|
| [03-design.md](./03-design.md) | sprint 三段式 plan + W1-W4 详细 + W5-W16 概览 + 角色分工 |
| [04-verification.md](./04-verification.md) | kickoff gate 验收 + sprint 各 milestone 验证（stub）|
| [05-delivery.md](./05-delivery.md) | sprint 闭环结论（stub，sprint 结束才填）|
| [commands.md](./commands.md) | kickoff 阶段命令记录 |

---

## 6. 影响范围

- `pkg/graph/neo4j/*`：P0.1 vocab_validator 集成 + 词表治理工具
- `pkg/worker/*`：P0.2 fingerprint baseline + advisory lock + heartbeat
- `pkg/agent/*` + `pkg/mcp/*`：P0.3 graph-first 实施 + P1.1 MCP playbook
- `scripts/agent-eval/*` + `scripts/perf/*`：P0.4 benchmark 真实跑
- `pkg/metrics/*`：v1.1 新增 18 项 metric 落地
- `internal/database/migrations/*`：P0.2 fingerprint schema
- `deployments/grafana/dashboards/*`：Perf Trends + Agent A/B + SLO Compliance 仪表盘
- `proto/ir/v1/analysis.proto`：原则上不动（v1.1 P0 不引入新 NodeType / EdgeType）

---

## 7. 约束

- 严格按 v1.1 指导书 §0 一页摘要 + §13 三段式 gate 执行
- 三段式 gate 顺序硬约束：MVP 先过才能进 P1，P1 先过才能进 Optional
- 每条主线必须有 sub-task 文档（5 文档完整流程）
- 每 PR 走 `feat/v1.1-sprint.<scope>` worktree 命名空间（与 r3 fix 阶段 `feat/v1.1-fix.<scope>` 区分）
- 所有 ADR / 词表 / 接口改动走 ADR-0002 演进规范

---

## 8. 风险

| 风险 | 严重度 | 缓解 |
|---|---|---|
| sprint 范围漂移（v1.2 内容偷渡）| 高 | 03-design.md §sprint scope 写死；任何范围扩张走单独 ADR + task |
| W1 启动同时四条主线导致心智负担过重 | 中 | W1 仅 P0.1 + P0.2 先启动；P0.3 + P0.4 等 W2 |
| MVP gate 没真实测验收只跑测试通过 | 高 | 04-verification gate 必须含实测（实跑 fixture / 实测 token 用量下降比例 / migration dry-run 大图）|
| ADR-0004 embed YAML 副本与 SoT 漂移 | 中 | sprint W2 加 CI lint diff 检查（pre-commit hook 也可）|
| Codex sandbox commit 限制延续 | 低 | Claude 端补刀 commit 流程已熟悉，时间影响可忽略 |
| Agy OAuth token 过期 | 低 | 用户在需要复审时再登录即可 |
| 性能 baseline 收集卡住（依赖真实 demo 数据）| 中 | seed-gin 已自动化，可一键跑；预留 W2 半天专门跑 baseline |
| MCP playbook P1.1 范围与 v1.1 P0 冲突 | 低 | P1.1 是 prompt 文档改动，几乎零代码风险 |

---

## 9. 验收（kickoff gate）

| 项 | 验收 |
|---|---|
| 上游 P0 foundation task 闭环 | ✅ task `202605251153-v1.1-p0-foundation` 设计阶段闭环 |
| 上游 P0 blocker fix task 闭环 | ✅ task `202605252300-v1.1-p0-blocker-fix` 14 blocker 修复 + r4 双家 PASS |
| 全部 5 worktree 合 main | ✅ main HEAD `f3aa9fe`，0 冲突 |
| go build/test 全过 | ✅ pkg/graph/neo4j + pkg/agent + pytest + smoke 全绿 |
| ADR-0004 / ADR-0005 / 实施代码 双家 review PASS | ✅ codex r4 / agy r4 共识 |
| 本 task 01/02/03 文档完整 | ⏳ 本 commit 后达成 |
| W1 详细 milestone 定义 | ⏳ 在 [03-design.md](./03-design.md) §W1 落盘 |
| 用户对编排确认 | ⏳ 本 task 03 完后向用户报 W1 worktree 派单方案 |

全部 ✅ 后 → sprint W1 正式启动。

---

## 10. 时间预算

| 阶段 | 周数 | 重点 |
|---|---|---|
| **kickoff（本 task）** | 0 天（落盘对齐 + W1 派单方案）| 不实施代码 |
| **MVP gate** | 4 周（W1-W4）| 四主线 minimum viable |
| **P1 gate** | 4 周（W5-W8）| 完整 v1.1（MCP playbook、synthesized edges 等）|
| **Optional gate** | 4-8 周（W9-W16）| 视优先级延后 |
| **总计** | 12-16 周 | v1.1 ship |
