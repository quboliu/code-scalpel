# 现状分析：M0 七个收口点的实证状态

> 基础事实底座见 v2 概设任务的勘察（`agentic/tasks/202606110139-v2-overall-design/02-current-state.md`）。本文件记录 M0 立项时对每个收口点的直接取证，其中两条推翻了勘察结论。

## S1 planner 旧路径（确认存在，最大代码改动）

- `pkg/agent/planner.go` 存在；`loop.go:920` `runPlannerBased` 作为 native loop 的 fallback。
- 涉及文件：engine.go（planner 字段）、loop.go、types.go、context_manager.go、provider_registry.go 及对应测试，共 9 个文件含 Planner 引用。

## S2 drawchat strangler（⚠️ 勘察结论被证伪：已收口）

- `service.go:170-183`：`Run()` 无条件 `s.runUnified(...)`；`:172` 注释明确「旧 provider.Complete 单发路（含 splitSourceAndProse 解析）已删」。
- 真正残留：`:52-59` 的 engine 字段 doc 注释仍写「否则回落旧单发 Complete 路径（strangler）」——**陈旧注释**，勘察 subagent 即被此误导。
- M0 范围缩小为：改写陈旧注释 + grep 确认无单发残留调用。

## S3 Unified QA 开关（确认存在）

- `internal/config/config.go:53`：`UnifiedQAEnabled` 默认 false；compose `:169` 注入。
- 分支点：`pkg/api/graph/handler.go:385` `if h.service.unifiedQAActive()`，else 走旧 text-to-Cypher QA 路径；`unified_qa.go:42` `SetUnifiedQARunner(..., enabled)`。
- 收口前提：确认 unified 路径覆盖旧路径全部对外行为（对等才 cutover）。

## S4 visibility 词表残留（确认存在，且含一个真 bug）

- 实际查询已基本迁到 public-only，残留三类：
  1. 注释仍写 `IN ('public','system')`：`market/service.go:72,84,181,340-343`；
  2. **真 bug**：`listPublicDiagramParadigms` 的 `Where("visibility IN ?", [Public, Public])`——重复字面量，疑为机械替换 System→Public 所致；
  3. 测试 DDL `default 'system'`：market/service_test.go、diagramparadigm/service_test.go、drawchat/paradigm_inject_test.go、agent/engine_recovery_test.go 共 5 处。
- `internal/bootstrap/migrate_visibility_collapse.go` 为数据迁移记录，保留（历史迁移脚本不删）。

## S5 advisor 命名残留（确认存在，最大改动面积）

- 后端 24 个 Go 文件含 advisor/Advisor：`pkg/api/advisor/`（整包）、`pkg/agent/advisor.go`（AdvisorEngine + `codyHeadToAdvisor` DTO 适配）、`internal/models/advisor.go`（表已 drop 的结构体残留）、`router.go:25,526,941-943`（含 rate limiter key `advisor_public`）。
- 前端 9 个文件：`useAdvisorStore.ts`、`components/advisor/`、API 路径 `/advisor/*`。

## S6 markdown 模板双目录（⚠️ 勘察结论被证伪：非技术债，剔除）

- `diff -rq` 证实同名文件**内容全部不同**：`markdown/` 为骨架（framework），`markdown_examples/` 为示例文章。
- `migrate_markdown_templates.go:14-15,46-47`：二者**按设计配对入库**（每主题 1 篇 document = framework + example）。
- 处置：从 M0 剔除；概设 §2.2 处置总表对应行更正。

## S7 space-backfill（确认挂账，量已查明）

- live DB 实测：`project_space_revisions` 中 `blob_id IS NULL AND content_text != ''` 共 **39 行**。
- `cmd/worker/main.go:64-65,269-314`：`space-backfill` 模式与 `runSpaceBackfillWorker` 存在。
- 处置：主栈跑一次 backfill 清零（SQL 证据）→ 删除该模式代码。

## 教训登记

勘察（静态读码）对 S2/S6 两条均给出错误结论，根因分别是陈旧注释误导与「同名即重复」的臆断——再次印证「probe 系统性高估，下结论前必须上到对应证据档」。
