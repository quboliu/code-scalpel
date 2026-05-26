# 03-方案设计：v1.1 实施 sprint 12-16 周路线 + W1 派单方案

> task-id：202605252330-v1.1-sprint-kickoff

---

## 1. Sprint 整体路线（12-16 周）

```text
W1 ─ W4 :  MVP gate (4 主线 minimum viable)
            │
            ├─ P0.1 词表 canonical ───┐
            ├─ P0.2 Worker 增量 ──────┼─> MVP demo
            ├─ P0.3 Agent graph-first ┤
            └─ P0.4 Benchmark 基础 ───┘
            │
            ▼
W5 ─ W8 :  P1 gate (完整 v1.1)
            ├─ P1.1 MCP playbook
            ├─ P1.2 Synthesized edges 收口
            └─ P0.4 完整 fixture + nightly CI
            │
            ▼
W9 ─ W16:  Optional gate (视优先级延后)
            ├─ P2.1 Java/Rust analyzer 矩阵填实
            ├─ P2.2 Worker PARTIAL_UPDATE 设计立项
            └─ P2.3 二级 ontology layer
            │
            ▼
        v1.1 ship
```

每个 gate 的硬约束：

| Gate | 必须满足 | 验证方式 |
|---|---|---|
| **MVP** | 4 主线 minimum viable + 全编译通过 + 与 v1.0 兼容 | 真实 fixture 跑通 + 单测 + 现有用户流程不退化 |
| **P1** | MCP playbook 接入 + synthesized edges provenance 全标 + agent 行为可量化（W7 修订：token 不强 -20%，改"accuracy 不退化 + step 可控"）| A/B eval harness + grafana 仪表盘 |
| **Optional** | 选项视情况 ship | 主线已稳定 + 用户场景明确 |

---

## 2. MVP gate（W1-W4）详细 milestone

### 2.1 W1：基建优先（P0.1 + P0.2）

**避坑：W1 不同时启 4 主线**（01-requirements §8 风险表）。先把 vocab 校验 + Worker 增量这两条底层基建打通，让 P0.3 / P0.4 在干净的基础上启动。

#### W1 任务 1：P0.1 词表 canonical 完整接入

**Worktree**：`feat/v1.1-sprint.P0.1-vocab-integration`

| 子项 | 内容 | 派单 |
|---|---|---|
| vocab_validator 完整覆盖 writer 路径 | 现 `pkg/graph/neo4j/writer.go` 仅在 batch 写入前调 ValidateBatchOutDegree；要补 single-edge 路径 + recreateEdges 路径 | Codex spark |
| 历史数据扫描报告 | 跑 `scripts/migrate_v1.1_vocab.go --dry-run` 对现有所有项目数据，输出报告到 `docs/engineering/vocab-migration-report-2026-05-26.md` | Claude（依赖真实部署）|
| 32 条 SHACL 约束实战覆盖 | 写 e2e 测试：用真 gin 项目跑 analyzer → 检查每条 edge 都合法；写 1 个反例 inject 测试 | Codex spark |
| ADR-0003 矩阵 Go 列填充 | 把当前 Go analyzer 真实能力填到 `docs/adr/0003-vocabulary-coverage-matrix.md` 的 Go 列（Java/Rust 列推 P2.1）| Claude |

**W1 P0.1 验收**：vocab_constraint 单测全过 + e2e 跑 gin 项目无 reject + 历史扫描报告落盘。

#### W1 任务 2：P0.2 Worker 增量 baseline

**Worktree**：`feat/v1.1-sprint.P0.2-worker-fingerprint`

| 子项 | 内容 | 派单 |
|---|---|---|
| GORM model 落地 | 按 `internal/database/migrations/v1.1_fingerprints.sql` 创建 `internal/models/analysis_run.go` + `project_file_fingerprint.go` | Codex spark |
| acquireProjectLock + heartbeat 实施 | 按 ADR-0005 §4.2 + §4.6 写 Worker `pkg/worker/lock.go`（含 startLockHeartbeat goroutine）| Codex spark |
| saveFingerprintsLoadPatch 实施 | 按 ADR-0005 §5.2 修复后版本（用 last_seen_at < started_at）| Codex spark |
| feature flag `IncrementalEnabled` 灰度 | `internal/config/*` 加 flag；默认 false（W1 不开 prod）；W2 灰度 |  Claude |

