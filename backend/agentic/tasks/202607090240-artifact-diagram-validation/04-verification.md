# 04 验证：artifact 图渲染校验门 + 回填

- Task ID: `202607090240-artifact-diagram-validation`
- 日期: 2026-07-09
- 验证执行人: 组长（Claude）独立复跑

## 一、门禁（组长复跑）

| 命令 | 结果 |
| --- | --- |
| `go build ./...` | 通过 |
| `go vet ./pkg/artifact/... ./cmd/cli/...` | 通过 |
| `go test ./pkg/artifact/...` | 通过（含 mermaid_validation_test.go / mermaid_backfill_test.go） |

## 二、Part A 根治（防未来坏图）

- 新增 `pkg/artifact/mermaid_validation.go` 的 `generateValidatedMermaid`：生成 → `normalizeMermaidSource` → `diagramsets.ValidateEngineSource` 校验 → 真实错则喂反馈修一次 → 再校验 → 仍失败 `fallbackValidatedMermaid`（确定性 `buildPackageGraphMermaid` → 校验；无边则最小合法占位 → 校验）。sidecar 不可达 fail-open 跳过（`llm_unvalidated`）。只 Publish 校验通过的 source，`Meta.diagram.validation_mode` 记 llm/llm_repaired/deterministic_fallback/placeholder/llm_unvalidated。
- `handlers.go` diagram handler 改调 `generateValidatedMermaid`（删旧单发 + 裸 normalize）。
- 加固 `normalizeMermaidSource`：剥掉源码中**所有**代码围栏标记 + `dedupeLeadingMermaidHeaders` 去重前导 `flowchart/graph` 头（治模式①围栏、模式②空→占位）。

## 三、Part B 回填（修历史 6 张脏数据，幂等、无 LLM）

- 新增 `pkg/artifact/mermaid_backfill.go` + `cmd/cli/admin.go`：`code-scalpel admin backfill-artifact-diagrams [--dry-run] [--json] [--skip-neo4j] [--timeout]`。
- 流程：列 `ai_generated` mermaid 图 → `ValidateEngineSource` 校验 → 失败先加固 `normalizeMermaidSource` 再校验（`salvaged`）→ 仍失败用 evidence + `buildPackageGraphMermaid` 确定性重画（`regenerated_deterministic`）→ 再不行 `MarkDiagramFailed` 置 `thumbnail_status=failed`（诚实暴露，不伪造）。
- `--dry-run` 可先预览计划变更；`UpdateDiagramSource` bump version 保留历史；幂等（已通过校验的跳过）。

## 四、遗留（组长部署后完成）

- 合并 + 重建 server 部署后：① 先 `admin backfill-artifact-diagrams --dry-run` 预览，再实跑修历史 6 张；② 复扫全量 mermaid 图 parse 成功率（整改前 6 失败 → 目标 0 静默坏图）；③ 触发一次真实 artifact 图生成，确认新图走门（Meta.validation_mode 有值）。本任务实施方未碰 docker。
