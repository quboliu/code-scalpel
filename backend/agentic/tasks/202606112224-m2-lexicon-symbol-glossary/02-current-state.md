# 现状分析

## 当前实现位置

- `pkg/lexicon/types.go` 定义 `Candidate`、`NormalizedTerm`、`BuildResult`、`GraphReader`。
- `pkg/lexicon/extractor.go` 从图谱与 README 抽候选，并做项目边界过滤、路径规范化。
- `pkg/lexicon/normalizer.go` 做概念蒸馏，要求 category、usage 和 evidence 锚定。
- `pkg/lexicon/store.go` 写入 `lexicon_terms`，当前没有 `entry_kind`，替换逻辑按项目与版本全域删除。
- `pkg/lexicon/export.go` 导出 `lexicon.md/csv`，包含 Reconstruction Prompt。
- `pkg/artifact/handlers.go` 的 `LexiconHandler` 调用 engine build 后导出双形态。
- `pkg/api/artifact/service.go` 暴露 `/projects/:id/lexicon` 查询、facets 与导出信息。
- `web/app/src/app/(dashboard)/codesets/[id]/lexicon/page.tsx` 显示单表术语册。

## 关键路径

1. Artifact processor 执行 `LexiconHandler.Handle`。
2. Handler 调用 `LexiconEngine.Build`。
3. Engine 执行 `Extractor.Extract` → `Normalizer.Normalize` → `Store.UpsertTerms`。
4. Handler 从 store 读回所有词条，渲染 Markdown/CSV，写 Space，并登记 artifact meta。
5. API 从 `lexicon_terms` 和 `artifact_runs.artifact_meta` 读取术语与导出文件。

## 已知问题

- `lexicon_terms` 目前缺少 `entry_kind`，无法并存概念术语与符号册。
- 唯一键和 store upsert 冲突维度没有区分概念和符号。
- `Store.UpsertTerms` 会删除同项目非当前版本的所有词条，未来符号册会被概念重跑清掉。
- `LexiconHandler` 只导出 `lexicon.md/csv`，没有 `symbols.md/csv`。
- API 与前端没有 `entry_kind` 过滤或 tab。
- 当前 ADR 文件没有用户指定的 2026-06-12 修订记录段。

## 影响上下游

- 上游：图谱候选读取需要增加符号注解候选能力，沿用现有 evidence 与边界过滤。
- 下游：Space 产物增加两个文件，API export payload 需兼容旧 `markdown/csv` 字段。
- 前端：查询 key、下载按钮和表格列需要按 tab 分流。