**W1 P0.2 验收**：单元测试 + 一个 mock job 路径走通 + lock acquire/release + heartbeat 60s 心跳指标出现在 Prometheus。

#### W1 派单总结

| Day | Claude 主任务 | Codex spark 主任务 |
|---|---|---|
| D1 | ADR-0003 矩阵 Go 列填充 + 派 codex W1.P0.1 / W1.P0.2 | W1.P0.1 vocab_validator 接入 |
| D2 | 历史数据扫描报告（依赖真实 Neo4j）+ verify codex 进度 | W1.P0.1 e2e gin 测试 |
| D3 | feature flag `IncrementalEnabled` + verify W1.P0.1 完成 | W1.P0.2 GORM model + acquireProjectLock |
| D4 | merge W1.P0.1 + 派 codex W1.P0.2 余下 + verify | W1.P0.2 heartbeat + saveFingerprintsLoadPatch |
| D5 | merge W1.P0.2 + W1 收尾报告 | — |

**W1 deliverable**：2 个 worktree 合 main + 历史扫描报告 + W1 收尾报告（agentic/tasks/<sub-task-id>/05-delivery.md）。

### 2.2 W2：四主线全速并行

W2 启 P0.3 + P0.4，同时 P0.1 + P0.2 进入"深化"阶段。

#### W2 任务表

| Worktree | 主线 | W2 重点 | 派单 |
|---|---|---|---|
| `feat/v1.1-sprint.P0.1-vocab-historic-migration` | P0.1 | 实际跑 `migrate_v1.1_vocab.go` 把存量 Neo4j 数据迁移到 canonical 关系名 | Claude（需部署互动） |
| `feat/v1.1-sprint.P0.2-worker-incremental-integration` | P0.2 | feature flag 灰度开 → 跑 unchanged-skip 路径与 full fallback；E2E 测试 | Codex spark |
| `feat/v1.1-sprint.P0.3-agent-graph-first-ab` | P0.3 | 跑 fixture A/B：baseline vs with-graph-first；量化 token 用量下降 | Claude + Codex（脚本配合）|
| `feat/v1.1-sprint.P0.4-benchmark-baseline` | P0.4 | k6 真跑 + Worker bench + Neo4j read bench → 入 baseline → 反算 PR-gate 阈值；18 个 metric 接入 pkg/metrics | Codex spark + Claude |

W2 末 milestone：4 主线全部产生第一波 PR，main 上线 v1.1.0-rc.1 tag（不发布，仅 baseline 标记）。

### 2.3 W3：MVP gate 准备

W3 主要做"完整跑通 + 兼容性验证 + 准备 MVP demo"。

| 子项 | 内容 |
|---|---|
| 4 主线 e2e 跑通 | 用 gin demo 跑完整 incremental → SHACL → MCP → eval 链路 |
| v1.0 兼容性回归 | 关 feature flag IncrementalEnabled → 走旧路径 → 与 v1.0 main 等价 |
| Grafana 仪表盘 | 部署 Perf Trends + Agent A/B + SLO Compliance 3 个仪表盘 |
| Baseline 入库 | 跑 3 轮 baseline 数据采集（API + Worker + Neo4j）→ 写入 benchmark_runs |
| PR-gate 阈值反算 | 按 baseline 中位数 × 1.3 ~ 1.5 buffer 算阈值入 `scripts/perf/api/slo.yaml` |

W3 收尾：把 PR-gate 从 `--no-fail-on-thresholds` 切到 fail-on-regression 模式（CI workflow 更新）。

### 2.4 W4：MVP gate 验收

