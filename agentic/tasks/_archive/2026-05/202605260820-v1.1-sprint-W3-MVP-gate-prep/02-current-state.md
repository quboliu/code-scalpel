# 02-现状分析：W3 启动前的 main 现状（占位，W2 闭环后填实）

> task-id：202605260820-v1.1-sprint-W3-MVP-gate-prep
> 主仓 HEAD：⏳（待 W2 全闭环后填）

---

## 1. W1 + W2 实际产出（W2 闭环时填实）

### P0.1（词表）

| 项 | 状态 |
|---|---|
| SHACL 校验全路径接入 (writer + helper) | ✅ W1 commit `617a56a` |
| Vocab integration e2e gin test (integration tag) | ✅ W1 commit `617a56a` |
| ADR-0003 Go 列实测校对 | ✅ W1 commit `4c694e1` |
| 真 Neo4j 扫描 + 迁移决策 | ✅ W2 commit `ea1f2f2`（0 非法关系，保留兼容映射）|

### P0.2（Worker incremental）

| 项 | 状态 |
|---|---|
| GORM models + lock + fingerprint + savePatch | ✅ W1 commit `b257be9` |
| DSN keepalive + IncrementalEnabled flag | ✅ W1 commit `870253d` |
| executeJob 接入 incremental + AnalyzeWithFingerprint | ⏳（W2 codex 双跑 spark `bwanxy61l` 完成；待 gpt55h `bpcw3sbs9` 完成选优）|

### P0.3（Agent graph-first）

| 项 | 状态 |
|---|---|
| Section 段位置 + 单测 | ✅ W1 commit `4c0ce85` |
| CS_AGENT_GRAPH_FIRST_DISABLED env toggle | ✅ W2 commit `acd4369` |
| fixtures.yaml gin project_id | ✅ W2 commit `1a23b71` |
| Mock A/B pipeline 验证 | ✅ W2 中跑通 |
| 真 A/B 跑（≥ 20% token 下降量化）| ⏳ partial 报告 commit `1a23b71`；待 G4 真跑 |

### P0.4（Benchmark）

| 项 | 状态 |
|---|---|
| 0001-0005 perf 设计文档（含 W1 fix）| ✅ W1 commit `a674dea` |
| 18 项 v1.1 metric 实施到 pkg/metrics | ⏳（W2 codex 双跑 spark `behzeemuv` + gpt55h `bxpegn3nq` 跑中）|
| k6 demo 落地脚本 + bench binary × 2 | ⏳（同上）|
| benchmark_runs schema | ⏳（同上）|
| slo.yaml stub | ⏳（同上）|

## 2. W3 启动需补的现状

W2 codex 双跑完毕 + Claude 选优合并后，本节填实：
- ⏳ AnalyzeWithFingerprint 主流程的具体实现细节
- ⏳ 18 metric 名 / label / 测试方法
- ⏳ bench binary 真跑产出的数据 schema
- ⏳ benchmark_runs SQL schema
- ⏳ slo.yaml stub 字段

## 3. 与 v1.0 关系

- 所有 v1.1 新组件**默认 off**（`IncrementalEnabled=false`，`CS_AGENT_GRAPH_FIRST_DISABLED` 默认 unset）
- 关 flag 时行为与 v1.0 等价（W3 G2 必须验）
- v1.1 不引入新 proto NodeType / EdgeType
