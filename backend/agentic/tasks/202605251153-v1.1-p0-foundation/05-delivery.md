# 05-交付总结与闭环：v1.1 P0 基础设施（设计阶段）

> task-id：202605251153-v1.1-p0-foundation
> 交付状态：**设计阶段已闭环**（v1.1 ship 是接下来 12-16 周的实施 sprint）
> 完成日期：2026-05-25

---

## 任务目标

把 v1.1 P0 四条主线（词表 canonical / Worker 增量 / Agent graph-first / Benchmark 体系）从对比报告的"借鉴清单"层落到"可执行的设计 + 实施代码"层，作为 v1.1 实施 sprint 启动的对齐文档。

---

## 变更范围

### 落盘 / 待 merge 的内容

**主 worktree（main 分支）**：
- 新增 `docs/research/` 5 篇调研报告（CodeGraph + Understand-Anything + 对比 + v1.1 指导书 + Ontology）
- 新增 `agentic/tasks/202605251153-v1.1-p0-foundation/` 5 份 task 文档（本 task）

**6 个并行 feat 分支**（按依赖与并行性命名）：

| 分支 | 核心改动 | Files / Lines |
|---|---|---|
| `feat/v1.1-p0.1-vocab-design` | 词表 4 份 ADR（vocab + evolution + matrix + SHACL）| 4 文件 / 1192 行 |
| `feat/v1.1-p0.1-vocab-impl` | Neo4j vocab validator + writer fail-fast + 短名兼容映射 + 迁移脚本 + 单测 | 5 文件 / ~460 行 |
| `feat/v1.1-p0.2-incremental-design` | Worker 增量 ADR-0005 + SQL migration + 接入设计 | 3 文件 / 1477 行 |
| `feat/v1.1-p0.3-graph-first-prompt` | Agent graph-first prompt + SystemPromptBuilder 段 + 测试 | 3 文件 / ~270 行 |
| `feat/v1.1-p0.4a-agent-eval-harness` | Agent eval harness（fixtures + run.sh + compare.py + smoke）| 5 文件 / ~1035 行 |
| `feat/v1.1-p0.4b-perf-benchmark-design` | 性能压测体系 5 份文档（overview + API + worker + neo4j + metrics）| 5 文件 / 2054 行 |

**总计**：约 7800 行（设计 ADR + 实施代码 + 测试 + 压测体系 + 指标规范）

---

## 关键发现 / 决策

1. **CS 已有 proto NodeType / EdgeType canonical enum**（codex r1 关键发现），v1.1 不造平行 Go enum，只加 Neo4j validation 层
2. **现有 WriteIRIncremental 会删全项目边**（codex r1 关键发现），v1.1 不做 PARTIAL_UPDATE 推 v1.2
3. **Go interface synthesizer 已存在**（codex r1 发现 `extractImplements`），v1.1 不重做，只加 provenance 字段
4. **CFG_TRUE 短名 vs CFG_TRUE_BRANCH 长名冲突**（codex r2 关键发现），ADR-0001 方案 A 保留兼容映射 + ADR-0002 防扩散
5. **Benchmark 体系必须升 P0**（codex 反复强调），没 eval 任何 prompt/MCP 改进都说不清
6. **用户重点强调 benchmark 扩展到性能压测领域**，C3 单独立项 5 份文档 2054 行
7. **Ontology 调研发现 v1.1 P0.1 实质是把图谱推进到 Lightweight Ontology**，仅增加 ~1 周成本（YAML schema + Go generator + SHACL-style domain/range）

---

## 验证结论

| 项 | 状态 |
|---|---|
| 4 份调研报告 + v1.1 指导书 | ✅ Codex 两轮 Approve with notes |
| 6 个 worktree 落盘 | ✅ 全部完成 |
| X1 代码 build/test | ✅ codex 自跑通过 |
| X2 代码 build/test | ✅ 修复 embed import 后通过 |
| X3 smoke test | ✅ codex 自跑通过 |
| C1 / C2 / C3 设计完整 | ✅ 行数 + 章节齐全 + 锚定到 CS 真实代码 |

---

## 闭环结论

**本 task 是设计阶段闭环**，6 个 feat 分支已合并到 main。

**接下来不在本 task 范围**：
- v1.1 实施 sprint（12-16 周）—— 按 v1.1 指导书 §14 团队分工 4-5 个后端 + 1-2 前端并行
- v1.1 三段式 gate 验收（MVP / P1 / Optional）
- v1.1 ship 后的 retrospective

---

## Git 合并纪录

| 提交 | 类型 | task-id |
|---|---|---|
| docs/research/ + agentic/tasks/ | docs | 202605251153-v1.1-p0-foundation |
| feat/v1.1-p0.1-vocab-design merge | docs(adr) | 同上 |
| feat/v1.1-p0.1-vocab-impl merge | feat(neo4j) | 同上 |
| feat/v1.1-p0.2-incremental-design merge | docs(adr) | 同上 |
| feat/v1.1-p0.3-graph-first-prompt merge | feat(agent) | 同上 |
| feat/v1.1-p0.4a-agent-eval-harness merge | feat(eval) | 同上 |
| feat/v1.1-p0.4b-perf-benchmark-design merge | docs(perf) | 同上 |

每次 merge 都用 `--no-ff` 保留并行结构。

---

## 下一步

1. ✅ 本 task 闭环
2. ⏳ 启动 `agentic/tasks/<task-id>-v1.1-kickoff/` 走完整 5 份文档流程（v1.1 实施 sprint）
3. ⏳ 按 v1.1 指导书 §14 团队分工领单
4. ⏳ Week 1 启动 P0.1 / P0.2 / P0.3 / P0.4 四条主线并行实施
