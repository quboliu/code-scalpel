# 01-需求分析：v1.1 P0 kickoff 前 blocker 修复

> task-id：202605252300-v1.1-p0-blocker-fix
> 上游 task：[202605251153-v1.1-p0-foundation](../202605251153-v1.1-p0-foundation/)（v1.1 P0 设计阶段已闭环）

---

## 1. 背景

v1.1 P0 设计阶段（task `202605251153-v1.1-p0-foundation`）已经把 4 条主线（词表 canonical / Worker 增量 / Agent graph-first / Benchmark 体系）从对比报告"借鉴清单"层落到"可执行的设计 + 实施代码"层，共合并 6 个 feat 分支约 7800 行（main HEAD `38a7cb7`）。

进入 v1.1 实施 sprint 启动前，外部独立 review 由 **Codex (gpt-5.3-codex-spark)** + **Agy (antigravity-cli)** 双家执行（agy 第一次因 OAuth token 失效卡死，登录后段 1 跑通验证 + 分段拆 prompt 后 4 段全部完成）。

合计得到 **3（codex r3）+ 14（agy r3）= 综合 14+ 个 blocker 论断**。本任务把这些 blocker 集中整理 + 决定修复策略 + 启动 fix sprint，确保 v1.1 sprint 实施 W1 在干净起点上启动。

---

## 2. 目标

### 目标
- 把 codex r3 + agy r3 双家 review 的 14 个 blocker 落进单一可追溯文档（[02-current-state.md](./02-current-state.md)）
- 为每个 blocker 输出修复方案（[03-design.md](./03-design.md)）：影响等级、所属 worktree、估时
- 设计 fix sprint 编排：**worktree 并行 + Claude 与 codex 派单均衡 + 完成后统一 review 合并**
- 修复完成后，v1.1 实施 sprint 可以直接 kickoff，无任何已知 design-time blocker

### 非目标
- 不修 nit（13 个 nit 留进 [03-design.md](./03-design.md) 的 backlog 表，不卡 kickoff）
- 不开始 v1.1 P0 真正的实施工作（v1.1 ship 是另一个 12-16 周的 sprint）
- 不重做 v1.1 设计 ADR 的大方向（仅修被 review 发现的具体缺陷）

---

## 3. 输入

| 输入 | 位置 | 用途 |
|---|---|---|
| Codex r3 review 结论 | `docs/research/v1.1-rd-guidance.md` 附录 E/F + 上游 task 04-verification.md | 3 个 blocker 来源 |
| Agy r3 review 4 段 log | `appendix/agy-r3-{x1,x2x3,c1c2,c3}.log` | 14 个 blocker 来源 |
| Agy r3 review 4 段 prompt | `appendix/agy-r3-*.prompt.md` | 复现性证据 |
| v1.1 P0 设计文档 | `docs/adr/0001-0005-*.md/yaml`、`docs/engineering/perf/0001-0005-*.md`、`pkg/graph/neo4j/*.go`、`pkg/agent/*.go`、`scripts/agent-eval/*` | 实际要改的源材料 |
| 上游 task 文档 | `agentic/tasks/202605251153-v1.1-p0-foundation/` | 设计意图 + 决策来源 |

---

## 4. 输出

| 文档 | 内容 |
|---|---|
| [02-current-state.md](./02-current-state.md) | 14 个 blocker 综合清单：来源 / 论断 / verify 状态 / 影响 |
| [03-design.md](./03-design.md) | 修复方案 + worktree 编排 + Claude/Codex 派单 + 估时 |
| [04-verification.md](./04-verification.md) | 修复完后实测验证（build/test/SQL dry-run/k6 dry-run 等）|
| [05-delivery.md](./05-delivery.md) | 修复合并 + 闭环结论 |
| [commands.md](./commands.md) | 命令记录 |
| [appendix/](./appendix/) | agy r3 4 段 log + prompt 留证据 |

---

## 5. 影响范围

