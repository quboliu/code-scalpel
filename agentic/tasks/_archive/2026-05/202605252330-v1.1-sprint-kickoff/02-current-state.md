# 02-现状分析：v1.1 sprint 启动前的 main 现状

> task-id：202605252330-v1.1-sprint-kickoff
> 主仓 HEAD：`f3aa9fe`
> 截止时间：2026-05-25 23:30

---

## 1. v1.1 设计层（design 全完）

| 区域 | 文档 | 状态 |
|---|---|---|
| 词表 canonical | `docs/adr/0001-vocabulary.md`（320 行）| ✅ |
| 演进规范 | `docs/adr/0002-vocabulary-evolution.md`（274 行）| ✅ |
| 跨语言矩阵 | `docs/adr/0003-vocabulary-coverage-matrix.md`（225 行）| ✅（v1.1 sprint 内会渐进填充实际 analyzer 数据）|
| SHACL domain/range | `docs/adr/0004-vocabulary-domain-range.yaml`（v1.1.0，含 r3 fix 后的 source_out_degree_strict_one）| ✅ |
| 增量分析 | `docs/adr/0005-incremental-analysis.md`（v0.2.0，含 §4.6 TCP keepalive）| ✅ |
| Perf 体系 | `docs/engineering/perf/0001-0005-*.md` 5 份 | ✅（含 0005 §4.0 v1.1 新增指标任务归属表）|
| v1.1 指导书 | `docs/research/v1.1-rd-guidance.md` | ✅（codex r1+r2 Approve with notes）|

## 2. v1.1 实施层（部分已落地）

| 实施区域 | 文件 | 当前进度 |
|---|---|---|
| Neo4j SHACL validator | `pkg/graph/neo4j/vocab_constraint.go` + `_test.go` | ✅ 落盘 + 单测；尚未接入完整写入路径（W1 任务）|
| Neo4j writer 集成 | `pkg/graph/neo4j/writer.go` | ✅ 调 ValidateEdgeWithEndpoints；ValidateBatchOutDegree 已加但尚未充分压测 |
| Vocab 迁移脚本 | `scripts/migrate_v1.1_vocab.go` | ✅ 分批 5000 + preflight + JSON report + rollback hint；尚未对真实生产数据跑过 |
| Fingerprint schema | `internal/database/migrations/v1.1_fingerprints.sql` | ✅ analysis_runs + project_file_fingerprints + 复合索引；尚未挂上 GORM model |
| Worker 增量接入 | `pkg/worker/worker.go` + `pkg/worker/incremental_design.md`（路线书 240 行）| ⏳ 接入未开始（W1 P0.2 任务）|
| Agent graph-first prompt | `pkg/agent/prompts/graph_first.md` + `system_prompt.go` | ✅ 段已注入并就 Workflow ↔ ToolUsage 之间，order test 通过 |
| Agent eval harness | `scripts/agent-eval/*` + `test/test_compare.py` | ✅ harness 完整；fixture 真跑未做（mock smoke passed）|
| Perf metrics 18 项新增 | `pkg/metrics/*` | ⏳ 尚未落 `pkg/metrics`（仅文档定义）|
| K6 demo | `scripts/perf/api/project-crud.k6.js`（在 0002 ADR 内）| ⏳ 真跑未做（payload 已修） |
| MCP server-instructions playbook | `pkg/mcp/server.go` initialize response | ⏳ P1.1 范围（W5）|

## 3. 双家 r3+r4 review 信号

| 轮次 | Codex | Agy | 结论 |
|---|---|---|---|
| r3 | Needs revision before kickoff（3 blocker）| Needs revision before kickoff（14 blocker，0 幻觉）| 综合 14 blocker 修复 |
| r4 | PASS with minor notes（14/14 ✅）| PASS（15/15 ✅）| **kickoff 信号已得** |

完整 review 证据：
- `agentic/tasks/202605252300-v1.1-p0-blocker-fix/appendix/`（r3 4 段 + r4 2 段 log + 6 个 prompt）

## 4. 与 v1.0 兼容性

- proto enum 未改 → 现有 IR 数据不变
- Worker `executeJob` 未改 → 现有 generation 流程不变（P0.2 通过 feature flag `IncrementalEnabled` 灰度）
- Neo4j 词表 SHACL 校验仅新增 reject 路径（合法 enum 依旧通过）
- Agent system_prompt 新增 SectionGraphFirst 段（旧段不动）
- MCP tool 接口未改（P1.1 仅在 initialize response 加 playbook）

## 5. 团队 / 角色现状

CS 是 incubator 项目，开发模式是 **单人主导 + AI 代理协作**：

| 角色 | 责任 |
|---|---|
| **Human (User)** | 范围决策 / kickoff approval / 关键架构选择 / 最终 ship 决定 |
| **Claude Code (Opus)** | 设计文档 / ADR / 架构变更 / 文档 review / 跨 worktree 编排 / 合并 |
| **Codex (gpt-5.3-codex-spark)** | 代码实现 / 单元测试 / 重构 / sandbox 内的实施型任务 |
| **Agy (antigravity-cli)** | 独立 review / 双家共识信号 / 找 codex 漏掉的硬伤 |

历史成绩：r3 阶段 Claude 3 worktree + Codex 2 worktree 并行，1.5-2 个工作日完成 14 blocker 修复 + r4 双家 PASS。

## 6. main HEAD 上的 commit 路径

```text
f3aa9fe docs(task): r4 双家复审 PASS 归档
3e6dc74 docs(task): v1.1 P0 blocker fix 闭环
302791c Merge feat/v1.1-fix.vocab-impl       ← W3 (Codex)
50d61e5 Merge feat/v1.1-fix.agent-eval       ← W4 (Codex)
ff05208 Merge feat/v1.1-fix.perf-docs        ← W5 (Claude)
54818df Merge feat/v1.1-fix.adr-incremental  ← W2 (Claude)
a0ac1a9 Merge feat/v1.1-fix.adr-vocab        ← W1 (Claude)
90919d8 fix(neo4j,vocab): W3 blockers
a674dea fix(perf): W5 blockers
ace8b60 fix(adr): ADR-0005 大仓 NOT IN 崩 + TCP idle 锁失效
4c0ce85 fix(agent,eval): W4 blockers
78b8612 fix(adr): ADR-0004 cardinality 前缀匹配 bug
c02141b docs(task): v1.1 P0 blocker fix design docs + r3 review appendix
38a7cb7 Merge feat/v1.1-p0.4b-perf-benchmark-design
c4be782 Merge feat/v1.1-p0.4a-agent-eval-harness
3775c11 Merge feat/v1.1-p0.3-graph-first-prompt
8eeeecf Merge feat/v1.1-p0.2-incremental-design
3a806a4 Merge feat/v1.1-p0.1-vocab-impl
42584de Merge feat/v1.1-p0.1-vocab-design
... (v1.0 历史 commits)
```

合计 v1.1 准备阶段引入了 ~9000 行设计 + 实施代码（设计 7800 + blocker fix ~1300）。
