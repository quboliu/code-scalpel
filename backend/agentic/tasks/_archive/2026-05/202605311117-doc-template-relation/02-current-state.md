# 02 现状分析

## 文档信息

- Task ID: 202605311117-doc-template-relation
- 需求标题: 文章与文章模板关系的深度重设计
- 日期: 2026-05-31
- 负责人: Claude

> 本文记录 grill 阶段（含 Explore 子代理 + 直接读码）勘察出的当前实现事实。文件路径/行号为勘察时快照，实施后以代码为准。

## 1. 当前实现位置

### 1.1 数据模型

- `internal/models/document.go` —— `Document`：含 `Framework`(text) + `Attachments`(jsonb) + `CurrentRevisionID` + Fork 字段；**无任何 template 外键**。
- `internal/models/doc_creation.go`：
  - `DocumentTemplate`（行 52-69）：`Slug/Name/DefaultVersionID/Status/Visibility/OwnerID`。
  - `DocumentTemplateVersion`（行 72-86）：`TemplateID/VersionNo/BodyMarkdown/VariablesSchema(jsonb)/DiagramSlots(jsonb)/SampleContext(jsonb)`。
  - `DocumentRevision`（行 89-108）：含 `DocumentTemplateVersionID`(nullable) —— 当前唯一的文章↔模板关联，记录"某次修订用了哪版模板"。
  - `DocCreationPlan`（行 144-161）、`DocCreationPreset`（行 164-183）：各持 `DocumentTemplateVersionID`。
- `internal/models/skill.go` —— `Skill`：含 `Namespace`(doc/common/code/draw/system) + `TargetType`(codeset/**document**) + `ExecutionMode`(strategy/freeform) + `Prompt` + `Visibility`。产品 skill 注册表。

### 1.2 后端 API

- `pkg/api/documenttemplate/{handler,service}.go`：模板 CRUD + 版本管理（List/Get/Create/Update/CreateVersion/SetDefaultVersion/Archive）。System 只读，Private 全 CRUD，版本不可改（新建版本）。
- `pkg/api/doccreation/{handler,service}.go`：Plan→Proposal→Revision 创作闭环；`ListTemplates`、`CreateTemplateFromDraft`（草稿转模板，generalize + 可选 DLP）、`RunExtraction`（跑 structure/format/reasoning 抽取，写 attachments）、`RunAutoTag`。

### 1.3 内置数据

- `internal/bootstrap/seed_doc_templates.go`：两个 system 模板（`doc-creation-technical-design`、`doc-creation-project-brief`），body 为带 `{{var}}` 的 markdown 骨架 + diagram_slots。
- `internal/bootstrap/seed_skills.go`（行 395-540）：document-target 抽取 skill `structure`/`format`/`reasoning`/`auto_tag`（category=analysis），生成 skill `doc_creation_agent`/`doc_change_proposer`/`doc_range_editor`（namespace=doc, category=generation）。

### 1.4 前端

- `web/app/src/app/(dashboard)/document-templates/page.tsx`：master-detail 模板 CRUD 编辑器（建模板/建版本/设默认/归档）。
- `web/app/src/app/(dashboard)/doc-collections/[documentId]/page.tsx`：文章详情（读/编辑 + AI 自动标签），右侧挂 `DocSideModules`。
- `web/app/src/components/doc-collection/DocSideModules.tsx`：右侧四卡——`framework`（手动编辑骨架）+ `structure`/`format`/`reasoning`（agent 抽取，写 attachments）。
- `web/app/src/components/doc-workbench/*`：`/workbench/doc` AI 创作台（DocWorkbenchShell + DocAiRail + DocContextTray@项目/@图集/@模板 + DocCanvas）。

## 2. 关键路径与调用链

- **创作链**：`CreatePlan(goal, templateVersionID?)` → `GeneratePlan` → 产 `DocumentChangeProposal`（PatchJSON 内含 document_template_version_id）→ `ApplyProposal` → 新 `DocumentRevision`（带 document_template_version_id）。
- **草稿转模板**：`CreateTemplateFromDraft` → generalize markdown（保留 {{var}}）→ 建 private DocumentTemplate + v1。
- **抽取链**：前端 `onRunExtraction(type)` → `RunExtraction` → 跑对应 document-target skill → 结果写 `documents.attachments[type]`。

## 3. 已知问题

- **两套模板互不相连**：共享 `document_templates`（A）vs 文章私有 `documents.framework`（B），无任何关联。
- **抽取无复用出口**：`attachments` 里的 structure/format/reasoning 只属单篇文章，无法沉淀/复用到模板层。
- **无稳定绑定**：`documents` 无 template 字段；模板侧无法反查绑定文章；"本文范式是什么"只能靠最后一帧 revision 猜。
- **模板抽象层级低**：body_markdown 骨架承载不了高层方法论，也不便被其他 agent 结构化解析。
- **两个入口冗余**：`/doc-collections` 与 `/document-templates` 概念重叠、心智割裂。

## 4. 影响上下游

- **上游**：seed（内置模板/技能）、AutoMigrate。
- **下游**：doc-creation 创作链（读模板版本）、`/workbench/doc` 的 @模板 消费、前端模板页与文章页。
- **横向**：产品 Skill 系统（保持正交，不动）；DLP/图集（图集改走 @图集，diagram_slots 废弃）。

## 5. 现状结论

- 文章↔模板当前是**松耦合 + 概念错位**：弱历史痕迹当关联、私有 framework 与共享模板并存、抽取元信息无出口。
- 重构的支点：把模板抬高为"写作范式"、补一条稳定绑定、让抽取成为蒸馏原材料、合并双入口为单页双视图。
- 现有 `DocumentTemplate`/`DocumentTemplateVersion` 的"一对多 + 版本"骨架可直接承载新模型，无需新造表族（详见 03-design.md）。
