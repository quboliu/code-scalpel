# 03-方案设计：v1.1 P0 基础设施

> task-id：202605251153-v1.1-p0-foundation

---

## 整体设计

v1.1 P0 的完整设计源头是 **`docs/research/v1.1-rd-guidance.md`**（1262 行，已经过 codex 两轮独立评审 `Approve with notes`）。

本文档只做**索引 + 落地点指针**，不重复正文。

---

## 子任务 × 6（全部并行交付）

### C1：词表完整设计 → `feat/v1.1-p0.1-vocab-design`

**4 份 ADR**：
- `docs/adr/0001-vocabulary.md`（320 行）—— 18 NodeType + 32 EdgeType 完整词表 + CFG 命名 ADR 方案 A
- `docs/adr/0002-vocabulary-evolution.md`（274 行）—— 演进规范（PR 模板 + semver + 兼容映射防扩散保护）
- `docs/adr/0003-vocabulary-coverage-matrix.md`（225 行）—— 跨语言能力矩阵（Go/Java/Rust × 50 类型）
- `docs/adr/0004-vocabulary-domain-range.yaml`（373 行）—— SHACL-style domain/range 约束 32 条边全覆盖

### C2：Worker 增量完整设计 → `feat/v1.1-p0.2-incremental-design`

- `docs/adr/0005-incremental-analysis.md`（1116 行）—— 完整设计 ADR，吸收 codex 两轮 5 个 blocker
- `internal/database/migrations/v1.1_fingerprints.sql`（121 行）—— DB schema migration
- `pkg/worker/incremental_design.md`（240 行）—— Worker 接入"路线书"

### C3：性能压测体系完整设计 → `feat/v1.1-p0.4b-perf-benchmark-design`

**5 份文档**：
- `docs/engineering/perf/0001-perf-benchmark-overview.md`（301 行）—— 6 类压测分类 + 触发时机
- `docs/engineering/perf/0002-api-loadtest.md`（469 行）—— k6 方案 + 完整脚本 demo
- `docs/engineering/perf/0003-worker-throughput-benchmark.md`（382 行）—— Worker 关键路径基准
- `docs/engineering/perf/0004-neo4j-query-benchmark.md`（440 行）—— 含 Go bench binary 范式
- `docs/engineering/perf/0005-metrics-catalog.md`（462 行）—— 60 个 Prometheus 指标规范 + 13 个 v1.1 新增

### X1：词表 validation 实施 → `feat/v1.1-p0.1-vocab-impl`

- `pkg/graph/neo4j/vocab_validator.go`（48 行）—— 从 protobuf-generated _name map 构造白名单
- `pkg/graph/neo4j/edge_naming.go`（25 行）—— ADR-0001 方案 A 短名兼容映射
- `pkg/graph/neo4j/vocab_validator_test.go`（62 行）
- `pkg/graph/neo4j/writer.go`（+25/-69 行）—— 加 validation + 删 silent fallback + 边默认 provenance=static
- `scripts/migrate_v1.1_vocab.go`（325 行）—— dry-run + 执行模式 + markdown 报告

### X2：Agent graph-first prompt 实施 → `feat/v1.1-p0.3-graph-first-prompt`

- `pkg/agent/prompts/graph_first.md`（80 行）—— 完整 prompt 文本（graph-first 不是 graph-only）
- `pkg/agent/system_prompt.go`（+46/-11 行）—— SectionGraphFirst + go:embed 加载
- `pkg/agent/system_prompt_test.go`（+79 行）—— 测试段顺序 + 加载

### X3：Agent eval harness 实施 → `feat/v1.1-p0.4a-agent-eval-harness`

- `scripts/agent-eval/README.md`（110 行）—— 用途 + 用法 + 何时不跑（明确不卡每 PR）
- `scripts/agent-eval/fixtures.yaml`（81 行）—— 3 fixture（gin / spring-boot-demo / express）× 3 问题
- `scripts/agent-eval/run.sh`（604 行）—— A/B 跑 + ENV 切 provider + 失败重试
- `scripts/agent-eval/compare.py`（207 行）—— 中位数 + p95 + 关键词命中率
- `scripts/agent-eval/test/smoke-test.sh`（33 行）—— mock 模式 smoke

---

## 关键设计决策（一览）

| 决策点 | 选择 | 理由 |
|---|---|---|
| 词表 canonical 源 | proto enum（不造平行 Go enum）| 避免双词表漂移（codex r1 反馈）|
| CFG 命名冲突 | 方案 A 兼容映射 | v1.1 周期内一次性 migration 风险太大；ADR-0002 明确"新增类型禁止再用短名"防扩散 |
| Worker v1.1 增量范围 | unchanged-skip + full fallback | 现有 WriteIRIncremental 会删未改文件图，PARTIAL 路径必须先有 file-scoped writer（推 v1.2）|
| 跨库一致性 | analysis_runs 状态机 + CAS | Postgres + Neo4j 不可跨库 transaction |
| 项目锁 | session-level advisory lock + 双 key | xact lock 长占连接池（codex r2 B2）|
| Agent prompt | graph-first 不是 graph-only | 保留 file 工具逃生口，避免图谱 stale 时 agent 卡死 |
| Synthesized edges | v1.1 只加 provenance 字段 + 给现有 implements 标 | 不重做合成器（extractImplements 已存在），v1.2 才加新 synthesizer |
| Eval harness | 最小版 + nightly/手动触发 | LLM benchmark 每 PR 跑成本高、provider 方差大 |
| 性能压测工具 | k6 over wrk/vegeta/hey | scenarios 编排 + thresholds 直接做 PR gate |
| SLO 分档 | 按"用户感知频度 × 复杂度" | API p95 < 500ms / Neo4j 单跳 < 100ms / 聚合 < 2s |

---

## codex 两轮评审摘要

**第一轮（9 处技术硬伤 + 6 项优先级调整 + 6 个隐藏依赖）**：
- 不要造平行词表 → 以 proto enum 为 canonical ✅
- PARTIAL_UPDATE 推 v1.2 ✅
- benchmark 升 P0 ✅
- 所有 schema 改用 UUID ✅
- MCP tool 名换实名 ✅
- 不重做 Go interface synthesizer ✅

**第二轮（5 个 kickoff 前 blocker + 5 个二审问题）**：
- enum validation 用 generated map（不用 String()==""）✅
- 验收 query 排除 Entity / Deleted base label ✅
- node fallback 也要 fail-fast ✅
- v1.1 只算 content_hash ✅
- advisory lock session-level + 双 key 防碰撞 ✅
- analysis_runs job_id 关联 + CAS 防覆盖 ✅
- proto Edge 字段名 properties（不是 attributes）✅
- provenance 默认所有静态边 ✅
- CFG 命名冲突 ADR 决议 ✅

**Codex 终批**：`Approve with notes`。

---

## 兼容性 + 回滚

- 全部数据 schema 改动有 migration up + down（见 `internal/database/migrations/v1.1_fingerprints.sql` 末尾回滚段）
- writer 改动有 feature flag `IncrementalEnabled` 灰度（见 `pkg/worker/incremental_design.md` §2）
- proto enum 不动，v1.1 不引入新 NodeType / EdgeType
- 历史 Neo4j 数据通过 `scripts/migrate_v1.1_vocab.go` 扫 + 报告 + 决定（不强行重写）

---

## 验证方案

见 `04-verification.md`。
