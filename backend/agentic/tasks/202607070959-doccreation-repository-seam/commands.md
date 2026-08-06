# 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `find pkg/api/doccreation -type f -name "*.go"` | 现状盘点：127 个文件 | 成功 |
| 2 | `grep -rln "\.db\." pkg/api/doccreation/*.go \| grep -v _test.go` | 定位 22 个直接 db 调用文件 | 成功 |
| 3 | `grep -rn "\.db\." pkg/api/doccreation/*.go \| grep -v _test.go \| wc -l` | 确认 68 处直接调用 | 成功 |
| 4 | `grep -rn "s\.db\.Transaction" pkg/api/doccreation/*.go \| grep -v _test.go` | 确认 20 处事务 | 成功 |
| 5 | `grep -rn "db \*gorm.DB" pkg/api/doccreation/*.go \| grep -v _test.go` | 定位 15 个额外的 `xxxWithDB` helper 文件 | 成功 |
| 6 | `Read` doccollection/repository.go、repository_gorm.go、diagramset/repository.go、repository_gorm.go | 参照已验证的 seam 模式，确认 `WithinTx` 精确写法 | 成功 |
| 7 | 逐文件 `Read` 全部 37 个受影响文件 | 通读现状实现，逐一映射到候选 Repository 方法 | 成功 |
| 8 | `grep -n "composerctx.NewResolver"` | 发现 `references.go` 直接持有 `*gorm.DB` 构造跨域 resolver，需额外设计 `ComposerResolver` seam | 成功 |
| 9 | 查 `gorm@v1.31.1/callbacks/update.go` 源码 | 核实 `.Model(structPtr).Updates(map)` 是否会把 map 值写回传入 struct（`assignValue`/`ConvertToAssignments`），用于评估去掉该副作用是否破坏零行为变更 | 确认会写回，逐一核对受影响调用点均有兜底 |
| 10 | `Write` pkg/api/doccreation/repository.go | 新增 82 方法 Repository 接口 | 成功 |
| 11 | `Write` pkg/api/doccreation/repository_gorm.go | 新增 GORM 实现 | 成功 |
| 12 | 多次 `Edit`/`Write` service.go 及 36 个业务文件 | 逐文件把 `s.db`/`xxxWithDB` 迁移到 `s.repo`/`xxxWithRepo` | 成功 |
| 13 | `Edit` pkg/api/doccreation/references.go | 新增 `ComposerResolver` 接口，`applyComposerContextToPlanReq` 改用 `s.composerResolver` | 成功 |
| 14 | `Edit` pkg/api/router.go | wiring 改注入 `NewGormRepository(r.db)` + `WithComposerResolver(composerctx.NewResolver(r.db))`，新增 `composerctx` import | 成功 |
| 15 | `go build ./pkg/api/doccreation/...` | 编译验证 | 通过（无需二次修正） |
| 16 | `go vet ./pkg/api/doccreation/...` | 首次报 `agent_request_test.go` 等多处 `NewService(db)` 类型不匹配 | 失败 → 定位 |
| 17 | `sed` 批量替换 17 个测试文件的 `NewService(db)` → `NewService(NewGormRepository(db))` | 修复测试构造 | 成功 |
| 18 | `Edit` references_test.go（`&Service{db: db}` × 3 → `&Service{repo: NewGormRepository(db), composerResolver: composerctx.NewResolver(db)}`） | 修复直接持有 `db` 字段的白盒测试 | 成功 |
| 19 | `sed`/`Edit` documents_revisions_test.go、service_generation_test.go、service_proposal_apply_test.go | 修复直接调用 `createCurrentRevisionWithDB`/`resolvePlanWritingParadigmWithDB`/`applyWithDB` 的白盒测试改名 | 成功 |
| 20 | `go vet ./pkg/api/doccreation/...` | 复验 | 通过，零报错 |
| 21 | `go test ./pkg/api/doccreation/... -count=1` | 单测，5 个失败（`latest_successful_run_id` 缺列） | 失败 → 定位 |
| 22 | `git stash push -- pkg/api/doccreation/ pkg/api/router.go` + 手动移出未跟踪的 `repository.go`/`repository_gorm.go` | 回退到改造前代码，交叉验证失败是否与本任务无关 | 确认改造前同样报同 5 处失败 |
| 23 | `mv` 恢复 `repository.go`/`repository_gorm.go` + `git stash pop` | 恢复本任务全部改动 | 成功 |
| 24 | `Edit` service_fixtures_test.go 的 `CREATE TABLE projects` | 补 `latest_successful_run_id`/`latest_successful_completed_at` 两列（纯 fixture 修复） | 成功 |
| 25 | `go test ./pkg/api/doccreation/... -count=1` | 复验 | 通过（`ok`） |
| 26 | `go vet ./pkg/api/doccreation/...` && `go build ./cmd/server` | 硬性约束终验 | 均通过 |
| 27 | `go build ./...` | 整仓构建 | 通过 |
| 28 | `go vet ./...` | 整仓 vet | 通过，零报错 |
| 29 | `go test ./pkg/api/...` | 整仓 pkg/api 单测 | 除 `pkg/api/files` 三处同源、不在本任务范围内的既有失败外全绿 |
| 30 | `gofmt -l` / `gofmt -w` | 格式化检查与修复（`plan_target_document.go` 一处对齐问题） | 修复后清零 |
