# 05-交付总结与闭环：14 项 blocker 修复

> task-id：202605252300-v1.1-p0-blocker-fix
> 状态：✅ **已闭环**
> 完成时间：2026-05-25
> 主仓库 HEAD：`302791c`

---

## 任务目标（回溯）

把 codex r3 + agy r3 双家 review 综合 14 个 blocker 集中修复，保证 v1.1 实施 sprint kickoff
时无任何已知 design-time blocker。

---

## 交付摘要

### 文档落盘
- ✅ [01-requirements.md](./01-requirements.md) 含目标 / 影响范围 / 验收门
- ✅ [02-current-state.md](./02-current-state.md) 含 14 项 blocker + claude verify 状态（12 全真 + 2 partial）
- ✅ [03-design.md](./03-design.md) 含修复细则 + 5 worktree 编排 + Claude/Codex 派单
- ✅ [04-verification.md](./04-verification.md) 含全局 gate 实测 + 各 blocker 逐项验收
- ✅ [05-delivery.md](./05-delivery.md)（本文档）
- ✅ [commands.md](./commands.md) 命令记录
- ✅ [appendix/](./appendix/) agy + codex r3 4 段 log + 4 段 prompt + r4 复审 log + prompt（12 文件证据留存）

### 代码改动汇总

| Worktree | 派单 | 文件 | 行 | 关键改动 |
|---|---|---|---|---|
| W1 `feat/v1.1-fix.adr-vocab` | Claude | docs/adr/0004 | +44/-8 | ADR-0004 cardinality 规则修正 + changelog |
| W2 `feat/v1.1-fix.adr-incremental` | Claude | docs/adr/0005 + migration SQL | +117/-9 | ADR-0005 §5.2 NOT IN→last_seen_at + §4.6 TCP keepalive/heartbeat |
| W3 `feat/v1.1-fix.vocab-impl` | Codex spark | pkg/graph/neo4j/* + scripts/migrate_v1.1_vocab.go | +994/-38 | vocab_constraint.go (SHACL) + writer 调用 + migrate 分批 + atomicity + label error |
| W4 `feat/v1.1-fix.agent-eval` | Codex spark | pkg/agent/* + scripts/agent-eval/* | +42/-23 | SectionGraphFirst 段位置 + diff_ratio None + run.sh stderr + 单测 |
| W5 `feat/v1.1-fix.perf-docs` | Claude | docs/engineering/perf/0001/0002/0005 | +79/-31 | k6 payload + SLO baseline 流程 + metrics task ref + 去 project_id label + E2E/Storage 推迟 v1.2 |

**总计**：14 blocker 全部修复，约 **1276 + 任务文档 1637 = ~2913 行**净增。

### 派单均衡（最终）

- **Claude 3 worktree (W1 / W2 / W5)**：ADR 文档 + perf 文档 + 综合编排
- **Codex spark 2 worktree (W3 / W4)**：Go/Python/bash 代码 + 测试

---

## 关键决策回顾

1. **cardinality 规则**：选择最小改动（仅修文本，不引入 target 入度新约束）—— 保留 v1.1 fix sprint
   纯修复定位，避免引入新设计议题
2. **embed YAML 副本**：codex 用 `pkg/graph/neo4j/embed/0004-vocabulary-domain-range.yaml` 镜像
   ADR SoT，因为 `//go:embed` 不支持 `../` —— 接受这一妥协，commit message + vocab_constraint.go
   头部注释明确"修 ADR 必须同步"，后续 v1.1 sprint 加 CI lint
2. **TCP keepalive + heartbeat 双层**：保留 DSN 级 + 应用级两层保护；DSN 是 OS 兜底，
   应用级 60s 心跳是关键护城（应用感知 + emit metric）
3. **NOT IN → last_seen_at 同时改函数签名**：从 `runID uuid.UUID` 到 `run *models.AnalysisRun`，
   一次到位，让 sprint 实施期不再调整接口
4. **project_id label 全面去除**：直接收口"v1.1 < 1000 项目可控"的例外开口；细粒度走
   Postgres `benchmark_runs` 表 + log/trace 渠道
5. **E2E + Storage 推迟 v1.2**：不在 v1.1 sprint 范围画饼

---

## 验证结论（验收门）

- ✅ 14 项 blocker 全部修复（含 ADR-0001 §1.1-1.5 列出的每项）
- ✅ `go build ./...` 通过
- ✅ `go test ./pkg/graph/neo4j/... ./pkg/agent/...` 通过（4 包）
- ✅ `go vet` 通过
- ✅ `pytest scripts/agent-eval/test/test_compare.py` 6/6 通过
- ✅ `bash scripts/agent-eval/test/smoke-test.sh` 通过
- ✅ 5 worktree 顺序 `--no-ff` 合并 main，0 个冲突
- ✅ ADR-0004 32 条边 cardinality 实测核对，新规则匹配原影响清单 100% 一致

详见 [04-verification.md](./04-verification.md)。

## r4 双家复审结果（kickoff bonus 信号）

合并 main 后又派了一次小段双家复审（**仅看 15 个修复点**，不重新找新 blocker），结果：

| Reviewer | 结论 | 复审核查项 | 残留 |
|---|---|---|---|
| Codex (gpt-5.3-codex-spark) r4 | ✅ **PASS with minor notes** | 14/14 blocker ✅ | 1 个表述差异（test/test_compare.py 真实路径前缀；不影响功能） |
| Agy (antigravity-cli 1.0.2) r4 | ✅ **PASS** | 15/15 验证点 ✅ | 无 |

双家独立 PASS，dual-review 共识达成。v1.1 实施 sprint kickoff 可以信心十足启动。

复审证据留 [appendix/codex-r4.log](./appendix/codex-r4.log) + [appendix/agy-r4.log](./appendix/agy-r4.log)。

---

## Git 记录（main 视角）

```text
302791c Merge feat/v1.1-fix.vocab-impl: SHACL validator + migrate 分批 + atomicity + label error
50d61e5 Merge feat/v1.1-fix.agent-eval: section order + diff_ratio None + run.sh stderr
ff05208 Merge feat/v1.1-fix.perf-docs: 5 perf doc blockers
54818df Merge feat/v1.1-fix.adr-incremental: ADR-0005 NOT IN + TCP keepalive
a0ac1a9 Merge feat/v1.1-fix.adr-vocab: ADR-0004 cardinality bug fix
90919d8 fix(neo4j,vocab): W3 blockers — SHACL validator, OOM 分批, atomicity, label error
a674dea fix(perf): W5 blockers — k6 payload, SLO baseline, metrics task ref, drop project_id, E2E/Storage 推迟
ace8b60 fix(adr): ADR-0005 大仓 NOT IN 崩 + TCP idle 锁失效
4c0ce85 fix(agent,eval): W4 blockers — SectionGraphFirst order, diff_ratio None, run.sh stderr
78b8612 fix(adr): ADR-0004 cardinality_strict_one 前缀匹配 bug
c02141b docs(task): v1.1 P0 blocker fix design docs + r3 review appendix
```

5 个 `Merge --no-ff` commits + 5 个 fix commits + 1 个 design docs commit = 11 个新 commit。

---

## 下一步（v1.1 实施 sprint kickoff）

| 项 | 说明 |
|---|---|
| ⏳ 启动 `agentic/tasks/<task-id>-v1.1-sprint-kickoff/` | 走完整 5 文档流程 |
| ⏳ W1 启动 P0.1（vocab）/ P0.2（fingerprint）/ P0.3（agent）/ P0.4（benchmark）四主线 | 按 v1.1 指导书 §14 团队分工 |
| ⏳（可选）派 codex + agy 小段复审 | 仅看 ADR-0004 / ADR-0005 / vocab_constraint.go / migrate / k6 demo，确认 blocker 真消除（双家信号）|
| ⏳ 清理 5 个 fix worktree | `git worktree remove ../feat/v1.1-fix.*` —— 任务文档已闭环，worktree 不再需要 |

---

## 历程亮点（人工反思）

- Agy r3 review 价值证明：
  - 第一次 agy r3 因 OAuth token 失效卡死（误以为是 socket hang，实际是凭证过期 + 非交互模式无法输入 code）
  - 用户重登录后，拆 4 段 prompt 派 agy，全部跑通，**14 个 blocker 0 幻觉**（claude verify 全核对）
  - 与 codex r3 对比：agy 在 codex 3 个 blocker 方向**全部加深定位**，并独立挖出 **7+ 个 codex 没指出的硬伤**（cardinality 规则 bug / PG 参数超限 / TCP idle 锁失效等）
  - dual-review 在本任务效果显著（agy 是主要价值来源）
- Worktree 并行执行收效：
  - 5 worktree（Claude 3 + Codex 2）从 `c02141b` 出发，**零合并冲突** —— 因为每个 worktree scope 严格隔离
  - W3 base 选 `feat/v1.1-fix.adr-vocab` 让 codex 直接读到 W1 修后的 ADR-0004，避免后置 rebase
- Codex spark sandbox 限制：
  - codex 在两个 worktree (W3, W4) 都没法 commit（`.git/worktrees/.../index.lock` 不可写）
  - Claude 替它跑 `git add + git commit`，commit message 注明 "代码由 codex spark 派写, Claude 验证后 commit"
  - 这一限制对最终交付无影响，但 v1.1 sprint 派 codex 时要预留这一手 workflow
