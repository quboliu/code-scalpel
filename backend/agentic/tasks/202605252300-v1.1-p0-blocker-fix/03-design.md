# 03-方案设计：14 项 blocker 修复 + fix sprint 编排

> task-id：202605252300-v1.1-p0-blocker-fix

---

## 1. 总体修复策略

- 不重新设计 ADR 大方向，仅针对 [02-current-state.md](./02-current-state.md) 列出的 14 项具体缺陷修补
- 5 路 **worktree 并行**（创建于 `../feat/` 父目录，符合 [CLAUDE.md](../../../CLAUDE.md) 工作流）
- **Claude vs Codex 派单均衡**：Claude 主写设计 + 文档型修补；Codex（gpt-5.3-codex-spark）主写代码 + 测试型修补
- 每个 worktree 独立 commit + 完成后 Claude 统一 `--no-ff` merge 回 main
- 所有 ADR 改动追加 `## Changelog` 段 + 升次版本号（按 ADR-0002 演进规范）

---

## 2. 5 路 worktree 编排

| # | worktree 名 | 分支 | 派单 | blocker 范围 | 估时 | 依赖 |
|---|---|---|---|---|---|---|
| W1 | `feat/v1.1-fix.adr-vocab` | `feat/v1.1-fix.adr-vocab` | **Claude** | B-ADR-1（ADR-0004 cardinality 规则修）| 0.5 d | 无 |
| W2 | `feat/v1.1-fix.adr-incremental` | `feat/v1.1-fix.adr-incremental` | **Claude** | B-ADR-2 + B-ADR-3（ADR-0005 file_path 删除 + TCP keepalive 心跳）| 0.5 d | 无 |
| W3 | `feat/v1.1-fix.vocab-impl` | `feat/v1.1-fix.vocab-impl` | **Codex spark** | B-VocabImpl-1 + B-VocabImpl-2 + B-VocabImpl-3 + B-VocabImpl-4 | 1-1.5 d | **依赖 W1**（要按修后的 cardinality 规则实现 SHACL 校验）|
| W4 | `feat/v1.1-fix.agent-eval` | `feat/v1.1-fix.agent-eval` | **Codex spark** | B-Agent-1 + B-Eval-1 + B-Eval-2 | 0.5 d | 无 |
| W5 | `feat/v1.1-fix.perf-docs` | `feat/v1.1-fix.perf-docs` | **Claude** | B-Perf-1 + B-Perf-2 + B-Perf-3 + B-Perf-4 + B-Perf-5 | 1 d | 无（B-Perf-1 需先 verify 真实 dto，已 done）|

**派单均衡**：Claude 3 worktree（含 W2 双 blocker + W5 五 blocker，**文档与设计为主**） vs Codex 2 worktree（W3 + W4，**代码与测试为主**），符合"code-heavy 任务给 codex / design-heavy 给 Claude"的分工原则。

**关键依赖**：W3 SHACL 实施需要 W1 改完的 cardinality 规则。**先并行启 W1/W2/W4/W5，W1 完成后才启 W3**（W3 派单时机：W1 commit + push 后；W3 在自己的 worktree 内 `git fetch && git merge feat/v1.1-fix.adr-vocab` 拉取最新规则定义）。

---

## 3. 每项 blocker 的修复细则

### 3.1 W1 · ADR 词表层

#### B-ADR-1 · ADR-0004 cardinality_strict_one 规则改写

**修改 `docs/adr/0004-vocabulary-domain-range.yaml`**：

```yaml
# 原（错）
- id: cardinality_strict_one
  description: |
    对 cardinality 含 'one-' 前缀的边，单条 source 节点的同类出边数必须 ≤ 1
  影响：ALIASES、UNDERLYING、ACCEPTS、FIELD_OF_TYPE、TYPE_PARAM_OF、CFG_TRUE_BRANCH、CFG_FALSE_BRANCH

# 新（修后）
- id: source_out_degree_strict_one
  description: |
    cardinality 后缀为 '-to-one' 的边（含 one-to-one + many-to-one），
    单条 source 节点的同类出边数必须 ≤ 1（约束 source 出度）
  覆盖：ALIASES (one-to-one) / UNDERLYING (one-to-one) /
       ACCEPTS (many-to-one) / FIELD_OF_TYPE (many-to-one) / TYPE_PARAM_OF (many-to-one) /
       CFG_TRUE_BRANCH (one-to-one) / CFG_FALSE_BRANCH (one-to-one)

- id: target_in_degree_strict_one
  description: |
    cardinality 前缀为 'one-to-' 的边（含 one-to-one + one-to-many），
    单个 target 节点的同类入边数必须 ≤ 1（约束 target 入度）
  覆盖：所有声明为 one-to-* 的边
```

