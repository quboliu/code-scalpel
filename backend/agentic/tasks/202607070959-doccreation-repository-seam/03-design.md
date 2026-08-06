# 方案设计

## 候选方案

### 方案 A：机械 Repository seam（沿用 diagramset/doccollection/space 风格）

新增 `Repository` 接口 + `gormRepository` 实现，把现有 inline GORM query 原样搬入 Repository 方法；`xxxWithDB(db *gorm.DB, ...)` 统一改名为 `xxxWithRepo(repo Repository, ...)`，事务闭包用 `WithinTx(ctx, func(tx Repository) error) error`（diagramset 已验证的 tx-bound Repository 模式）。

优点：变更面可控、与已完成的 11 个域风格一致、最贴近零行为变化。

### 方案 B：先把 `xxxWithDB` 网状调用拍平成更少的大方法

利用重构机会合并 `findOwnedDocumentWithDB`/`findReadableDocumentWithDB`/`findEditableDocumentWithDB` 等高度相似的权限查询，减少 Repository 方法数量。

缺点：seam 引入阶段不适合顺带做业务合并——一旦合并逻辑，"零行为变更"就无法用"逐行对照"验证，只能靠测试兜底；且本任务事务链路已经足够复杂，同时做两件事会显著提高出错概率。

## 最终方案

采用方案 A。Repository 接口最终落地 82 个方法（含 `WithinTx`），比最初预估的 30-50 个多，原因是 doccreation 比其它域多出"同一持久化操作被 `xxxWithDB` 包一层业务规则（如 findEditableDocument = findOwnedDocument + 协作者角色校验 + findReadableDocument）"这一模式——这类业务规则本身**不**下沉进 Repository（Repository 只留纯查询/写入），而是保留在 Service 层的 `xxxWithRepo` 包装函数里，通过组合多个 Repository 方法实现，因此方法数偏多但每个方法职责更单一。

## 接口设计要点

- 按"查询 shape"归并，同形态查询只开一个方法：例如 `FindRevisionInDocument(ctx, revisionID, documentID)`（`Where id=? AND document_id=?`）同时服务 `findCurrentRevisionWithDB`、评论线程的可选 revision 校验、DLP 草稿 markdown 解析三处原本各自内联的同形查询。
- 业务规则（角色校验、CanMutate 所有权检查、not-found 语义转换）保留在 Service 层：`findEditableDocumentWithRepo`/`findCommentableDocumentWithRepo`/`ensureCanResolveCommentThreadWithRepo`/`findMutableTemplateWithRepo` 组合 `repo.FindOwnedDocument`/`repo.FindDocumentCollaboratorRole`/`repo.FindTemplateForMutation` + `assets.CanMutate`，与 doccollection/diagramset "Repository 只做持久化、Service 做业务判断"的分层原则一致。
- `paradigm_publish.go` 的 `documentTemplatePublishConfig()`（含 `Freeze: func(*gorm.DB, *T)`）整体搬进 `repository_gorm.go`，新增 `Repository.PublishTemplate`/`UnpublishTemplate` 两个方法各自包一层 `r.db.WithContext(ctx).Transaction(...)` + `assets.PublishPointer`/`UnpublishPointer`，`paradigm_publish.go` 里不再出现任何 `*gorm.DB`。
- 新增 `ComposerResolver` 接口（`references.go`）适配 `composerctx.Resolver`（结构性类型兼容，无需包装类型）：`Service.composerResolver ComposerResolver` + `WithComposerResolver` setter，构造点搬到 `router.go`（`docCreationService.WithComposerResolver(composerctx.NewResolver(r.db))`，紧跟 `NewService`/`NewGormRepository` 之后）。
- `WithinTx(ctx context.Context, fn func(tx Repository) error) error` 与 diagramset/space 一致；doccreation 全域从未 `.WithContext(ctx)`，因此所有 Repository 方法调用点（含 `WithinTx` 本身）一律传入 `context.Background()`，不使用调用方法可能携带的真实 `ctx`——这是刻意的"零行为变更"选择，不是遗漏。

## 实施切片

