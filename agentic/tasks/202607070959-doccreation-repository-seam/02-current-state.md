# 现状分析

## 当前实现位置

`Service{db *gorm.DB, docAgentRunner, spacePublisher, diagramAssetPublisher, dlpScanner, webSearchAdapter, webSnapshotFetcher, llm, llmModel}`（`service.go`）。68 处 `.db.`/`s.db` 直接调用分布在 22 个文件：`documents.go`（草稿 CRUD）、`documents_revisions.go`/`documents_revision_actions.go`（版本历史/恢复/fork）、`documents_bucket_collection.go`（创作草稿集合懒建）、`comments.go`（评论线程）、`dlp.go`（DLP 扫描/脱敏）、`distill_persistence.go`/`distill_prompts.go`（范式蒸馏落库/prompt 单源）、`paradigm.go`/`paradigm_publish.go`/`paradigm_queries.go`（写作范式 CRUD/发布/查询）、`plans.go`/`plans_generation.go`（计划 CRUD/生成入口）、`presets.go`（预设）、`project_discovery.go`（项目自动发现）、`proposal_apply.go`/`proposals.go`（提案应用/拒绝/列表）、`references_diagrams.go`/`references_projects.go`/`references_writing_paradigms.go`（跨域引用校验）、`source_documents.go`（选源池）、`summary.go`（AI 摘要）、`templates.go`（从草稿生成模板）、`trace.go`（agent 执行图）、`web_search.go`（联网搜索）。

另有 15 个文件本身不直接 `.db.`，但声明 `xxxWithDB(db *gorm.DB, ...)` 辅助函数，被上述 22 个文件以 `s.db` 或事务 `tx` 两种方式调用：`agent_request.go`、`documents_finders.go`、`plan_generation_context.go`、`plan_proposal_draft.go`、`plans_generation_flow.go`、`plan_target_document.go`、`plan_writing_paradigm.go`、`proposal_context.go`、`proposal_execution.go`、`proposal_lifecycle.go`、`proposal_revision_write.go`、`references.go`（`composerctx.NewResolver(s.db)`）。

## 关键调用链

- 20 处 `s.db.Transaction(func(tx *gorm.DB) error {...})`：`documents.go`×2、`documents_revision_actions.go`×2、`comments.go`×3、`dlp.go`×2、`distill_persistence.go`×1、`paradigm.go`×2、`paradigm_publish.go`×2（内部走 `assets.PublishPointer`/`UnpublishPointer` 泛型 helper）、`plans_generation.go`×1、`project_discovery.go`×1、`proposal_apply.go`×1、`templates.go`×1、`web_search.go`×2。
- 事务闭包内反复调用同一批 `xxxWithDB` helper（如 `findOwnedDocumentWithDB`、`findReadableDocumentWithDB`、`findEditableDocumentWithDB`、`findCurrentRevisionWithDB`、`createCurrentRevisionWithDB`、`findOwnedRevisionWithDB`、`findOwnedPlanWithDB`、`findOwnedProposalWithDB`、`validateSourceProjectIDsWithDB`、`validateDiagramSetIDsWithDB`/`findDiagramReferencesWithDB`、`findTemplateVersionWithDB`、`uniqueTemplateSlugWithDB`、`markProposalXxxWithDB`），这些 helper 同时也被非事务路径以 `s.db` 直接调用——是本域与其它已收口域最大的差异点。
- `GeneratePlan` 的完整链路：`generatePlanWithDB` → `findOwnedPlanWithDB` + `preparePlanProposalDraftWithDB`（→ `preparePlanGenerationContextWithDB` + `materializePlanTargetDocumentWithDB` + `resolvePlanWritingParadigmWithDB`）→ `executeGeneratedProposalWithDB`（→ `persistTraceGraphForProposalWithDB`，`ApplyMode=auto` 时还会递归调用 `applyPendingProposalWithTx`）。
- `paradigm_publish.go` 的 Publish/Unpublish 走共享的 `assets.PublishPointer[T]`/`UnpublishPointer[T]` 泛型 helper（`pkg/assets/publish_pointer.go`），`documentTemplatePublishConfig()` 的 `Freeze` 字段直接持有 `func(*gorm.DB, *T) (...)`。
- `references.go` 的 `applyComposerContextToPlanReq` 直接 `composerctx.NewResolver(s.db).Resolve(...)`——`composerctx` 是 drawchat 也在用的共享跨域模块，本身不接受本任务改造。

## 已知问题

- 无功能性 bug；现状是"能跑但未收口"，与其余 11 个已收口域风格不一致，且因体量最大、`xxxWithDB` 网状调用最密集，是系列中风险最高的一个。
- 部分 `.Model(structPtr).Updates(map)` 调用点没有紧跟显式 reload（依赖 GORM 会把 map 里匹配 schema 的字段值写回传入的 struct 指针这一副作用）——已逐一核对，见 03-design 的风险条目。
- 测试基建：`pkg/api/doccreation` 与 `pkg/api/files` 共用的 sqlite 内存库 `projects` 表建表语句缺 `latest_successful_run_id`/`latest_successful_completed_at` 两列（models.Project 后续新增的字段未回填进任意一处手写 schema），导致 5 个既有测试报错；`pkg/api/files` 同样受影响，属于仓库级预置缺陷，非本任务引入（已用 `git stash` 验证：回退本任务改动后同样报错）。

## 影响上下游

- `pkg/api/router.go`：`docCreationService := doccreationapi.NewService(r.db)`，随后链式 `.WithLLM(...)`/`.WithDLPScanner(...)`/`.WithSpacePublisher(...)`/`.WithDiagramAssetPublisher(...)`。
- `pkg/api/agent_runtime_builder.go`：只持有 `*doccreationapi.Service` 并调用 `.WithDocAgentRunner(...)`，签名不变，不受影响。
- `pkg/api/doccreation/*_test.go`（约 20 个文件）：均以 `NewService(db)` 构造 Service，需同步改为 `NewService(NewGormRepository(db))`。
