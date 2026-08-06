# 03 方案设计

## 文档信息

- Task ID: 202605300255-workbench-doc-prd
- 需求标题: Workbench Doc 跨项目创作工作台 PRD 与实施边界
- 日期: 2026-05-30
- 负责人: Codex

## 1. 设计目标

- 把 `/workbench/doc` 定义为 prompt-first 的跨项目创作工作台。
- 避免和 `/doc-collections`、`/diagram-sets` 的资产管理职责重复。
- 支持无项目、单项目、多项目创作。
- 让 agent 所有可能造成黑箱感的操作展示证据、逻辑和过程。
- 使用 proposal + revision 作为安全编辑核心。
- 通过 Tack 和 skill namespace 统一治理 doc 能力。
- 通过 `/doc-creation` API 聚合创作流程，避免前端拼接底层 API。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | `/workbench/doc` 做跨项目文档管理入口 | 实现较轻 | 与 `/doc-collections` 和 `/diagram-sets` 重复 | 否 |
| B | `/codesets/:id/space` 内加入创作模式作为主入口 | 复用 Space 文件能力 | 仍然强绑定单项目，不满足跨项目生成 | 否，保留为后续单项目模式 |
| C | `/workbench/doc` 做跨项目创作工作台，默认落全局文档资产 | 符合用户定位，能承载 prompt-first、多项目、模板、proposal | 需要新增模型和 API | 是 |

## 3. 最终方案

### 3.1 方案说明

`/workbench/doc` 是跨项目创作工作台。它不是文档资产列表页，也不是单项目 Space 的替代品。它的核心流程是：

```text
用户输入 prompt 或手写正文
  -> 生成或编辑 doc_creation_plan
  -> 确认计划
  -> 创建或打开 documents 草稿
  -> agent 生成 document_change_proposal
  -> 用户接受/拒绝，或自动应用
  -> 创建 document_revision
  -> 文档保存在 创作草稿 collection
```

MVP 先支持用户手动选择多个项目作为来源；自动发现项目、联网搜索、Draw 联动、发布 Space、协同编辑后置。

### 3.2 选择理由

- `/doc-collections` 已是跨项目文档资产管理，不应重复。
- `/diagram-sets` 已是图表模板/资产管理，不应重复。
- 跨项目创作文档没有天然唯一 codeset 归属，默认落全局 `documents` 更合理。
- Space 适合作为单项目产物副本或后续发布目标，不适合作为跨项目主稿默认落点。
- Proposal/revision 模型能同时支撑手写、确认应用、自动应用、回滚和审计。

## 4. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码 | Workbench Doc 三栏工作台 | MVP 实现主 UI |
| 代码 | Markdown Live Editor 抽取 | 从 Space Live 模式重构共享组件 |
| 接口 | `/doc-creation` 聚合 API | 计划、草稿、proposal、revision、模板选择 |
| 数据 | 文档模板版本化模型 | `document_templates` / `document_template_versions` |
| 数据 | 文档版本模型 | `document_revisions` |
| 数据 | Agent 修改建议模型 | `document_change_proposals` |
| 数据 | 文档协作者模型 | `document_collaborators`，MVP 仅预留 |
| 数据 | 创作计划模型 | `doc_creation_plans` |
| 数据 | Skill namespace | `skills.namespace` |
| 文档 | PRD 和任务档案 | 本任务落盘 |

## 5. 接口 / 数据结构 / 配置变更

### 5.1 接口变更

后续 MVP 建议新增 `/doc-creation` API 命名空间：

- `POST /doc-creation/documents`: 创建创作草稿，确保 `创作草稿` collection，创建初始 revision。
- `GET /doc-creation/documents/:id`: 读取文档、当前 revision、计划摘要、proposal 摘要。
- `PATCH /doc-creation/documents/:id`: 保存手写修改，创建 checkpoint revision。
- `POST /doc-creation/plans`: 创建创作计划。
- `PATCH /doc-creation/plans/:id`: 更新创作计划。
- `POST /doc-creation/plans/:id/confirm`: 确认计划。
- `POST /doc-creation/plans/:id/generate`: 执行计划，生成 proposal。
- `GET /doc-creation/documents/:id/revisions`: 查看版本历史。
- `GET /doc-creation/documents/:id/proposals`: 查看建议。
- `POST /doc-creation/proposals/:id/apply`: 接受建议并创建 revision。
- `POST /doc-creation/proposals/:id/reject`: 拒绝建议。
- `GET /doc-creation/templates`: 读取可用系统模板版本。

兼容性：保留现有 `/documents` 和 `/document-collections` 作为资产 API，不让 Workbench 前端直接拼底层流程。

### 5.2 数据结构变更

后续实现建议：