1. 新增 `pkg/api/doccreation/repository.go`：82 方法接口 + `BoundParadigmDocumentRow` 投影类型。
2. 新增 `pkg/api/doccreation/repository_gorm.go`：`gormRepository` 完整实现（含 `documentTemplatePublishConfig`/`sourceDocumentsQuery`/`visibleTemplatesQuery`/`boundParadigmDocumentsQuery` 等私有 helper）。
3. 改 `service.go`：`Service.db` → `Service.repo`；新增 `composerResolver` 字段 + `WithComposerResolver`。
4. 逐文件把 `s.db.Transaction` 改为 `s.repo.WithinTx`，`xxxWithDB(db *gorm.DB, ...)` 改名 `xxxWithRepo(repo Repository, ...)`，内部裸查询改走对应 Repository 方法：`documents_finders.go`、`documents.go`、`documents_revisions.go`、`documents_revision_actions.go`、`documents_bucket_collection.go`、`comments.go`、`dlp.go`、`distill_persistence.go`、`distill_prompts.go`、`distill.go`、`paradigm.go`、`paradigm_publish.go`、`paradigm_queries.go`、`plans.go`、`plans_generation.go`、`plans_generation_flow.go`、`plan_generation_context.go`、`plan_proposal_draft.go`、`plan_target_document.go`、`plan_writing_paradigm.go`、`agent_request.go`、`presets.go`、`project_discovery.go`、`proposal_apply.go`、`proposal_context.go`、`proposal_execution.go`、`proposal_lifecycle.go`、`proposal_revision_write.go`、`proposals.go`、`references_diagrams.go`、`references_projects.go`、`references_writing_paradigms.go`、`source_documents.go`、`summary.go`、`templates.go`、`trace.go`、`web_search.go`、`collaborators.go`。
5. 改 `references.go`：新增 `ComposerResolver`，`applyComposerContextToPlanReq` 改用 `s.composerResolver`。
6. 改 `pkg/api/router.go`：`doccreationapi.NewService(r.db)` → `doccreationapi.NewService(doccreationapi.NewGormRepository(r.db))` + `.WithComposerResolver(composerctx.NewResolver(r.db))`。
7. 改测试构造：约 20 个 `_test.go` 文件的 `NewService(db)` → `NewService(NewGormRepository(db))`（含 `references_test.go` 的 `&Service{db: db}` 字面量 → `&Service{repo: NewGormRepository(db), composerResolver: composerctx.NewResolver(db)}`）；`documents_revisions_test.go`/`service_generation_test.go`/`service_proposal_apply_test.go` 里直接调用 `xxxWithDB`/`applyWithDB` 的白盒测试同步改名。

## 接口与数据结构变更

- `doccreation.NewService` 参数类型从 `*gorm.DB` 变为 `Repository`。
- 新增 `doccreation.Repository`/`doccreation.NewGormRepository`/`doccreation.ComposerResolver`（均为新增导出符号，不影响既有调用方）。
- 不修改 handler、DTO、models、`SpacePublisher`/`DiagramAssetPublisher`/`DocumentCompletionProvider`/`DocumentDLPScanner`/`WebSearchAdapter`/`WebSnapshotFetcher` 接口。

## 兼容性

Service 对外公开方法签名不变。`pkg/api/agent_runtime_builder.go` 只持有 `*doccreationapi.Service` 调用其公开方法，无需改动。唯一需要改的构造点集中在 `router.go` 与本包测试文件。

## 回滚方案

若验证失败且短期内无法收敛，可回退：删除 `repository.go`/`repository_gorm.go`，恢复 37 个业务文件的 `*gorm.DB` 直连版本与 `references.go` 的 `composerctx.NewResolver(s.db)` 直接构造，`router.go` 恢复 `NewService(db)`。

## 验证方案

- `go vet ./pkg/api/doccreation/...`
- `go test -count=1 ./pkg/api/doccreation/...`
- `go build ./...`、`go build ./cmd/server`
- `git diff` 逐文件核对：每处 `.Model(structPtr).Updates(map)` 的隐式写回副作用是否有显式 reload 兜底或值本就不变。
