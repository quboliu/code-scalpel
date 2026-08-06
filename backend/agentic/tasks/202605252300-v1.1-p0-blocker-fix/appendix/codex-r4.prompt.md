# Code Scalpel v1.1 P0 · r4 复审（仅确认 blocker 消除）

## 背景

Code Scalpel main HEAD `3e6dc74`（2026-05-25）已合并 5 个 worktree 修复 14 项 r3 blocker（详见
`agentic/tasks/202605252300-v1.1-p0-blocker-fix/02-current-state.md` 完整清单）。

你的任务**不是**做新一轮 review，**是确认 14 项 blocker 是否真被消除**，并指出残留风险。

## 你只需要核验以下文件 / 区域（其它一律不看）

| 区域 | 文件 / 位置 | 应检查 |
|---|---|---|
| B-ADR-1 | `docs/adr/0004-vocabulary-domain-range.yaml` §349 + 文件头 §5 | cardinality_strict_one 改名 source_out_degree_strict_one；规则文字用后缀 `-to-one` 而非前缀 `one-`；四档而非三档；32 条 cardinality 实测覆盖 7 条 *-to-one 边 |
| B-ADR-2 | `docs/adr/0005-incremental-analysis.md` §5.2 + `internal/database/migrations/v1.1_fingerprints.sql` | saveFingerprintsLoadPatch 用 last_seen_at < run.StartedAt（不再 NOT IN）；复合索引 idx_fingerprints_project_last_seen 已加 |
| B-ADR-3 | `docs/adr/0005-incremental-analysis.md` §4.6 | TCP keepalives 参数 + 应用级 heartbeat goroutine 60s SELECT 1；§4.3 调用规范加 hbCancel |
| B-VocabImpl-1 | `pkg/graph/neo4j/vocab_constraint.go` + `vocab_constraint_test.go` + `writer.go` | ValidateEdgeWithEndpoints 接 src/dst NodeType；ValidateBatchOutDegree 检查 *-to-one 出度；writer.go batch 内 prebuild nodeID→NodeType map |
| B-VocabImpl-2 | `scripts/migrate_v1.1_vocab.go` rewriteRelation/rewriteOneBatch | Cypher 加 WITH LIMIT $batchSize；批次 5000 循环 |
| B-VocabImpl-3 | 同上 executeRewrite + preflightCheck | preflight 健康检查 + 估算行数；--yes flag；JSON Lines report；失败 rollback hint |
| B-VocabImpl-4 | `pkg/graph/neo4j/writer.go` nodeTypeToLabel | 返回 (string, error)；default 返 error；所有调用处传播 |
| B-Agent-1 | `pkg/agent/system_prompt.go` + `_test.go` | SectionGraphFirst 在 Workflow 与 ToolUsage 之间；test 断言 workflowIdx < graphIdx < toolUsageIdx |
| B-Eval-1 | `scripts/agent-eval/compare.py` + `test/test_compare.py` | diff_ratio 处理 None；6 case 单测 |
| B-Eval-2 | `scripts/agent-eval/run.sh` | run_once 内错误 echo 都加 >&2 |
| B-Perf-1 | `docs/engineering/perf/0002-api-loadtest.md` ~L260 k6 demo | payload 含 visibility + source_type |
| B-Perf-2 | `docs/engineering/perf/0005-metrics-catalog.md` §4.0 | 新增 v1.1 指标任务归属表 |
| B-Perf-3 | `docs/engineering/perf/0005-metrics-catalog.md` §4.4 | graph_nodes_total / graph_edges_total 去 project_id label |
| B-Perf-4 | `docs/engineering/perf/0001-perf-benchmark-overview.md` §1.5/1.6 + §2 | E2E + Storage 标 ⛔ v1.1 推迟 v1.2；矩阵 ✅ 改 ❌ |
| B-Perf-5 | `docs/engineering/perf/0002-api-loadtest.md` §5.1 + §5.3 + §6 | SLO 表加 ⚠️ + PR-gate 前置条件 + §6 step 6/7 反算阈值 |

## 输出格式（精简）

```markdown
## Codex r4 复审 · v1.1 P0 blocker fix

### 整体结论
[PASS / PASS with minor notes / RESIDUAL BLOCKER]

### 14 blocker 消除核查
| Blocker | 是否消除 | 备注 |
|---|---|---|
| B-ADR-1 | ✅/⚠️/❌ | 一句话 |
| ...

### 残留风险（若有）
（仅列真的没消除的，或修复引入的新硬伤；不再找 r3 范围之外的新 issue）

### 与 r3 比对
（差异处一句话）
```

## 约束

- **只看上表列出的文件 / 区域**
- **不找 r3 范围之外的新 blocker**
- 严格、不绕弯、不夸张
- 输出长度控制在 100 行以内