| 子项 | 内容 | 验收 |
|---|---|---|
| MVP demo | 录 5 分钟视频展示 v1.1 4 主线场景（vocab 校验、incremental skip、graph-first 节省 token、benchmark 仪表盘）| 1 个 mp4 + 用户签字 |
| 性能下降 ≤ 5% | 关 IncrementalEnabled 与 v1.0 对比 | benchmark_runs 数据 |
| 性能下降目标（修订）| W7 commit `2613978` 实测 +7%（反向）→ 重定标："accuracy 不退化 + step ≤ baseline × 1.5 + token 趋势监控"（不强 -20%）| A/B harness 数据 |
| 全部 18 项 v1.1 新增 metric 接入 + grafana 可视 | 看 dashboard | dashboard 截图 |

W4 末：发 v1.1.0-mvp tag → MVP gate 闭环。

---

## 3. P1 gate（W5-W8）路线概览

W5-W8 进入 P1 阶段，完整 v1.1。

| 周 | 主线 | 内容 |
|---|---|---|
| W5 | P1.1 MCP playbook | 在 `pkg/mcp/server.go` initialize response 加 server-instructions（tool selection by intent + common chains + anti-patterns） |
| W6 | P1.2 Synthesized edges | 给现有 `pkg/analyzer/golang/implements.go extractImplements` 输出加 `provenance=heuristic_implements`；扫描其它 synthesized 来源 |
| W7 | P0.4 完整 fixture + nightly CI | 3 fixture × 3 question 跑 nightly；趋势仪表盘上线；告警规则配 |
| W8 | P1 gate 验收 | 端到端 demo + agent 4 维度量化（accuracy / step / tool_calls / token 趋势）+ MCP 客户端（Claude / Codex / Cursor）真实采访 |

W8 末：发 v1.1.0-p1 tag → P1 gate 闭环。

---

## 4. Optional gate（W9-W16）路线概览

视优先级决定是否做。

| 周 | 主线 | 内容 |
|---|---|---|
| W9-W10 | P2.1 Java analyzer 真实矩阵 | 跑 Java analyzer，把 ADR-0003 Java 列从理论填到实测；可能发现 EdgeType 缺失或语义不准（走 ADR-0002 演进流程）|
| W11-W12 | P2.1 Rust analyzer 真实矩阵 | 同上 |
| W13-W14 | P2.2 Worker PARTIAL_UPDATE 设计立项 | 起新 ADR-0006；file-scoped writer 设计 |
| W15-W16 | P2.3 二级 ontology layer | 决定是否做（依赖 ontology 调研报告的进展）|

W16 末：发 v1.1.0 final tag → 全 sprint 闭环 → 启动 v1.2 sprint kickoff。

---

## 5. 角色分工矩阵（v1.1 sprint 内）

| 任务类型 | Human (User) | Claude (Opus) | Codex spark | Agy |
|---|---|---|---|---|
| 范围决策 / scope freeze | ✅ 决策 | 建议 | — | — |
| 架构设计 / ADR 起草 | review | ✅ 主写 | review | review（仅大改时）|
| ADR 改动 / 词表演进 | approve | ✅ 主写 | — | independent review |
| Go 代码实现 + 单测 | review | ✅ 关键部分主写 | ✅ 主写（重活）| — |
| Bash / Python 脚本 | review | 主写 | ✅ 主写 | — |
| 跨 worktree 编排 + merge | approve | ✅ 主导 | — | — |
| Cypher 查询设计 | review | ✅ 主写 | implementation | — |
| Grafana 仪表盘 JSON | approve | ✅ 主写 | — | — |
| 实测 baseline 跑（部署互动）| 监督 | ✅ 主跑 | — | — |
| 双家 review（每 gate 通过前）| 监督 | review 协调 | ✅ codex review | ✅ agy review |
| Demo 录制 / 文档校对 | ✅ 验收 | 主写文档 | — | — |
| 用户场景验证 | ✅ 主导 | 支持 | — | — |

**派单规则**（与 r3 fix 阶段一致）：
- 代码 / 单测 / 重构 / 实施型任务 → 优先 Codex spark
- 文档 / ADR / 架构变更 / 跨 worktree 编排 / 合并 → Claude
- 每 gate 前 → Codex + Agy 双家 review；通过后才进下一 gate