- `document_templates`: 模板身份、名称、描述、分类、标签、namespace/visibility、owner、status、default_version_id。
- `document_template_versions`: `template_id`、`version_no`、`body_markdown`、`variables_schema`、`diagram_slots`、`sample_context`、`status`。
- `document_revisions`: `document_id`、`parent_revision_id`、`markdown_snapshot`、`content_snapshot`、`patch_json`、`session_id`、`proposal_id`、`change_kind`、`apply_mode`、`summary`、`created_by`。
- `document_change_proposals`: `document_id`、`base_revision_id`、`session_id`、`status`、`operation_type`、`patch_json`、`preview_markdown`、`summary`、`evidence_refs`。
- `doc_creation_plans`: `goal`、`output_language`、`source_project_ids`、`document_template_version_id`、`apply_mode`、`web_policy`、`operation_intent`、`plan_json`、`status`。
- `document_collaborators`: `document_id`、`user_id`、`role`。
- `skills.namespace`: `doc | common | code | draw | system`。
- `documents`: 增加 `current_revision_id`、可选 fork 来源字段；默认 collection 为 `creation-drafts`。

### 5.3 配置变更

- MVP 可加 feature flag 控制 `/workbench/doc`。
- 联网搜索策略字段预留：`off | ask | auto`，MVP 不执行真实联网。

## 6. 兼容性影响

- 向后兼容: 现有文档和 collections 不迁移也可继续使用；新增 current revision 需要回填初始 revision。
- 前端兼容: `/doc-collections` 和 `/diagram-sets` 保持资产管理职责。
- 数据兼容: 迁移应可回滚；新增表不影响旧表读写。
- 部署兼容: 系统 skill seed 需兼容旧 rows；namespace 可默认回填。

## 7. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| P 级迁移失败 | 服务启动或文档读写失败 | 分批迁移、默认值、回滚 SQL | migration error、API 5xx |
| Revision 写入过多 | 数据膨胀 | checkpoint 事务化，不按 keystroke 写 revision | revision/day、DB size |
| Proposal patch 冲突 | 用户无法应用建议 | MVP 不做自动 merge，标记 conflicted 并提示重新生成 | conflicted proposal rate |
| Skill namespace 回填错误 | Tack 过滤错误或能力不可见 | seed 和 migration 明确默认 namespace | skill count by namespace |
| 权限绕过 | 跨项目证据泄露 | 后端统一权限校验，不信任前端 | access denied logs |
| Agent 输出不可追溯 | 用户不信任结果 | MVP 复用 agent steps，后续升级 trace events | sessions without steps |

## 8. 回滚方案

### 8.1 回滚条件

- 数据迁移导致文档资产不可读写。
- `/doc-creation` API 造成保存或生成错误率明显升高。
- Skill namespace 导致 Tack 或 agent run 大面积异常。

### 8.2 回滚步骤

1. 关闭 Doc Creation feature flag。
2. 保留新增表但停止写入 `/doc-creation`。
3. 恢复 Workbench Doc 为占位或隐藏入口。
4. 如 namespace migration 有问题，将 skill 查询恢复到不按 namespace 过滤。
5. 如需数据库回滚，按迁移脚本删除新增外键/索引/列，保留备份表。

### 8.3 回滚影响

- 已创建的创作草稿仍在 `documents` 中，正文可通过 Doc Collections 查看。
- Proposal/revision 历史可能暂时不可见，但不应影响当前文档正文。
- Tack 中 doc namespace skill 可暂时隐藏。

## 9. 验证方案

### 9.1 构建验证

- 后续实现阶段运行前端 lint/build 和 Go test。
- 本任务为文档落盘，不执行构建。

### 9.2 测试验证

后续 MVP 应覆盖：

- `/doc-creation/documents` 创建草稿并写入 `creation-drafts`。
- 手写保存创建 revision。
- 计划 schema 后端校验。
- 生成 proposal 后可接受/拒绝。
- base revision 变化时 proposal 标记冲突。
- Tack namespace 过滤和展示。
- 权限检查：非 owner 在 MVP 不可读写私有创作草稿。

### 9.3 冒烟验证

后续 MVP 冒烟：

1. 打开 `/workbench/doc`。
2. 手写标题和正文，确认草稿自动创建。
3. 右栏输入 prompt，生成 proposal。
4. 接受 proposal，确认 revision 增加。
5. 在 `/doc-collections` 查看 `创作草稿` 中的文档。
6. 在 `/tack/skills` 查看 doc namespace skill。

### 9.4 监控观察点

- doc creation API 成功率和耗时。
- proposal apply/reject/conflict 数量。
- revision 创建量和大小。
- agent session 成功率。
- skill namespace 分布。
- 文档保存失败和冲突率。

## 10. 设计结论

- 是否可实施: 可实施，但必须分阶段。
- 实施边界: MVP 只做文档创作最小闭环和 P0/P1/P2 地基。
- 需补充事项: 后续可用 `to-issues` 拆分为多张独立 issue。
