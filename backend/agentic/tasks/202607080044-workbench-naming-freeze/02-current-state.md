# 02 现状分析：Workbench 命名分布

## 取证范围

本任务使用 tracked 文件作为门禁范围，扫描：

- `CONTEXT.md`、`README.md`
- `api`、`.github`
- `internal`、`pkg`、`cmd`
- `scripts`
- `docs`

不扫描 `agentic/tasks` 和 `_archive`：这些是历史任务记录，会保留旧词作为证据，不应阻塞当前实现命名冻结。

## 当前命中类型

| 类型 | 代表位置 | 现状 |
| --- | --- | --- |
| `legacy_route_alias` | `docs/access-pages.md`、`README.md` | 说明 `/workbench*` 是历史路径，前端已 redirect 到 `/studio`。 |
| `legacy_doc_history` | ADR 0008/0011/0015、onboarding、research、面试专区 | 历史设计或旧架构说明，不能作为目标态引用。 |
| `product_copy_to_rename` | `pkg/agent/tools/drawtools/save_diagram.go`、部分 comments | 面向用户或 LLM 的旧文案，后续应按 Studio / Bucket 改写。 |
| `seed_key_to_migrate` | `internal/bootstrap/seed_skills.go`、`seed_doc_templates.go` | seed prompt / skill 描述仍有 Workbench Doc，迁移需考虑已 seed 数据刷新策略。 |
| `dto_or_operation_to_alias` | `pkg/api/doccreation/*` | `workbench_doc` metadata、`workbench-doc` tag、diagram marker、User-Agent 等可能被历史数据或测试依赖。 |
| `test_or_script_legacy` | `scripts/workbench-doc-*.mjs`、`doccreation-drafts-smoke.sh` | 历史冒烟脚本仍验证旧路径或旧标记，后续随 TODO-004/TODO-041 迁移。 |

## 关键结论

- `/doc-creation` API 本身已是较中性的后端路径；本轮不改。
- 最大风险不是当前已有旧词，而是继续新增 seed、prompt、DTO、脚本和文档中的正式 Workbench 命名。
- 门禁 seam 应当是“allowlist + 实际扫描计数”，而不是按人工记忆 review。

## 已发现遗留矛盾

`docs/design/hf-frontend-rebuild-v1.md` 的验收约束仍写“新前端不得出现 Studio / Tack”，与 TODO-002 冻结语义冲突。本任务已将其改为“不得出现 Workbench / Tack”。