---

## 6. Sub-task 索引（W1 派单时建）

每个主线开一个 sub-task（5 文档完整流程）。kickoff task 不创建 sub-task 目录，留 W1 派单时立即建：

| Sub-task | 上游引用 |
|---|---|
| `<W1-date>-v1.1-sprint-P0.1-vocab-integration/` | ADR-0001 / ADR-0004 / 本 kickoff §2.1 |
| `<W1-date>-v1.1-sprint-P0.2-fingerprint-baseline/` | ADR-0005 / 本 kickoff §2.1 |
| `<W2-date>-v1.1-sprint-P0.3-agent-ab/` | v1.1 指导书 §P0.3 / 本 kickoff §2.2 |
| `<W2-date>-v1.1-sprint-P0.4-baseline/` | 0001-0005 perf docs / 本 kickoff §2.2 |

W1 启动时（本 task 闭环后），创建 P0.1 + P0.2 sub-task 走完整 5 文档流程；W2 启动时再建 P0.3 + P0.4。

---

## 7. W1 worktree 派单方案（等用户确认）

**等用户对本 03-design.md §2.1 拍板后，按以下步骤启动 W1**：

| 步 | 命令 | 派单 |
|---|---|---|
| 1 | `mkdir agentic/tasks/<W1-date>-v1.1-sprint-P0.1-vocab-integration/` + 5 文档 | Claude |
| 2 | `mkdir agentic/tasks/<W1-date>-v1.1-sprint-P0.2-fingerprint-baseline/` + 5 文档 | Claude |
| 3 | 在主对话 commit 两份 sub-task 设计文档到 main | Claude |
| 4 | `git worktree add ../feat/v1.1-sprint.P0.1-vocab-integration` | Claude |
| 5 | `git worktree add ../feat/v1.1-sprint.P0.2-fingerprint-baseline` | Claude |
| 6 | 派 Codex W1.P0.1 任务（vocab_validator 接入 + e2e gin 测试）到 background | Claude |
| 7 | 派 Codex W1.P0.2 任务（GORM model + acquireProjectLock + heartbeat）到 background | Claude |
| 8 | 同步 Claude 自跑历史扫描报告 + ADR-0003 矩阵 Go 列填充 | Claude |
| 9 | 等 codex 完成 → verify + commit + merge | Claude |
| 10 | W1 周末跑 4 主线 e2e smoke 确认无 regression | Claude |

预计 W1 总时长：**3-5 个工作日**（取决于 codex 任务实际复杂度 + agy review 准备时间）。

---

## 8. Sprint 启动条件（kickoff gate 复述）

全部满足 → W1 启动：

- ✅ 上游 P0 foundation task 闭环
- ✅ 上游 P0 blocker fix task 闭环
- ✅ r4 双家 review PASS
- ✅ main HEAD 干净（`f3aa9fe`）
- ✅ 11 个旧 worktree 全部清理
- ⏳ 本 kickoff task 5 文档（01/02/03 完）落盘
- ⏳ 用户对 §2.1 W1 派单方案拍板（**本 task 完后下一步**）

---

## 9. 关键开放问题（在 W1 启动前先解决）

| 问题 | 默认假设 | 用户决策点 |
|---|---|---|
| sprint 实际人天预算 | 用户全职 + 代理协作，1.5-2 个月走完 MVP gate | 用户确认或调整 |
| Codex spark 用量预算 | 每周 ~3-5 个 worktree 任务（按 W1 估算）| 视 Anthropic 用量限额 |
| Agy review 频率 | 每 gate 前一次（MVP / P1 / Optional 三次）| 用户决定是否加 |
| v1.2 范围预留 | E2E + Storage perf / PARTIAL_UPDATE / 二级 ontology | 等 v1.1 ship 后再立项 |
| 是否要发 RC tag | 是（v1.1.0-rc.1 / -mvp / -p1 / 1.1.0）| 用户确认 |

这些是开 W1 前 5 分钟必须对齐的事项。
