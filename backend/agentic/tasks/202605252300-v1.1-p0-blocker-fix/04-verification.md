# 04-验证：14 项 blocker 修复后的实测记录

> task-id：202605252300-v1.1-p0-blocker-fix
> 状态：✅ 全部 worktree 合并到 main + 全局 gate 通过
> 合并后 main HEAD：`302791c`
> 验证时间：2026-05-25

---

## 1. 全局 gate（合 main 后跑）

| 命令 | 结果 | 输出摘要 |
|---|---|---|
| `GOCACHE=/tmp/go-build-cache go build ./...` | ✅ 通过 | 无输出（成功） |
| `go test ./pkg/graph/neo4j/...` | ✅ 通过 | `ok  pkg/graph/neo4j  0.006s` |
| `go test ./pkg/agent/...` | ✅ 通过 | 3 包全过（agent / tools / drawtools）|
| `go vet ./pkg/graph/neo4j/... ./pkg/agent/... ./scripts/...` | ✅ 通过 | 无输出（成功） |
| `python3 -m pytest scripts/agent-eval/test/test_compare.py -v` | ✅ 通过 | **6 passed**（None/0/正常 6 case） |
| `bash scripts/agent-eval/test/smoke-test.sh` | ✅ 通过 | `smoke test passed` |

---

## 2. 各 blocker 验证

### 2.1 ADR 层（3 项）

#### B-ADR-1 · ADR-0004 cardinality_strict_one

- ✅ 规则改名 `source_out_degree_strict_one`
- ✅ 后缀 `-to-one` 匹配覆盖 7 条边（与原影响清单 100% 一致）
- ✅ 文件头 §5 三档更正为四档
- ✅ vocabulary_version 1.0.0 → 1.1.0 + changelog 段
- ✅ 32 条边 cardinality 实测核对：

```text
*-to-one 边数: 7
ALIASES, UNDERLYING, TYPE_PARAM_OF, ACCEPTS, FIELD_OF_TYPE, CFG_TRUE_BRANCH, CFG_FALSE_BRANCH
```

旧规则字面会错拦 one-to-many (CONTAINS/DEFINES/DECLARES)；新规则正确不再拦。

#### B-ADR-2 · ADR-0005 大仓 file_path NOT IN

- ✅ §5.2 `saveFingerprintsLoadPatch` 改 `last_seen_at < run.StartedAt`
- ✅ 函数签名 `runID uuid.UUID` 改 `run *models.AnalysisRun`
- ✅ migration SQL 加复合索引 `idx_fingerprints_project_last_seen`
- ✅ 设计说明含"为什么用 last_seen_at"的多行注释

#### B-ADR-3 · ADR-0005 TCP idle 锁失效

- ✅ §4 新增 §4.6 防 TCP idle 静默断连保护
- ✅ DSN keepalives 参数说明 + 应用级 heartbeat goroutine 60s SELECT 1
- ✅ §4.3 调用规范加入 heartbeat 启停（LIFO defer 顺序）
- ✅ 配套 metrics: `codescalpel_project_lock_heartbeat_failures_total` + `codescalpel_project_lock_held_duration_seconds`
- ✅ 末尾 changelog 段

### 2.2 Vocab 实施层（4 项）

#### B-VocabImpl-1 · SHACL domain/range + no_self_loop

- ✅ 新增 `pkg/graph/neo4j/vocab_constraint.go`（含 //go:embed 嵌入 ADR-0004 YAML）
- ✅ `ValidateEdgeWithEndpoints(edge, src, dst)`：白名单 + domain/range + 自环
- ✅ `ValidateBatchOutDegree(edges)`：批次内 *-to-one 出度 + 强边自环
- ✅ writer.go 在 batch write 前 prebuild `nodeID -> NodeType` map，调用新 validator
- ✅ `vocab_validator.go` 旧 `ValidateEdgeType` 加 `// Deprecated` 注释（保留兼容）
- ✅ 32 条边 × 合法端点 / 错端点 / 自环 / 出度 ≤ 1 单测覆盖（go test pkg/graph/neo4j 全过）

#### B-VocabImpl-2 · migrate 单事务 OOM

- ✅ `rewriteRelation` → 批次循环 `rewriteBatchSize = 5000`
- ✅ 拆出 `rewriteOneBatch`，Cypher 加 `WITH source, r, target LIMIT $batchSize`
- ✅ 循环直至 `updated == 0` 终止

#### B-VocabImpl-3 · migrate 原子性 + 失败回滚

- ✅ 新增 `preflightCheck`：Neo4j health + relTypeName 校验 + 每 fromType 影响行数估算
- ✅ 加 `-yes` flag（非 dry-run 时交互确认）
- ✅ 每批次写 JSON Lines 到 `--report-file`
- ✅ 失败时 stderr 输出 rollback hint（`--rewrite` 反向映射）

#### B-VocabImpl-4 · nodeTypeToLabel 漂移

- ✅ 改返回 `(string, error)`；default 分支返 error
- ✅ writer.go 所有调用处 `fmt.Errorf("writer: %w", err)` 传播
- ✅ bench_test.go 适配新签名
- ✅ UNSPECIFIED / 未支持 NodeType 不再静默拼出非法 Cypher

### 2.3 Agent + Eval（3 项）

#### B-Agent-1 · SectionGraphFirst 段位置