**同时更新文件头部 §5 cardinality 说明**：
```yaml
# 5. cardinality 四档：one-to-one / one-to-many / many-to-one / many-to-many；
#    *-to-one 在 IR 层强约束 source 出度；one-to-* 在 IR 层强约束 target 入度
```

**Changelog**（加在 yaml 末尾，按 ADR-0002）：
```yaml
changelog:
  - version: 0.2.0
    date: 2026-05-25
    summary: 修复 cardinality_strict_one 规则的前缀匹配 bug；拆为 source_out_degree_strict_one + target_in_degree_strict_one；明确四档 cardinality 而非三档
    source: agy r3 review C1+C2 blocker 1
```

**验证**：手工核对 32 条边，每条标 `source_out_degree=√/×` + `target_in_degree=√/×`，进 04-verification.md。

### 3.2 W2 · ADR 增量层

#### B-ADR-2 · 删除被删文件指纹改 `last_seen_at < started_at`

**修改 `docs/adr/0005-incremental-analysis.md` §5.2**（行 600-620 附近）：

```diff
-    var newPaths []string
-    for p := range newFps {
-        newPaths = append(newPaths, p)
-    }
-    if err := tx.Where(
-        "project_id = ? AND file_path NOT IN (?)",
-        projectID, newPaths,
-    ).Delete(&models.ProjectFileFingerprint{}).Error; err != nil {
-        return err
-    }
+    // 删除当前项目下，上次活跃时间早于本轮启动时间的所有失效指纹
+    // 优点：免疫大仓 PG 参数超限（< 65535）问题
+    if err := tx.Where(
+        "project_id = ? AND last_seen_at < ?",
+        projectID, run.StartedAt,
+    ).Delete(&models.ProjectFileFingerprint{}).Error; err != nil {
+        return err
+    }
```

同时 §3.x 设计说明里加一段"**为什么用 last_seen_at 而非 NOT IN**"：解释 PG 参数上限 + 单查询免疫规模。

**同时改 migration SQL** `internal/database/migrations/v1.1_fingerprints.sql`：确认 `last_seen_at` 有索引（已有 `idx_fingerprints_project_last_seen ON (project_id, last_seen_at)`，如无则加）。

#### B-ADR-3 · session-level lock TCP keepalive + heartbeat goroutine

**修改 `docs/adr/0005-incremental-analysis.md` §4.2**（行 419 附近）加新子节 §4.2.1：

```markdown
### 4.2.1 防 TCP idle 静默断开（lock 失效保护）

session-level advisory lock 依赖 pinned TCP 连接存活。云原生环境（AWS NAT 350s / 公司防火墙）
会 silently drop idle TCP 连接，导致 PG backend 关闭、advisory_lock 自动释放、其它 worker 抢锁，
造成数据竞态。

**双层保护**：

1. **DSN 级 TCP keepalive**（接口层）：
   ```
   keepalives=1&keepalives_idle=60&keepalives_interval=10&keepalives_count=3
   ```

2. **应用级 heartbeat**（推荐叠加）：拿到锁后，启动 goroutine 每 60 秒在 pinned conn 上 `SELECT 1`：
   ```go
   func (w *Worker) startHeartbeat(ctx context.Context, conn *sql.Conn) (cancel func()) {
       hbCtx, cancel := context.WithCancel(ctx)
       go func() {
           ticker := time.NewTicker(60 * time.Second)
           defer ticker.Stop()
           for {
               select {
               case <-hbCtx.Done():
                   return
               case <-ticker.C:
                   if _, err := conn.ExecContext(hbCtx, "SELECT 1"); err != nil {
                       slog.Warn("advisory_lock heartbeat failed", "error", err)
                       // 不主动 cancel；让 caller 通过 ExecContext 失败感知
                   }
               }
           }
       }()
       return cancel
   }
   ```

   在 `acquireProjectLock` 成功后调用，在 `defer releaseProjectLock` 之前调用 `cancel()`。
```

**修改 §6 acquireProjectLock 代码块**：加 heartbeat 启动调用。
**修改 §测试 cases**（行 906 附近）：增 case "TCP idle 60s 不丢锁"。

### 3.3 W3 · Vocab 实施层

> W3 派单时机：W1 (`feat/v1.1-fix.adr-vocab`) commit + push 完成后启动。W3 worktree 在 acquire 时拉取最新 ADR-0004 内容。