- `docs/adr/0001-vocabulary.md`（provenance 一等公民 nit 可能升 P1）
- `docs/adr/0004-vocabulary-domain-range.yaml`（**cardinality_strict_one 规则错误，blocker**）
- `docs/adr/0005-incremental-analysis.md`（**file_path NOT IN 大仓崩 + TCP idle 锁失效，blocker × 2**）
- `internal/database/migrations/v1.1_fingerprints.sql`（NOT IN 实现要改）
- `pkg/graph/neo4j/vocab_validator.go`（**SHACL domain/range 实施，blocker**）
- `pkg/graph/neo4j/writer.go`（nodeTypeToLabel 漂移哨兵 + setDefaultEdgeProps warn）
- `scripts/migrate_v1.1_vocab.go`（**OOM 分批 + 原子性日志，blocker**）
- `pkg/agent/system_prompt.go`（SectionGraphFirst 段位置调整）
- `pkg/agent/system_prompt_test.go`（断言修正）
- `scripts/agent-eval/compare.py`（**None 兼容，blocker**）
- `scripts/agent-eval/run.sh`（**echo → stderr，blocker**）
- `docs/engineering/perf/0001-perf-benchmark-overview.md`（E2E/Storage 暂关 → v1.2）
- `docs/engineering/perf/0002-api-loadtest.md`（**k6 payload 缺字段 + SLO baseline 流程加固，blocker × 2**）
- `docs/engineering/perf/0005-metrics-catalog.md`（**16 个新增指标加 task ref + project_id label 收口，blocker × 2**）

---

## 6. 约束

- 严格按本文档 + [02](./02-current-state.md) 列出的 14 项 blocker 修，不引入新 feature，不扩大 v1.1 P0 范围
- 所有 ADR 改动保留原文 + 增加 changelog/版本号（按 ADR-0002 演进规范）
- 修完所有 blocker 后再决定是否进 v1.1 实施 sprint，本 task 闭环再 kickoff
- nit 不在本 task 修；进 backlog 待 v1.1 sprint 期间机会修

---

## 7. 风险

| 风险 | 严重度 | 缓解 |
|---|---|---|
| 修 ADR-0004 cardinality 规则时遗漏其它语义 | 高 | 修完跑全 32 边 manual 验证；附验证表进 04-verification.md |
| `file_path NOT IN` 改 `last_seen_at < started_at` 时遗漏边界（如 timezone）| 中 | 单测覆盖；migration SQL 包 `BEGIN/COMMIT`；改后整代码走 dry-run |
| `vocab_validator` 加 domain/range 后性能退化（每条边查 source/target NodeType）| 中 | 用 nodeID→NodeType 单次 prebuild map，O(1) lookup；加 benchmark |
| 修 system_prompt 段位置导致 test 双向断言冲突 | 低 | 同步改测试 |
| 14 个 blocker 跨 6 个目录改动多，merge 冲突 | 中 | worktree 隔离 + 串行 merge + 每个 worktree 改动局限于本 scope |
| agy/codex 论断的部分项（如 16 vs 13 个新增指标）需要精确核对真实数 | 低 | 03-design.md 阶段精核所有 verify partial 项；不允许靠估算修 |

---

## 8. 验收（kickoff gate）

| 项 | 验收标准 |
|---|---|
| 14 个 blocker 全部修复 | 每条都有 commit / PR / 验证证据 |
| 修复后 `go build ./...` + `go test ./pkg/graph/neo4j/... ./pkg/agent/...` 通过 | CI 等价命令在本地跑通 |
| ADR-0004 cardinality 规则改后 32 条边手工核对 | `docs/adr/0004-vocabulary-domain-range.yaml` changelog + verification.md 附 32 条核对表 |
| `migrate_v1.1_vocab.go` 跑 dry-run（在测试 Neo4j 实例上）+ 实际 rewrite 100k+ 边不 OOM | verification.md 附内存监控截图/数据 |
| k6 demo 真的能跑通 `k6 run scripts/perf/api/project-crud.k6.js`，create endpoint 返回 200/201 | verification.md 附运行日志 |
| `compare.py` 喂 None 数据不崩 | verification.md 附单测 |
| `run.sh` 错误信息正确送 stderr | verification.md 附终端截图 |
| 所有改动 `--no-ff` 合 main，本 task `05-delivery.md` 闭环 | git log 一目了然 |

---

## 9. 时间预算

- 修 14 个 blocker（设计 + ADR + 代码 + 测试）：估 4-6 个工作日
- 5 路并行（Claude 2-3 个 worktree + codex spark 2-3 个 worktree）：估 1.5-2 个工作日
- review + 合并：0.5 工作日
- 总计：2-3 个工作日

详细任务编排见 [03-design.md](./03-design.md)。
