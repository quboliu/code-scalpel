# Code Scalpel v1.1 P0 · r4 复审（agy 独家二次验证）

## 任务定位

你（agy）在 2026-05-25 第三轮（r3）review 时分 4 段独立找出了 14 个 blocker，其中 7+ 个是
Codex 没指出的硬伤（包括 ADR-0004 cardinality 前缀匹配 bug / ADR-0005 大仓 PG 参数超限 /
TCP idle 锁失效 / project_id label cardinality 等）。

现在 main HEAD `3e6dc74`（2026-05-25 22:55）合并了 5 个 worktree 修复了全部 14 个 blocker。

**你的任务**：以你 r3 时的视角，验证你提的硬伤是否真的被消除，**而非**重新审视项目找新 blocker。

仓库根：`/home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel`

## 你只需要核验以下区域

### 你 r3 时提的硬伤（要确认已修）

**X1 段（4 项）**：
1. `pkg/graph/neo4j/vocab_constraint.go`（新文件）—— 看是否实现了 SHACL domain/range + ValidateEdgeWithEndpoints；你提"函数签名锁死无法扩展"的问题是否被新接口解决
2. `scripts/migrate_v1.1_vocab.go` rewriteRelation/rewriteOneBatch —— 你提的"单事务 OOM"是否真的分批了（5000）
3. 同上 executeRewrite/preflightCheck —— 你提的"中途失败无原子性"是否有 pre-flight + 结构化日志 + 回滚 hint
4. `pkg/graph/neo4j/writer.go` nodeTypeToLabel —— 你提的 nit "硬编码 switch 与 ValidateNodeType 漂移"，本次升 blocker 修后是否真的返回 (string, error)

**C1 段（1 项）**：
5. `docs/adr/0004-vocabulary-domain-range.yaml` §349 —— 你提的 cardinality_strict_one 逻辑错误（前缀匹配 bug），是否真的改为后缀 `-to-one`；规则名是否改对；覆盖 7 条边是否与 ADR 原影响清单一致

**C2 段（2 项）**：
6. `docs/adr/0005-incremental-analysis.md` §5.2 + `internal/database/migrations/v1.1_fingerprints.sql` —— 你提的"大仓 NOT IN 超 PG 参数上限"是否真的改为 last_seen_at < run.StartedAt + 复合索引
7. `docs/adr/0005-incremental-analysis.md` §4.6 + §4.3 —— 你提的"TCP idle 静默断连导致锁失效"是否真的加了 keepalives + heartbeat goroutine 60s SELECT 1

**X2+X3 段（3 项）**：
8. `pkg/agent/system_prompt.go` sections list + `_test.go` —— 你提的 SectionGraphFirst 段位置错（在末尾），是否移到 Workflow 与 ToolUsage 之间；测试断言是否同步改对
9. `scripts/agent-eval/compare.py` diff_ratio + `test/test_compare.py` —— 你提的 None TypeError 是否处理；6 case 单测
10. `scripts/agent-eval/run.sh` run_once —— 你提的 7 处错误 echo 是否都加 >&2

**C3 段（5 项）**：
11. `docs/engineering/perf/0002-api-loadtest.md` L260 demo payload —— 你提的"k6 demo create payload 缺 visibility + source_type"是否真的补齐
12. `docs/engineering/perf/0005-metrics-catalog.md` §4.0 —— 你提的"16 个新增指标无 task ref"是否有任务归属表
13. `docs/engineering/perf/0005-metrics-catalog.md` §4.4 + §3.4 —— 你提的"project_id label cardinality"是否真的去 label
14. `docs/engineering/perf/0001-perf-benchmark-overview.md` §1.5/1.6 + §2 —— 你提的"E2E + Storage 画饼"是否真标 v1.2 推迟
15. `docs/engineering/perf/0002-api-loadtest.md` §5.1 + §5.3 + §6 —— 你提的"无基线就 PR-gate 假阳性"是否加门禁前置条件

## 输出格式（精简）

```markdown
## Agy r4 复审 · v1.1 P0 blocker fix

### 整体结论
[PASS / PASS with minor notes / RESIDUAL BLOCKER]

### 14 项原 blocker 验证
| 我 r3 提的 blocker | 是否真消除 | 一句话 |
|---|---|---|
| B-ADR-1 cardinality 规则 | ✅/⚠️/❌ | |
| ...

### 残留风险（若有）
（仅列真的没消除的，或本次 fix 引入的新硬伤；不再找 r3 范围之外的新 issue）
```

## 约束

- **只看上表列出的文件 / 区域**
- **不找 r3 范围之外的新 blocker**
- 严格、不绕弯
- 输出长度控制在 60 行以内