#### B-VocabImpl-1 · vocab_validator 加 SHACL domain/range + cardinality + no_self_loop

**新增 `pkg/graph/neo4j/vocab_constraint.go`**（约 200-300 行）：
- 在 init 时 parse `docs/adr/0004-vocabulary-domain-range.yaml`（go:embed 嵌入 + 单测时 parse）
- 内部缓存 `map[EdgeType]struct{ sources []NodeType; targets []NodeType; cardinality string }`
- 函数 `ValidateEdgeWithEndpoints(edge irv1.Edge, src, dst irv1.NodeType) error`：依次检查
  1. edge type 在白名单
  2. src ∈ edge.sources，dst ∈ edge.targets
  3. cardinality 后缀 `-to-one` 时检查 source 出度（writer 调用时维护）
  4. cardinality 前缀 `one-to-` 时检查 target 入度
  5. strong edges 不能自环（`src.id != dst.id`）

**修改 `pkg/graph/neo4j/writer.go`**：
- 在 batch write 前 prebuild `nodeID -> NodeType` map（O(N) 一次）
- 每条 edge 写入前调 `ValidateEdgeWithEndpoints(edge, sourceType, targetType)`
- 任何 fail → 整 batch 回滚 + slog.Error 详细信息

**保留** `ValidateEdgeType(EdgeType)` 兼容旧调用，但内部标 `// Deprecated: use ValidateEdgeWithEndpoints` + 在 v1.2 删除。

#### B-VocabImpl-2 · migrate OOM → 分批 Cypher

**修改 `scripts/migrate_v1.1_vocab.go:233-249 rewriteRelation`**：

```go
const rewriteBatchSize = 5000

func rewriteRelation(ctx context.Context, c *neo4j.Client, projectID, fromType, toType string) (int64, error) {
    var totalUpdated int64
    for {
        updated, err := rewriteOneBatch(ctx, c, projectID, fromType, toType, rewriteBatchSize)
        if err != nil {
            return totalUpdated, err
        }
        totalUpdated += updated
        if updated == 0 {
            break
        }
        slog.Info("migrate batch done", "from", fromType, "to", toType, "batch_updated", updated, "total", totalUpdated)
    }
    return totalUpdated, nil
}

func rewriteOneBatch(ctx context.Context, c *neo4j.Client, projectID, fromType, toType string, batchSize int) (int64, error) {
    // ... 在 Cypher 里加 WITH source, r, target LIMIT $batchSize
    query := fmt.Sprintf(`
        MATCH (source)-[r:%s]->(target)%s
        WITH source, r, target LIMIT $batchSize
        CREATE (source)-[next:%s]->(target)
        SET next = properties(r)
        DELETE r
        RETURN count(next) AS updated
    `, fromType, whereClause, toType)
    // ... 余下与原版一致
}
```

#### B-VocabImpl-3 · migrate atomicity 改进（pre-flight + 结构化日志 + 回滚提示）

**修改 `executeRewrite`**：
- 启动前调用新增 `preflightCheck(ctx, c, mapping)`：
  - Neo4j health（`RETURN 1`）
  - 每个 mapping key/value 合法（`relTypeName regex`）
  - 预估每个 fromType 的总数（`MATCH ()-[r:fromType]->() RETURN count(r)`）
  - 输出预估总影响 + 询问用户确认（如非 dry-run）
- 每批次完成后写结构化日志到 `--report` 指向的文件（JSON Lines 格式）
- 失败时输出建议回滚 Cypher：
  ```cypher
  // To rollback already-migrated: re-run with reversed mapping
  // --rewrite CFG_TRUE=CFG_TRUE_BRANCH (reverse direction)
  ```

#### B-VocabImpl-4 · writer.go `nodeTypeToLabel` 一致性

**修改 `pkg/graph/neo4j/writer.go:677-718`**：

```go
func nodeTypeToLabel(nodeType irv1.NodeType) (string, error) {
    switch nodeType {
    // ... 17 个 case 不变 ...
    default:
        return "", fmt.Errorf("NodeType %s has no Neo4j label mapping", nodeType.String())
    }
}
```

**writer.go 所有调用处**（行 113 / 401）改为：
```go
label, err := nodeTypeToLabel(node.GetType())
if err != nil {
    return fmt.Errorf("writer: %w", err)
}
```

> 长期优化（不在本 task）：把 `nodeTypeToLabel` 改成 CamelCase 动态转换；进 backlog。

### 3.4 W4 · Agent + Eval 实施层

#### B-Agent-1 · SectionGraphFirst 段位置 + 测试断言

**修改 `pkg/agent/system_prompt.go:58-65 sections list`**：

