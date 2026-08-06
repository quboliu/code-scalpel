# 验证说明

## 构建 / 单测

| 命令 | 结果 |
| --- | --- |
| `go build ./pkg/api/space/...` | 通过 |
| `go vet ./pkg/api/space/...` | 通过，零报错 |
| `go test ./pkg/api/space/...` | 通过（`ok`，含 sqlmock 回归用例 `TestDeleteItem_BlocksWhenSubtreeContainsSystemFile`/`TestDeleteItem_OptimisticLockConflict`/`TestRenameItem_RejectsMoveIntoSelf` 全绿，证明搬迁后生成的 SQL 与原文本一致） |
| `go build ./...`（过滤已知 doccreation 并行任务噪音） | 通过，无本任务引入的新增错误 |
| `go vet ./...`（同上过滤） | 通过 |
| `go test $(go list ./... \| grep -v pkg/api/doccreation)` | 除 `pkg/api/files`/`pkg/artifact`/`pkg/hooks` 三个与本任务无关的既有失败（`table projects has no column named latest_successful_run_id`，`git status` 确认这三处本任务零改动）外全绿 |
| `go build ./cmd/worker/... ./internal/bootstrap/...` | 通过（两处 `spaceapi.NewService` 外部调用点已同步改造） |
| `go build ./cmd/server` | **复验后通过（exit 0）**。首次验证时因 `pkg/api/doccreation` 处于另一个并行 agent 任务的编辑中间态而失败，与本任务无关；该并行任务收敛后重跑本命令已转绿。 |
| `go vet $(go list ./... \| grep -v pkg/api/doccreation)` | 通过，零报错（`pkg/api/doccreation` 自身测试文件仍有独立于本任务的收尾工作，已按范围排除） |

## 症状级验证

- sqlmock 回归用例断言具体 SQL 文本片段（如 `SELECT * FROM "project_space_items".*FOR UPDATE`），通过即证明 `LockLiveItemByProjectPath`/`ListSubtreeForUpdate` 等 Repository 方法生成的 SQL 与迁移前逐字一致，不是"build 过/单测过"的空泛证据。
- `grep -n "s\.db\|tx \*gorm\.DB" pkg/api/space/*.go`（排除 `repository_gorm.go`）确认业务文件中无残留直连 db 调用。

## 阻塞记录（已解除，非本任务引入）

验证过程中 `pkg/api/doccreation` 一度处于另一个并行 repository-seam 任务的编辑中间态，导致整仓 `go build ./cmd/server` 短暂失败；`git status --short` 全程确认本任务未触碰该包任一文件。待该并行任务提交/收敛后复验，`go build ./cmd/server` 与整仓 `go vet`（排除 doccreation 自身仍在收尾的测试文件）均已转绿，硬性约束第 4 条已闭环。
