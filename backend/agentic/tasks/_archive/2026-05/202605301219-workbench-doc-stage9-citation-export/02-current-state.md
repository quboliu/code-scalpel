# 02-current-state.md

## 当前实现位置

- 后端生成路径在 `pkg/api/doccreation/service.go` 的 `GeneratePlan`：生成 `preview_markdown`、`patch_json`、`evidence_refs`，再按 `apply_mode` 决定是否自动应用。
- Evidence 来源函数是 `generationEvidenceRefs` / `sourceEvidenceRefs`，当前只输出 `type` 与相关 id，例如 `project_id`、`template_version_id`、`diagram_set_id`。
- Trace API 是 `GET /doc-creation/proposals/:id/trace`，当前返回 proposal、agent session、agent steps 和原始 `evidence_refs`。
- 前端证据面板在 `workbench/doc/page.tsx` 的 `ProposalEvidencePanel`；当前 evidence ref 可点击展开，但详情只是原始 JSON 字符串。

## 当前缺口

- `preview_markdown` 和应用后的 revision markdown 不包含稳定脚注或链接引用，发布到 Space 后证据上下文会丢失。
- `evidence_refs` 缺少 citation id、用户可读标题、摘要、引用说明等证据卡字段。
- 前端虽然可点击 evidence ref，但不能称为 citation card；缺少 citation 标识、摘要和引用说明。
- 现有 trace 第一版满足“回看过程”，但未满足 PRD 的“最终 Markdown 保持脚注或链接引用”。

## 约束

- 不得伪造外部检索事实；只能基于系统已知 provenance 生成 citation。
- 需要兼容旧 proposal 的短格式 `evidence_refs`。
- 生成 citation 必须进入结构化 patch，否则 auto apply 后 revision 不会包含脚注。

## 影响上下游

- `doccreation` proposal/revision 会多出引用脚注，Space 发布会自然携带脚注。
- Trace UI 会显示更清晰的 evidence card，但旧数据仍以 fallback label 展示。
- 现有 API schema 的 `evidence_refs` 仍保持 JSON array，不破坏旧客户端。