```diff
 b.sections = []promptSection{
     {Name: SectionIdentity, Compute: buildIdentitySection, Cacheable: true},
     {Name: SectionWorkflow, Compute: buildWorkflowSection, Cacheable: true},
+    {Name: SectionGraphFirst, Compute: buildGraphFirstSection, Cacheable: true},
     {Name: SectionToolUsage, Compute: buildToolUsageSection, Cacheable: true},
     {Name: SectionOutputFormat, Compute: buildOutputFormatSection, Cacheable: true},
     {Name: SectionSafety, Compute: buildSafetySection, Cacheable: true},
-    {Name: SectionGraphFirst, Compute: buildGraphFirstSection, Cacheable: true},
 }
```

**修改 `pkg/agent/system_prompt_test.go:134 TestSystemPromptBuilder_GraphFirstSectionOrder`**：

```go
// 断言 workflow < graph_first < tool_usage
workflowIdx := indexOfSection(sections, SectionWorkflow)
graphIdx := indexOfSection(sections, SectionGraphFirst)
toolUsageIdx := indexOfSection(sections, SectionToolUsage)
assert.Greater(t, graphIdx, workflowIdx, "graph_first should come after workflow")
assert.Less(t, graphIdx, toolUsageIdx, "graph_first should come before tool_usage")
```

#### B-Eval-1 · `compare.py` `diff_ratio` None 兼容

**修改 `scripts/agent-eval/compare.py:147-151`**：

```python
def diff_ratio(base: float | None, feat: float | None) -> str:
    if base is None or feat is None:
        return "N/A"
    if base == 0:
        return "N/A"
    delta = ((feat - base) / base) * 100.0
    return f"{delta:+.2f}%"
```

**加单测**（新文件 `scripts/agent-eval/test/test_compare.py`）：覆盖 (None, None) / (None, 1.0) / (0, 0) / (1, 1.5) 四种 case。

#### B-Eval-2 · `run.sh` 错误信息 `>&2`

**修改 `scripts/agent-eval/run.sh` run_once 内所有错误 echo**（行 398/403/417/421/427/437/449）：

```diff
-      echo "token 准备失败"
+      echo "token 准备失败" >&2
-      echo "fixture ${fixture_id} 未配置 project_id..."
+      echo "fixture ${fixture_id} 未配置 project_id..." >&2
# ... 类似改其余 ...
```

仅 `run_path="${RUNS_DIR}/...json"` 那行保留 stdout（由 caller 命令替换捕获）。

### 3.5 W5 · Perf 文档层

#### B-Perf-1 · 0002 k6 demo payload 补字段

**修改 `docs/engineering/perf/0002-api-loadtest.md` L250-255**（demo `project-crud.k6.js` create payload）：

```diff
 const payload = JSON.stringify({
   name:        `perf-${randomString(8)}`,
   description: 'k6 generated',
+  visibility:  'private',       // dto required
+  source_type: 'zip_upload',    // dto required
   language:    'go',
 });
```

文档同步说明 "**create endpoint 必填字段：`name / visibility / source_type / language`**（参考 `pkg/api/project/dto.go:7-14` `CreateProjectRequest`）"。

#### B-Perf-2 · 0005 metrics catalog 加 task ref 列 + 精核新增数字

**修改 `docs/engineering/perf/0005-metrics-catalog.md` §4**：

1. catalog 表头加列 **"任务关联 (Task Ref)"**
2. 每个标"新增"的指标：补 task ref（如 `T12-P0.2-fingerprint` / `T15-P0.1-vocab` / `T18-P0.3-agent`）
3. 无 task ref 承接的指标：标"v1.2 规划"或直接剔除
4. 顶部"概览"小节给出 **v1.1 新增指标真实数**（精核后填写：13 / 16 / 其它）+ 与 task 的对应关系图

**配套**：在 v1.1 实施 sprint 的具体子任务 `01-requirements.md` 里也得列出"需新增 N 个指标到 `pkg/metrics/`"作为 deliverable（这一步在实施 sprint 启动 task 处理，不在本 fix task 处理）。

#### B-Perf-3 · 0005 graph metrics 去掉 project_id label

**修改 `docs/engineering/perf/0005-metrics-catalog.md` §4.4 + L95-96**：

- L95-96 段保持"禁用 project_id 全量 label"立场
- §4.4 `codescalpel_graph_nodes_total` / `_edges_total` **去掉 project_id label**，仅保留 `label` / `edge_kind`
- 配套写一段"**何时仍需 project_id 级数据**" → 走 `benchmark_runs` 表（Postgres）+ `pgsql_query_duration_seconds` 等已有日志/trace 渠道
- changelog 加 v1.1 决策记录