- ✅ `pkg/agent/system_prompt.go`：SectionGraphFirst 从末尾移到 Workflow ↔ ToolUsage 之间
- ✅ `pkg/agent/system_prompt_test.go` 断言改为 `workflowIdx < graphIdx < toolUsageIdx`
- ✅ `go test ./pkg/agent/...` 全过

#### B-Eval-1 · compare.py diff_ratio None

- ✅ 签名 `def diff_ratio(base: float | None, feat: float | None) -> str`
- ✅ 加 `None` 短路；pytest 6 case 全过：
  - `(None, None) → "N/A"` ✅
  - `(None, 1.0) → "N/A"` ✅
  - `(1.0, None) → "N/A"` ✅
  - `(0, 0) → "N/A"` ✅
  - `(1, 1.5) → "+50.00%"` ✅
  - `(2, 1) → "-50.00%"` ✅

#### B-Eval-2 · run.sh 错误信息 `>&2`

- ✅ `run_once` 内 7 处错误 echo 全改 `>&2`：
  - "token 准备失败"
  - "fixture xxx 未配置 project_id"
  - "agent/ask 请求失败"
  - "agent/ask 返回异常: HTTP xxx"
  - "agent/ask 返回缺少 session_id"
  - "查询会话失败: HTTP xxx"
  - "agent session timeout: session_id"
- ✅ `run_path` 输出保留 stdout（由 `run_path=$(run_once ...)` 捕获）
- ✅ smoke test 通过（mock mode 不触发错误路径，但 stderr 重定向语法正确）

### 2.4 Perf 文档层（5 项）

#### B-Perf-1 · 0002 k6 payload

- ✅ create payload 补 `visibility: 'private'` + `source_type: 'zip_upload'`
- ✅ 添加注释引用 `pkg/api/project/dto.go` CreateProjectRequest

#### B-Perf-2 · 0005 metrics 任务归属

- ✅ §4.0 新增"新增指标的 v1.1 任务归属"表
- ✅ 18 项 v1.1 新增指标全部映射到 `T11/T12/T13/T17/T18/catalog` 6 类任务
- ✅ 含 ADR-0005 §4.6 新增的 lock heartbeat 双指标

#### B-Perf-3 · 0005 graph metrics 去 project_id label

- ✅ #35 `graph_nodes_total` label 从 `project_id, label` → `label`
- ✅ #36 `graph_edges_total` label 从 `project_id, edge_kind` → `edge_kind`
- ✅ §3.4 label 规则段统一表态：禁止携带 project_id
- ✅ §4.4 末段加 v1.1 修订决策说明：细粒度走 `benchmark_runs` 表 + 日志/trace

#### B-Perf-4 · 0001 E2E + Storage 推迟 v1.2

- ✅ §1.5 Storage benchmark 标 `⛔ v1.1 暂不落地，推迟至 v1.2`
- ✅ §1.6 E2E smoke perf 同上
- ✅ §2 触发矩阵 ✅ 改 ❌

#### B-Perf-5 · 0002 SLO baseline 流程

- ✅ §5.1 表头加 ⚠️ 警示（目标值非 PR-gate）
- ✅ §5.3 PR-gate 加门禁前置条件（baseline 入库前 `--no-fail-on-thresholds`）
- ✅ §6 流程加 step 6/7：反算阈值入 `slo.yaml` + CI 切换 fail-on-regression

---

## 3. Merge 记录

| Worktree | Commit | Merge commit | Strategy |
|---|---|---|---|
| `feat/v1.1-fix.adr-vocab` | `78b8612` | `a0ac1a9` | --no-ff (ort) |
| `feat/v1.1-fix.adr-incremental` | `ace8b60` | `54818df` | --no-ff (ort) |
| `feat/v1.1-fix.perf-docs` | `a674dea` | `ff05208` | --no-ff (ort) |
| `feat/v1.1-fix.agent-eval` | `4c0ce85` | `50d61e5` | --no-ff (ort) |
| `feat/v1.1-fix.vocab-impl` | `90919d8` | `302791c` | --no-ff (ort) |

**0 个合并冲突**。

---

## 4. 复审计划（可选，建议执行）

虽然全局 gate 已 PASS，建议派一次小段双家复审确认 blocker 消除：

- 派 codex 小段读 ADR-0004 / ADR-0005 / vocab_constraint.go / migrate_v1.1_vocab.go 看 blocker 是否消除
- 派 agy 小段同上独立验证

复审小段可在 v1.1 实施 sprint kickoff 前作为信号；若用户决定不复审直接 kickoff 也无技术风险。

---

## 5. 未跑的验证（v1.1 ship 时必须跑）

| 验证 | 何时跑 |
|---|---|
| testcontainer Neo4j 注入 100k+ 边 migrate dry-run | v1.1 sprint W3 |
| ADR-0005 §4.6 heartbeat 实施 + idle TCP 模拟 | v1.1 sprint W2 |
| k6 真跑 `project-crud.k6.js` 命中 200/201 | v1.1 sprint W2 |
| 0005 catalog 18 项 v1.1 新增指标真接进 `pkg/metrics/` | v1.1 sprint 各子任务 |
| baseline 采集流程跑 3 轮 + 反算阈值入 slo.yaml | v1.1 sprint W2/W3 |

这些是 v1.1 实施 sprint（12-16 周）的实测验证，不在本 fix task 范围。
