# 03-design.md

## 候选方案

| 方案 | 优点 | 缺点 | 结论 |
| --- | --- | --- | --- |
| 只改前端，把原始 JSON 美化成卡片 | 改动小 | Markdown 导出仍无 citation，不满足 US-27 | 不采用 |
| 新增独立 `citation_cards` 字段 | API 语义清晰 | 需要更多 DTO 和兼容逻辑；当前 evidence refs 已是 provenance 容器 | 暂不采用 |
| 增强 `evidence_refs` 并在 Markdown 追加脚注 | 兼容旧结构，发布到 Space 自动携带，改动集中 | Citation 是系统 provenance，不是真实外部事实引用 | 采用 |

## 最终方案

- 后端增强 `generationEvidenceRefs` 输出字段：`id`、`type`、`citation_id`、`label`、`title`、`summary`、`reference`，同时保留原有 id 字段。
- 后端在 proposal preview 进入 `buildMarkdownPatchForProposal` 之前调用 citation renderer，把 evidence refs 追加成 Markdown 脚注。
- Citation section 使用 `## 引用与证据`，正文包含 `[^wd-1]` 形式脚注，脚注说明只引用系统 provenance。
- 前端 `proposalEvidenceRefs` 优先读取增强字段，证据面板显示 citation badge、summary、reference；旧 refs fallback 到原有短标签。
- 新增 citation smoke 覆盖：生成 proposal 后 `preview_markdown` 包含 citation section 和脚注；trace evidence refs 包含 citation id；auto apply 后 revision markdown 保留脚注。

## 兼容性

- 旧 proposal 的 `evidence_refs` 没有增强字段时，前端仍 fallback 到原来的 id/type label。
- API 字段名不删除，不改变 `evidence_refs` 的类型。
- 没有 evidence refs 的 proposal 不追加 citation section。

## 回滚方案

- 回滚 `service.go` 的 citation renderer 与 evidence ref 字段增强即可恢复旧 Markdown。
- 前端 evidence card 增强可独立回滚；旧 `evidence_refs` 展示不受影响。

## 验证方案

- Go 单测覆盖 evidence refs 字段和 Markdown citation renderer。
- 前端 `tsc --noEmit` 覆盖类型。
- Docker smoke stack 下运行基础 API、浏览器、发布、Draw、preset、collab 和新增 citation smoke。
