# 03-design.md

## 阶段拆分

| 阶段 | 能力 | 关键交付 |
| --- | --- | --- |
| Stage 0 | 总控与架构复核 | 本任务档案、阶段矩阵、Claude/子代理架构建议。 |
| Stage 1 | Trace graph 地基 | `agent_trace_events` 模型/API/DTO/UI，兼容现有 agent steps。 |
| Stage 2 | 自动发现项目 | 基于用户目标和项目元数据的候选项目推荐、理由、置信度、plan 写入。 |
| Stage 3 | Web search/snapshot | provider 抽象、URL snapshot、hash/excerpt/evidence refs、UI。 |
| Stage 4 | 评论线程 | thread/comment/reply/resolve API、权限、UI。 |
| Stage 5 | Document templates 管理页 | `/document-templates` list/create/edit/new version/archive。 |
| Stage 6 | 语义级 DLP / LLM 脱敏 | DLP run/report/sanitized markdown，LLM runner 可用时执行，fallback 状态可审计。 |
| Stage 7 | 总验收与 Claude review | 完整 smoke、review 子代理验收、提交、推送、交付文档。 |

## 设计原则

- 所有新增公共 API 走 `/doc-creation` 或新的明确资源前缀，避免前端拼底层表。
- 外部联网必须可审计：url、status、content hash、excerpt、fetched_at、error 都要持久化。
- Trace event graph 不替代 agent steps，先做兼容投影，再逐步把关键操作写入 events。
- 评论线程必须遵循现有 owner/collaborator 权限：viewer/commenter 可评论，editor/owner 可 resolve，owner 可删除。
- Template 管理页复用 `DocumentTemplate` / `DocumentTemplateVersion`，system 只读，private 可管理。
- 语义级 DLP 必须保留审计报告，不只返回清理后的 markdown。

## 风险、回滚、灰度、监控

- 风险：新增多张表和公共 API，需保证 AutoMigrate 非破坏；权限误放会导致文档泄漏。
- 回滚：每阶段独立提交；如回滚，保留新增用户数据表但停止入口。
- 灰度：前端入口先以 Workbench Doc 内部入口开放；外部联网和 DLP provider 支持配置关闭。
- 监控：外部 fetch 失败率、snapshot 大小、trace event 写入失败率、评论权限 403、DLP unavailable/error 率。

## Claude 只读复核后的阶段顺序修订

子代理复核建议先做 execution graph，然后把语义级 DLP / LLM 脱敏前置到联网搜索之前。采纳该建议，原因是联网搜索和 LLM 脱敏都可能触发敏感数据出站；如果没有 DLP gate，会让外部网页快照和搜索 adapter 在审计闭环前暴露用户文档、项目名、API key 或客户信息。

修订后的推进顺序：

1. 完整 `agent_trace_events` execution graph。
2. 语义级 DLP / LLM 脱敏。
3. 联网搜索和外部网页快照校验。
4. 自动发现项目。
5. 评论线程。
6. 完整 `/document-templates` 管理页。
7. 总体验证、Claude 复核、Issue #30 关联闭环。
