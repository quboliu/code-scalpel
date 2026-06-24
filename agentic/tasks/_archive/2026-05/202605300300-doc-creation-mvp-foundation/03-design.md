# 03 方案设计

## 文档信息

- Task ID: 202605300300-doc-creation-mvp-foundation
- 需求标题: Doc Creation MVP 地基开发
- 日期: 2026-05-30
- 负责人: Codex

## 1. 设计目标

- 用最小后端闭环支撑后续 `/workbench/doc`。
- 不改变现有 Doc Collections 的资产管理 API。
- 保证每次 Doc Creation 写正文都生成 revision。
- 让 proposal apply/reject/conflict 有明确状态。
- 给 skill namespace 落一等字段，并让 Tack 可见。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 直接扩展 `/documents` API | 改动少 | 资产 API 和创作 workflow 混杂 | 否 |
| B | 新增 `/doc-creation` 聚合 API | 业务边界清楚，可封装 revision/proposal | 新增包和模型较多 | 是 |
| C | 本次直接接 LLM agent | 更接近最终体验 | 范围过大，难验证 | 否，后续接入 |

## 3. 最终方案

### 3.1 方案说明

新增 `pkg/api/doccreation`，包含 service、handler、dto。该 API 负责：

- 确保 `creation-drafts` collection。
- 创建创作草稿和初始 revision。
- 保存手写正文并创建 manual revision。
- 创建、确认、执行 plan。
- 执行 plan 时先生成 deterministic proposal，后续再替换为 agent 输出。
- 接受 proposal 时校验 base revision，并写新 revision。
- 拒绝 proposal 时只改状态。
- 列出模板版本和 revisions。
- 启动时 seed 一组 system document template version，避免模板列表默认空白。

新增模型：

- `DocumentTemplate`
- `DocumentTemplateVersion`
- `DocumentRevision`
- `DocumentChangeProposal`
- `DocumentCollaborator`
- `DocCreationPlan`

扩展模型：

- `Document`: `CurrentRevisionID`、fork 来源字段。
- `Skill`: `Namespace`。

### 3.2 选择理由

- 聚合 API 防止前端串底层 API 造成不一致。
- Revision 与 proposal 放在后端事务内，可保证一致性。
- Deterministic proposal 先让 pipeline 可测，后续接 agent 只替换 proposal 生成器。
- Namespace 是能力治理边界，应是一等字段。

## 4. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码 | 新增模型 | Doc Creation 地基 |
| 代码 | 新增 `/doc-creation` API | 创作 workflow 聚合 |
| 代码 | 更新 AutoMigrate | 创建新表和字段 |
| 代码 | 更新 skill seed | 写入 namespace |
| 代码 | 新增 system document template seed | 提供默认创作模板 |
| 代码 | 更新 Tack UI | namespace filter/badge |
| 文档 | 更新任务文档 | 记录实施和验证 |

## 5. 接口 / 数据结构 / 配置变更

### 5.1 接口变更

MVP 新增：

- `GET /doc-creation/documents`
- `POST /doc-creation/documents`
- `GET /doc-creation/documents/:id`
- `PATCH /doc-creation/documents/:id`
- `GET /doc-creation/documents/:id/revisions`
- `GET /doc-creation/documents/:id/proposals`
- `POST /doc-creation/plans`
- `GET /doc-creation/plans/:id`
- `PATCH /doc-creation/plans/:id`
- `POST /doc-creation/plans/:id/confirm`
- `POST /doc-creation/plans/:id/generate`
- `POST /doc-creation/proposals/:id/apply`
- `POST /doc-creation/proposals/:id/reject`
- `GET /doc-creation/templates`

### 5.2 数据结构变更

- `skills.namespace`: default `code`。
- `documents.current_revision_id`: nullable uuid。
- `documents.forked_from_document_id`: nullable uuid。
- `documents.forked_from_revision_id`: nullable uuid。
- 新增 Doc Creation 相关表。

### 5.3 配置变更

- 无。

## 6. 兼容性影响

- 向后兼容: 旧 `/documents` 可继续读写当前正文。
- 前端兼容: Skill 新字段对旧调用透明。
- 数据兼容: 旧文档 current revision 可为空。
- 部署兼容: 使用 AutoMigrate，新增表列不删除旧结构。

## 7. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| 迁移错误 | 启动失败 | 使用简单 nullable FK 字段 | server startup logs |
| revision 与 document 不一致 | 回滚失败 | 事务内创建 revision 并更新指针 | API error logs |
| proposal 冲突处理错误 | 覆盖新内容 | base revision 严格比对 | conflicted proposal count |
| Tack 过滤误隐藏技能 | 用户找不到 skill | 默认 All，system 折叠后续再做 | UI smoke |
| system template seed 覆盖用户模板 | 用户模板被改写 | 只刷新 visibility=system 的同 slug 模板 | seed warning logs |

## 8. 回滚方案

### 8.1 回滚条件

- AutoMigrate 导致服务无法启动。
- `/agent/skills` 响应导致 Tack 页面异常。
- `/doc-creation` API 写坏文档正文。

### 8.2 回滚步骤

1. 回退本次 commit。
2. 如数据库已迁移，保留新增表列不使用；必要时手动删除新增表列。
3. 恢复旧服务版本。

### 8.3 回滚影响

- 已通过 Doc Creation 创建的文档仍在 `documents` 中。
- 新增 revision/proposal 历史在旧版本不可见。

### 8.4 灰度/分批发布建议

1. 先在开发/演示环境启动一次，确认 AutoMigrate、system skill seed、system template seed 均无 fatal error。
2. 先只开放 `/doc-creation` API 给内部 Workbench Doc 页面，不改变 `/doc-collections` 默认入口。
3. 观察 `document_change_proposals.status=conflicted`、API 5xx 和 server startup logs，再扩大到更多用户。

## 9. 验证方案

### 9.1 构建验证

- `go test ./...` 或至少相关 Go 包测试。
- `npm`/前端 lint 视仓库脚本可用性执行。

### 9.2 测试验证

- 新增 doccreation service 单元测试。
- 覆盖 proposal 操作映射、预览生成、tag 清洗、base revision 指针比较。

### 9.3 冒烟验证

- API create document。
- API patch document。
- API create plan/generate proposal/apply proposal。
- Tack 页面可编译。

### 9.4 监控观察点

- API 5xx。
- migration error。
- proposal conflicted 状态。

## 10. 设计结论

- 是否可实施: 是。
- 实施边界: 后端地基 + Tack namespace 展示。
- 需补充事项: 真实 agent 生成、Workbench Doc UI 后续单独任务。
