# 现状分析

## 当前实现位置

- `pkg/api/diagramparadigm/service.go`（557 行）：`Service{db *gorm.DB, llm CompletionProvider, llmModel string}`。CRUD（`ListParadigms`/`GetParadigm`/`CreateParadigm`/`CreateParadigmVersion`/`SetParadigmDefaultVersion`/`PublishParadigm`/`UnpublishParadigm`/`ArchiveParadigm`）+ Fork（`ForkParadigm`）+ 私有 helper（`findVisibleTemplate`/`bindVisibleTemplate`/`findMutableTemplate`/`templateVersions`/`defaultTemplateVersion`/`publishedTemplateVersion`/`uniqueSlug`/`toListItem`）。
- `pkg/api/diagramparadigm/binding_service.go`：DiagramSet↔图范式绑定 CRUD（`GetDiagramParadigmBinding`/`SetDiagramParadigmBinding`/`UpgradeDiagramParadigmBinding`/`LoadBoundParadigmBody`/`LoadParadigmVersionBody`），直接读写 `diagram_sets` 表的 `bound_*` 列（跨域裸表访问，不经过 diagramset 包）。
- `pkg/api/diagramparadigm/distill.go`：`DistillParadigm`（唯一带 `ctx context.Context` 参数的公开方法，但 ctx 仅用于 `s.llm.Complete(ctx, ...)`，从未传给任何 GORM 调用）+ 私有 helper（`loadAndValidateSourceDiagrams`/`distillCandidateMarkdown`/`resolveDistillerPrompt`）。

## 关键调用链

- 6 处事务：`CreateParadigm`、`CreateParadigmVersion`、`PublishParadigm`（内部调 `assets.PublishPointer`）、`UnpublishParadigm`（内部调 `assets.UnpublishPointer`）、`ForkParadigm`、`DistillParadigm`。全部通过 `s.db.Transaction(func(tx *gorm.DB) error {...})`，事务内直接用 `tx.Create`/`tx.Model(...).Update(...)`。
- `findMutableTemplate(db *gorm.DB, userID, templateID)` 与 `uniqueSlug(db *gorm.DB, base)` 是可变 db 句柄的 helper：非事务路径传 `s.db`，事务路径传 `tx`。
- `PublishParadigm`/`UnpublishParadigm` 委托给 `pkg/assets` 的泛型辅助 `assets.PublishPointer[models.DiagramTemplate]`/`UnpublishPointer[...]`，二者签名为 `func(tx *gorm.DB, cfg PublishPointerConfig[T], userID, id uuid.UUID) error`——裸 `*gorm.DB` 依赖，是本任务唯一需要"包一层"而非直接暴露为接口方法的地方（Go 不支持泛型方法）。
- `ForkParadigm` 用 `assets.ExistingActiveForkID(db *gorm.DB, opts, ownerID, srcID)` 做幂等 fork 检查，签名同样接收裸 `*gorm.DB`。
- `binding_service.go` 的绑定写入直接对 `models.DiagramSet` 做 `Model(d).Updates(map[string]any{...})`，是"diagramparadigm 域拥有的、写在 diagram_sets 表上的字段"，不经过 `diagramset` 包的 Service/Repository。

## 已知问题

- 无功能性 bug；现状是"能跑但未收口"。
- 全域没有一处 `.WithContext(ctx)` 调用——即使 `DistillParadigm` 收了 `ctx` 参数，其内部 GORM 查询也是裸调用，等价于隐式 `context.Background()`。这是与 `space` 域最大的行为差异，直接决定了本域 Repository 调用统一传 `context.Background()`（而非真实 ctx）才是"零行为变更"。

## 影响上下游

- `pkg/api/router.go`：`diagramparadigmapi.NewService(r.db)`。
- `pkg/api/drawchat/service.go`：持有 `*diagramparadigm.Service`（`paradigmService` 字段），只调用 `LoadParadigmVersionBody`/`LoadBoundParadigmBody` 两个公开方法，签名不变，不受影响。
- `pkg/api/drawchat/paradigm_inject_test.go`：两处直接 `diagramparadigm.NewService(db)`，需同步改为 `NewService(NewGormRepository(db))`。
