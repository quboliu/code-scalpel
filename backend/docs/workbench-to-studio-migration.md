# Workbench 到 Studio 命名迁移表

> 状态：2026-07-08 冻结。
> 依据：ADR 0032《Studio 产品语言与 Workbench 历史命名冻结》。
> 规则：`Workbench` 只保留为 legacy alias / 历史代码命名；新增端点、DTO、seed、prompt、文档不得把它当正式领域名。

## 1. 当前策略

- **先冻结新增面**：`scripts/check-workbench-naming.sh` 读取 `scripts/workbench-naming-allowlist.txt`，现有命中可通过，新增未登记命中会失败。
- **再按类别迁移**：公开路径、历史 metadata、seed prompt、测试脚本需要不同窗口，不做一次性全量替换。
- **历史记录不回写伪历史**：ADR、onboarding、research、面试材料可保留旧词，但不得被新方案引用为目标态。

## 2. 分类迁移表

| 分类 | 当前命中 | Canonical 目标 | 是否公开 | OpenAPI | 兼容策略 | 删除 / 收敛窗口 |
| --- | --- | --- | --- | --- | --- | --- |
| `legacy_route_alias` | `/workbench`、`/workbench/*` 文档说明 | `/studio` | 是，前端路由 | 否 | 前端继续 redirect 到 `/studio`；文档必须标注 legacy alias | TODO-004 先补浏览器验证；连续两个发布窗口无旧入口依赖后再评估删除 |
| `legacy_doc_history` | ADR 0008 / 0011 / 0015、`docs/onboarding/*`、`docs/research/*`、`docs/面试专区/*` | Studio / Document creation / Diagram Canvas | 否，历史文档 | 否 | 保留历史语境；新增活文档不得引用这些旧词作为目标态 | 不强制删除；必要时加 historical 注记 |
| `product_copy_to_rename` | `pkg/agent/tools/drawtools/save_diagram.go` 的 “存到 Workbench”、`pkg/api/studio/edit_dto.go` 注释等 | Studio / Bucket / Settings / Agent runtime configuration | 可能经工具目录或 LLM prompt 暴露 | 否 | 后续小切片逐条改文案，不改数据形态 | TODO-041 或就近重构任务 |
| `seed_key_to_migrate` | `internal/bootstrap/seed_skills.go`、`internal/bootstrap/seed_doc_templates.go` | Studio Document creation skill / Studio templates | 是，seed 后会展示给用户 | 否 | 先确认 seed 刷新策略：已存在 system rows 是否会覆盖 prompt/name/description | TODO-041；需验证 seed 幂等与 UI 展示 |
| `dto_or_operation_to_alias` | `workbench_doc` metadata、`workbench-doc` tag/category、`workbench-doc-diagram` marker、`CodeScalpelWorkbenchDoc` User-Agent、`sanitizeWorkbenchTemplateMarkdown` | `studio_document` / `studio-document` / `studio-document-diagram` / `CodeScalpelStudioDocument` | 部分可能外泄到 Space metadata、template tags、日志、外部搜索 User-Agent | 部分响应体或 metadata 可能透出 | 新字段先双写或 alias 读取；旧字段保留读取兼容；再迁移历史数据 | P 级迁移，需独立设计、测试和回滚 |
| `test_or_script_legacy` | `scripts/workbench-doc-*.mjs`、`scripts/doccreation-drafts-smoke.sh` | `studio-document-*` smoke / `/studio` route verification | 否，本地脚本 | 否 | 在 TODO-004 建立 Studio/legacy alias 浏览器验证后逐步迁移脚本名和路由 | TODO-004 后 |
| `settings_legacy_comment` | `pkg/api/agent/handler.go` 的 “Workbench endpoints” 注释 | Settings / Agent runtime endpoints | 否 | 否 | 可直接改注释，不影响行为 | 任一就近清理任务 |
| `agent_workbench_phrase` | `pkg/api/doccollection/*` 中 “agent workbench inventory” | Agent inventory / analysis agent catalogue | 否 | 否 | 属普通注释，后续可直接改 | 任一就近清理任务 |

## 3. 需要特别保护的历史合同

这些值不能在没有迁移设计时直接替换：

- `workbench_doc`：Space export metadata source，测试也断言该值。
- `workbench-doc`：Document Template / Diagram proposal 相关 category、tag、slug。
- `workbench-doc-diagram`：Markdown marker，用于从 Proposal / Template 中识别图表块。
- `CodeScalpelWorkbenchDoc/1.0`：web search User-Agent。
- `sanitizeWorkbenchTemplateMarkdown`：函数名含旧词，但行为绑定旧 marker 清理。

迁移建议：

1. 新增 canonical 值并双写，例如 `source=studio_document` + `legacy_source=workbench_doc`。
2. 读取端同时接受新旧值。
3. 补历史数据迁移和回滚脚本。
4. 前端、Market、Space、模板链路验证通过后，再停止写旧值。

## 4. 当前 allowlist 基线

当前门禁基线为 62 个文件、188 条匹配行。删除旧命中不会失败；新增文件或同一文件新增命中会失败，除非同步更新本迁移表与 allowlist。

更新 allowlist 前必须回答：

- 这是历史记录、兼容 alias，还是新正式命名？
- 是否有公开用户路径或 OpenAPI / metadata 影响？
- 迁移目标词是什么？
- 为什么不能直接改成 Studio / Space / Document / Diagram / Settings？
