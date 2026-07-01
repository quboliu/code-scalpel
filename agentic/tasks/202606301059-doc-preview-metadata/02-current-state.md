# 02 现状分析

- `pkg/api/doccollection` 负责 document collection 与 document API。
- `GET /documents/:id` 通过 `Service.GetDocument` 复用 owner/collaborator/public snapshot 可读规则。
- 前端 `/doc-collections` 当前从 `DocumentItem.markdown` 自行截第一段作为摘要，并在 Preview 里展示状态、标签、操作按钮、正文片段等冗余信息。
- 后端已有 LLM provider 注入，`RunExtraction` 和 `RunAutoTag` 复用 `generationruntime.CompletionProvider`；但没有文档摘要专用接口，也没有图片元数据解析。

## 关键约束

- 后端工作区已有其他 agent 的大量未提交改动，本轮只能窄改 doccollection。
- 不新增数据库字段，避免迁移风险。
- 视觉模型尚未配置，图片说明先走 markdown 文本信息。
