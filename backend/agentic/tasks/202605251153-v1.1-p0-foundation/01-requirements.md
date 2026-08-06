# 01-需求分析：v1.1 P0 基础设施

> task-id：202605251153-v1.1-p0-foundation
> 级别：P（涉及 DB schema + 公共接口 + 词表 canonical + Agent 系统 prompt 多处生产级变更）
> 启动日期：2026-05-25

---

## 背景

Code Scalpel v1.0 已稳定运行，但底层有 4 处产品级技术债：

1. Neo4j 边类型 free-form string（writer 把未识别 enum silent fallback 为 `RELATED`）
2. Worker 每次全量重跑（同项目零变化也跑 30 min）
3. Code Agent 反复 grep + read 源码（图谱已 ready 却没用）
4. 任何 retrieval / prompt / MCP 改进无数据撑腰

v1.1 P0 是补这 4 处地基的版本，**不加新功能**。

详细背景见 `docs/research/v1.1-rd-guidance.md` §0 一页摘要，以及对比报告 `docs/research/reference-comparison-and-takeaways.md`。

---

## 目标

v1.1 MVP 4 条 P0 主线（必须全部满足才能 ship）：

- **P0.1**：proto 词表升 canonical + Neo4j label/relation 白名单 validation + 消灭 silent fallback
- **P0.2**：Worker 增量基线（fingerprint 文件级 SHA-256 + 项目级 advisory lock + analysis_runs 状态机 + CAS 防覆盖）
- **P0.3**：Agent graph-first system prompt（graph-first 而非 graph-only，保留 file 工具逃生口）
- **P0.4**：最小 eval/benchmark harness（agent A/B + 性能压测体系，验收门）

---

## 非目标（明确不在 v1.1）

- ❌ PARTIAL_UPDATE + file-scoped patch writer（推 v1.2）
- ❌ SpringDI / Event / React synthesizer（推 v1.2，需 P1.4 + benchmark 数据撑腰）
- ❌ `affected` API 给 CI 用（推 v1.2，依赖更精确 test ownership）
- ❌ 多 graph kind 统一 schema（推 v1.2）

---

## 输入

- 5 篇调研报告（`docs/research/`）：CodeGraph + Understand-Anything + 对比 + v1.1 指导书 + Ontology
- proto/ir/v1/analysis.proto（已有 18 NodeType + 32 EdgeType canonical 真理源）
- 现有 Neo4j writer / Agent system prompt / Worker pipeline

## 输出（v1.1 P0 范围）

按 6 个并行子任务交付（详见 03-design.md）：

| 子任务 | 输出 |
|---|---|
| C1（P0.1 设计）| docs/adr/0001-0004 词表 4 份 ADR |
| C2（P0.2 设计）| docs/adr/0005-incremental-analysis.md + SQL migration + 接入设计 |
| C3（P0.4b 设计）| docs/engineering/perf/0001-0005 性能压测体系 5 份文档 |
| X1（P0.1 实施）| pkg/graph/neo4j/{vocab_validator,edge_naming}.go + writer 修改 + 单测 + 迁移脚本 |
| X2（P0.3 实施）| pkg/agent/prompts/graph_first.md + SystemPromptBuilder 接入 + 单测 |
| X3（P0.4a 实施）| scripts/agent-eval/ 全套（fixtures + run.sh + compare.py + smoke）|

---

## 影响范围

- **DB schema**（高风险，P 级）：新建 `project_file_fingerprints` + `analysis_runs` 表 + `projects` 加 2 列
- **公共接口**（高风险）：Neo4j writer 不再 silent fallback，未知 enum 直接 error
- **Agent 系统 prompt**（中风险）：所有 agent 类型加 graph-first 段
- **配置**（中风险）：v1.1 引入 `IncrementalEnabled` feature flag
- **代码量**：约 7800 行新增（设计文档 + 实施代码 + 测试 + 压测体系）

---

## 约束

- 新加坡中文落盘所有文档
- 6 个子任务全部走独立 worktree（已创建 `../feat/v1.1-*` 6 个）
- 不修改 proto/ir/v1/analysis.proto enum 本身（v1.1 不扩词表）
- 不破坏现有 `WriteIRIncremental` 全量路径（v1.1 仍走它）
- 不引入 OWL/Stardog 重武装本体（吸收 ontology 调研建议）

## 风险

详见 03-design.md 每个 P0 项目的"风险与降级"段，以及 v1.1 指导书 §13（v1.2+ 推延项）。

## 验收

详见 04-verification.md。核心：

- 三段式 gate（MVP / P1 / Optional）
- MVP gate 含词表 100% 白名单、Worker UpdateSkip < 5 秒、Agent prompt 含 graph-first 段、benchmark harness 3 fixture × 3 问题跑通