#### B-Perf-4 · 0001 E2E + Storage 标 v1.2 推迟

**修改 `docs/engineering/perf/0001-perf-benchmark-overview.md` §1.5 / §1.6**：

- §1.5 / §1.6 头部加大字标 "**⛔ v1.1 暂不落地，推迟至 v1.2**"
- 触发矩阵表里两类标 ❌
- 顶部"v1.1 范围"小节明确：P0.4b 仅 cover **API loadtest + Worker throughput + Neo4j query + metrics catalog** 4 项

#### B-Perf-5 · 0002 SLO baseline 流程加固

**修改 `docs/engineering/perf/0002-api-loadtest.md` §5.1 + §6**：

- §5.1 表头加 ⚠️ "**目标 SLO，PR-gate 实际阈值见 §6 流程 step 5 收完 baseline 后**"
- §6 加新 step：
  ```markdown
  > **门禁规则**：baseline 采集流程未完成（即未跑 3 轮 main 分支 baseline 入库）时，
  > **k6 thresholds 仅作 observability，不卡 PR**（CI 跑 `--no-fail-on-fail-fail-thresholds` 模式）。
  > baseline 入库后才切换到 fail-on-regression 模式。
  ```
- 同步 0004 §3 加同一类型说明

---

## 4. 验证方案（构建 + 单测 + 实测）

### 4.1 全局编译/测试 gate

```bash
cd /home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel
GOCACHE=/tmp/go-build-cache go build ./...
GOCACHE=/tmp/go-build-cache go test ./pkg/graph/neo4j/... ./pkg/agent/...
python3 -m pytest scripts/agent-eval/test/test_compare.py  # 新加
bash scripts/agent-eval/test/smoke-test.sh                # 已有
```

### 4.2 ADR 改动验证

- B-ADR-1：手工核 32 条边 cardinality（脚本 + verification.md 表）
- B-ADR-2：写 SQL 验证 `last_seen_at < $1` query plan 走索引
- B-ADR-3：单测模拟 idle 60s 不丢锁（mock TCP 或 `sleep 60` 然后再 query）

### 4.3 Vocab impl 实测

- B-VocabImpl-1：单测 32 条边正反 case；写一段不合法 source/target 必然 reject
- B-VocabImpl-2：跑 testcontainer Neo4j 注入 10k+ 边 → `migrate --rewrite` → 观察内存稳定 + 实际批次日志
- B-VocabImpl-3：中途 kill 进程 → 重启 dry-run → 看 progress 日志能否完整恢复迁移
- B-VocabImpl-4：单测 NodeType_UNSPECIFIED 进 writer.go 必须 error

### 4.4 Agent + Eval 实测

- B-Agent-1：跑改后的 test → 断言通过
- B-Eval-1：单测 4 个 case
- B-Eval-2：跑 smoke-test 注入 token 失败 → 终端能看见 error，run_path 不被污染

### 4.5 Perf 文档验证

- B-Perf-1：`k6 run --no-thresholds project-crud.k6.js` 至少 create 200/201 一次
- B-Perf-2/3/4/5：文档自审 + git diff 走查

详细执行命令进 [04-verification.md](./04-verification.md)。

---

## 5. 合并策略

- 全部 5 worktree 完成 + 各自 `04-verification` 自测通过后，由 Claude 在主仓库 `--no-ff` 合并
- 顺序：W1 → W2 → W5 → W4 → W3（W3 最后是因为依赖 W1 的 ADR）
- 每次 merge commit 用 task-id `202605252300-v1.1-p0-blocker-fix`
- 全部合完后跑全局编译/测试 + 跑一次 agy/codex 复审小段（仅 ADR-0004 / 0005 + vocab_validator）确认 blocker 消除

---

## 6. 时间预算（再算一次）

| worktree | 估时 | 派单 |
|---|---|---|
| W1 (ADR-0004 修) | 0.5 d | Claude |
| W2 (ADR-0005 修 ×2) | 0.5 d | Claude |
| W5 (Perf 文档 ×5) | 1 d | Claude |
| W4 (Agent + Eval ×3) | 0.5 d | Codex |
| W3 (Vocab impl ×4，依赖 W1) | 1-1.5 d | Codex |

**理想并行**：W1+W2+W4+W5 同时启动（0.5-1 天后 W1/W2/W4 全完），随后 W3 启动（1-1.5 天），W5 边干边合 → **总周期 1.5-2 个工作日**。
