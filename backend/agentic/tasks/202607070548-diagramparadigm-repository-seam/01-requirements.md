# 需求分析

## 背景

`diagramparadigm`（图范式 CRUD + 蒸馏，ADR 0014）服务层目前直接持有 `*gorm.DB`，数据库调用分散在 `service.go`、`binding_service.go`、`distill.go` 三个文件（32 处 db 调用，6 处事务）。这是 repository seam 系列剩余域之一，需按已验证的 diagramset/doccollection 模式收口。

## 目标

- 新增 `diagramparadigm` 的 GORM-backed Repository 实现。
- 将 `Service` 从持有 `*gorm.DB` 改为持有 `Repository`。
- 保持所有现有 Service 方法签名与行为不变（包括 `DistillParadigm` 等已带 `ctx` 的方法）。
- 按现有 query shape 机械搬迁数据库调用，包括跨域直读 `DiagramSet`/`Skill` 表、`assets.PublishPointer`/`UnpublishPointer`/`ExistingActiveForkID` 等泛型/raw-db 辅助函数的搭接方式。

## 非目标

- 不修改 handler、DTO、models。
- 不新增业务能力，不调整鉴权策略，不改变 API 行为。
- 不创建分支、不预先决定是否 commit。

## 用户故事

作为后续架构维护者，我希望 `diagramparadigm.Service` 不直接依赖 GORM，这样可以沿用其他业务域已验证的 repository seam 模式；尤其是绑定引擎一致性校验、发布指针冻结、fork 幂等等事务逻辑，收口后更易审计和替换测试替身。

## 输入输出

- 输入：`pkg/api/diagramparadigm/service.go` / `binding_service.go` / `distill.go` 现状实现；`pkg/assets` 的 `PublishPointer`/`UnpublishPointer`/`ExistingActiveForkID` 泛型辅助。
- 输出：新增 `pkg/api/diagramparadigm/repository.go`（接口）+ `repository_gorm.go`（实现），三个业务文件改为调用 `Repository`，router 与本包/drawchat 包测试构造改为注入 `NewGormRepository(db)`。

## 影响范围

- `pkg/api/diagramparadigm/`
- `pkg/api/router.go` 的 diagramparadigm service wiring 单行
- `pkg/api/drawchat/paradigm_inject_test.go`：直接构造 `diagramparadigm.NewService(db)`，需同步改造（drawchat 生产代码本身只依赖 `*diagramparadigm.Service` 具体类型的公开方法，签名不变，不受影响）

## 约束与风险

- 必须精确实现新设计的 `Repository` 接口。
- `diagramparadigm` 全域**没有任何**调用点使用 `.WithContext(ctx)`（即便 `DistillParadigm` 本身带 `ctx` 参数，其内部 GORM 调用也从未传过 ctx），因此所有 Repository 方法调用统一传 `context.Background()`，不得为了"更正确"而改传真实 ctx（那会是行为变更，超出机械搬迁范围）。
- `assets.PublishPointer[T]`/`UnpublishPointer[T]`/`ExistingActiveForkID` 接收裸 `*gorm.DB`，无法直接表达为 Go 接口方法（Go 不支持方法级泛型）；需在 `repository_gorm.go` 内部包一层非泛型方法（`PublishTemplatePointer`/`UnpublishTemplatePointer`/`FindActiveForkID`），`diagramTemplatePublishConfig()` 构造函数随之从 `service.go` 搬到 `repository_gorm.go`。
- 风险点：`findMutableTemplate`/`uniqueSlug` 两个 helper 原本接收可变的 `db *gorm.DB`（可能是 `s.db` 或某个 `tx`），改造后必须统一改为接收 `Repository`，且所有调用点（含 `distill.go` 内的调用）同步更新。

## 验收标准

- `s.db` 不再出现在 `pkg/api/diagramparadigm` 服务实现中。
- `NewService` 接收 `Repository`，router 与 drawchat 测试构造改为注入 `NewGormRepository(db)`。
- 指定验证命令通过：
  - `go vet ./pkg/api/diagramparadigm/...`
  - `go test -count=1 ./pkg/api/diagramparadigm/...`
  - `go build ./...`（排除已知的、非本任务引入的并行 doccreation 任务阻塞）
  - `go build ./cmd/server`（同上，待并行任务收敛后复验）
