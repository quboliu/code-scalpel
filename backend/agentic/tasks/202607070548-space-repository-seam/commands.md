# 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `grep -n "\.db\.\|s\.db\|gorm\.DB" pkg/api/space/*.go` | 现状分析：定位 29 处 db 调用 + 9 处事务 | 成功，确认调用点分布 |
| 2 | `Read` pkg/api/space/{service,blob_store,ltree,collab,upload_presigned,subtree_lock}.go | 通读全部现状实现 | 成功 |
| 3 | `Read` pkg/api/diagramset/{repository,repository_gorm}.go | 参照已验证的 seam 模式 | 成功 |
| 4 | `Write` pkg/api/space/repository.go | 新增 Repository 接口 | 成功 |
| 5 | `Write` pkg/api/space/repository_gorm.go | 新增 GORM 实现 | 成功 |
| 6 | `Write` pkg/api/space/ltree.go | 内部 helper 改接收 Repository | 成功 |
| 7 | `Write` pkg/api/space/blob_store.go | findOrCreateBlob 改接收 Repository | 成功 |
| 8 | `Write` pkg/api/space/collab.go | CollabService 改持有 Repository | 成功 |
| 9 | `Write` pkg/api/space/upload_presigned.go | InitUpload/CompleteUpload 改走 Repository | 成功 |
| 10 | 多次 `Edit` pkg/api/space/service.go | Service 逐方法迁移到 Repository | 成功 |
| 11 | `go build ./pkg/api/space/...` | 编译验证 | 通过 |
| 12 | `Edit` pkg/api/router.go（space service + collab service 两处） | wiring 改注入 NewGormRepository | 成功 |
| 13 | `Edit` cmd/worker/main.go | wiring 改注入 NewGormRepository | 成功 |
| 14 | `Edit` internal/bootstrap/migrate_space_artifact_flatten.go | wiring 改注入 NewGormRepository | 成功 |
| 15 | `go vet ./pkg/api/space/...` | 首次报 `unknown field db in struct literal`（3 个测试文件） | 失败 → 定位 |
| 16 | `sed` 批量替换 `&Service{db: db}` → `&Service{repo: NewGormRepository(db)}`（service_my_files_test.go / service_promote_test.go / service_writeback_test.go） | 修复测试构造 | 成功 |
| 17 | `Edit` service_test.go 的 `newMockedService` | `NewService(gormDB,...)` → `NewService(NewGormRepository(gormDB),...)` | 成功 |
| 18 | `go vet ./pkg/api/space/...` | 复验 | 通过，零报错 |
| 19 | `go test ./pkg/api/space/...` | 单测 | 通过（`ok`） |
| 20 | `go build ./...` \| grep -v doccreation | 整仓构建（过滤已知并行任务噪音） | 通过 |
| 21 | `go vet ./...` \| grep -v doccreation | 整仓 vet（同上过滤） | 通过 |
| 22 | `go test $(go list ./... \| grep -v pkg/api/doccreation)` | 整仓单测（排除并行任务中间态包） | 除 3 处既有无关失败外全绿 |
| 23 | `go build ./cmd/worker/... ./internal/bootstrap/...` | 外部 wiring 编译确认 | 通过 |
| 24 | `go build ./cmd/server` | 硬性约束第 4 条（首次） | 失败，原因是并行 `pkg/api/doccreation` 任务中间态（非本任务引入，见 04-verification.md） |
| 25 | `git status --short` | 确认本任务改动范围与 doccreation 无交集 | 确认无交集 |
| 26 | `go build ./cmd/server`（复验） | 待并行 doccreation 任务收敛后重跑 | 通过（exit 0） |
| 27 | `go vet $(go list ./... \| grep -v pkg/api/doccreation)` | 整仓 vet 终验（排除 doccreation 自身仍在收尾的测试文件） | 通过，零报错 |
| 28 | `go test ./pkg/api/space/... ./pkg/api/diagramparadigm/... ./pkg/api/drawchat/...` | 三包终验 | 通过（`ok` × 3） |
