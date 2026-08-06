# 需求分析

## 背景

`artifact` API 包仍由 `Service` 直接持有 `*gorm.DB`，与同分支上已经完成的 `job`、`label`、`project`、`generation`、`codeannotation`、`studio`、`workspace` repository seam 风格不一致。本任务是同系列的机械重构：把数据库访问收口到 `Repository` 接口与 GORM 实现中。

## 目标

- `pkg/api/artifact.Service` 不再持有 raw `*gorm.DB`，改为持有 `Repository`。
- 按已存在的 `pkg/api/artifact/repository.go` 契约实现 `NewGormRepository` 与全部方法。
- `service.go`、`rerun.go`、`status.go` 中的 `s.db.*` 查询迁移到 repository 实现，业务分支、错误映射、排序和响应组装保持在 Service。
- `router.go` 中 artifact service 构造改为传入 `artifactapi.NewGormRepository(r.db)`。
- `service_m2_test.go` 中仅把传入真实 `db` 的 `NewService` 调用包一层 `NewGormRepository(db)`，传入 `nil` 的调用保持不变。

## 非目标

- 不修改 `handler.go`、`dto.go`、`object_reader.go`、`generation_revision_creator.go` 或 `internal/models`。
- 不修改既有 seam 接口 `ArtifactObjectReader`、`TrackRerunner`、`RevisionRunCreator`、`GraphLayoutStatusProvider`。
- 不引入行为变更、接口签名变更、测试断言变更。
- 不创建分支、不提交、不推送。

## 用户故事

作为后续维护者，我希望 artifact 包的业务服务不直接依赖 GORM，这样可以与其他 API 域保持一致，并让持久化边界更清楚。

## 输入与输出

- 输入：已审核的 `Repository` 接口契约、当前 artifact service/rerun/status 内联 GORM 查询、generation seam 参考实现。
- 输出：新增 `repository_gorm.go`，调整 Service 构造与调用点，完成指定验证命令。

## 影响范围

- `pkg/api/artifact/`
- `pkg/api/router.go`
- `agentic/tasks/202607070407-artifact-repository-seam/`

## 约束

- 必须先读指定文件，再改代码。
- Repository 方法签名以 `repository.go` 为准，不新增、不删除、不重命名。
- 无 `ctx` 参数的 Service 方法在调用 repo 时显式使用 `context.Background()`。
- 现有带 `ctx` 参数的方法必须透传原 `ctx`。
- `nil` repository 测试场景必须保持 `NewService(nil, ...)`，不可替换为 `NewGormRepository(nil)`。

## 风险

- 查询迁移时漏掉 `Where`、`Order`、`Preload`、`Limit`、`Offset` 会造成行为差异。
- `FindArtifactWithRelations` 的契约说明为 3-level preload；当前未重构代码的 `getArtifactWithRelations` 额外 preload 了 `GenerationRun.SourceJob`。本次按用户明确指定的接口契约实现，同时保留 `loadRunForReport` 和 lineage 需要的 4-level 查询。

## 验收

- `go vet ./pkg/api/artifact/...` 通过。
- `go test -count=1 ./pkg/api/artifact/...` 通过。
- `go build ./cmd/server` 通过。
- `go build ./...` 通过。
- `rg "s\\.db" pkg/api/artifact` 不再命中 service/rerun/status 的 raw DB 调用。
