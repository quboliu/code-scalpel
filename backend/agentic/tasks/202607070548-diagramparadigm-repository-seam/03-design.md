# 方案设计

## 候选方案

### 方案 A：机械 Repository seam（沿用 diagramset/doccollection 风格）

新增 `Repository` 接口 + `gormRepository` 实现，`assets.PublishPointer`/`UnpublishPointer`/`ExistingActiveForkID` 等裸 `*gorm.DB` 依赖在 `repository_gorm.go` 内部包成非泛型方法暴露。

优点：变更面可控、与已完成的 9 个域风格一致、最贴近零行为变化。

### 方案 B：顺手给所有 Service 方法加 ctx

借机把 `ListParadigms`/`CreateParadigm` 等原本无 ctx 的方法都加上 `ctx context.Context` 参数，让 Repository 调用传真实 ctx。

缺点：改变公开方法签名，波及 handler 与 `drawchat`，且会把"引入 ctx 传播"这个独立行为变更混进"引入 repository seam"，违反本任务零行为变更约束。

## 最终方案

采用方案 A。

## 接口设计要点

- `Repository` 方法按查询 shape 归并：例如 `FindActiveVersion`（id+status=active，无 template 域）供 `findVisibleTemplateVersionByID`/`LoadBoundParadigmBody`/`LoadParadigmVersionBody` 复用；`FindActiveVersionInTemplate`（id+template_id+status=active）供 `defaultTemplateVersion`/`publishedTemplateVersion`/`UpgradeDiagramParadigmBinding` 复用。
- `PublishTemplatePointer`/`UnpublishTemplatePointer` 两个非泛型方法把 `assets.PublishPointer[models.DiagramTemplate]`/`UnpublishPointer[...]` 调用连同其 `diagramTemplatePublishConfig()` 构造函数一起下沉到 `repository_gorm.go`（构造函数内部的 `Freeze` 闭包本就操作裸 `*gorm.DB`，留在 repository 层不算"暴露 GORM 给 Service"）。
- `FindActiveForkID` 直接包 `assets.ExistingActiveForkID`，与 diagramset 域已用过的写法完全一致。
- 跨域直读 `models.DiagramSet`/`models.Skill` 的方法（`FindDiagramSetByID`/`FindDiagramSetBindingColumns`/`UpdateDiagramSetFields`/`FindEngineSkill`/`FindDistillerSkill`）留在 diagramparadigm 自己的 Repository 里（不是"调用 diagramset 包"，而是 diagramparadigm 域历史上就直接握着这几张表的部分列，收口只是换个访问路径）。
- ctx 传递：全部调用点统一传 `context.Background()`（见 02 现状分析），包括 `DistillParadigm` 内部——不因为它签名带 ctx 就改变搬迁前的隐式行为。

## 实施切片

1. 新增 `pkg/api/diagramparadigm/repository.go`：22 个方法接口 + `ParadigmListFilter` 辅助类型。
2. 新增 `pkg/api/diagramparadigm/repository_gorm.go`：`gormRepository` 实现；`diagramTemplatePublishConfig()` 从 `service.go` 搬入。
3. 改 `service.go`：`Service.db` → `Service.repo`；`NewService(db)` → `NewService(repo)`；`findMutableTemplate`/`uniqueSlug` 参数从 `db *gorm.DB` 改为 `repo Repository`；6 处事务改用 `s.repo.WithinTx(context.Background(), func(tx Repository) error {...})`。
4. 改 `binding_service.go`：绑定读写改走 `FindDiagramSetByID`/`FindDiagramSetBindingColumns`/`UpdateDiagramSetFields`/`FindActiveVersion`/`FindActiveVersionInTemplate`/`FindNonArchivedTemplateByID`。
5. 改 `distill.go`：`s.findMutableTemplate(s.db, ...)` → `s.findMutableTemplate(s.repo, ...)`；事务与 skill 查询改走 Repository；`gorm` import 仅保留 `gorm.ErrRecordNotFound` 用途。
6. 改 wiring：`pkg/api/router.go` 单行改 `diagramparadigmapi.NewGormRepository(r.db)`；`pkg/api/drawchat/paradigm_inject_test.go` 两处同步改造。
7. 改本包测试：`service_test.go`/`binding_service_test.go` 的 `NewService(db)` 批量改为 `NewService(NewGormRepository(db))`；`binding_service_test.go` 里 `makeParadigmPublic`/`withdrawParadigm` 两个测试 helper 原本读 `svc.db`，改为显式接收 `db *gorm.DB` 参数（sqlite 内存库本身仍需要给测试断言用，与 Service 内部的 Repository 分离）。

## 接口与数据结构变更

- `diagramparadigm.NewService` 参数类型从 `*gorm.DB` 变为 `Repository`。
- 不修改 handler、DTO、models。

## 兼容性

`drawchat.Service` 只依赖 `*diagramparadigm.Service` 具体类型的两个公开方法，签名不变，生产代码零改动；仅测试文件需要同步调整构造调用。

## 回滚方案

若验证失败且短期内无法收敛，可回退：删除 `repository.go`/`repository_gorm.go`，恢复 `service.go`/`binding_service.go`/`distill.go` 的 `*gorm.DB` 直连版本，router/drawchat 测试构造恢复 `NewService(db)`。

## 验证方案

- `go vet ./pkg/api/diagramparadigm/...`
- `go test -count=1 ./pkg/api/diagramparadigm/...`
- `go test -count=1 ./pkg/api/drawchat/...`（联动验证）
- `go build ./...`、`go build ./cmd/server`（当前受并行 doccreation 任务阻塞，见 04）
