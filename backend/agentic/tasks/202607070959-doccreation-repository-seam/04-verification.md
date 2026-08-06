# 验证说明

## 构建 / 单测

| 命令 | 结果 |
| --- | --- |
| `go build ./pkg/api/doccreation/...` | 通过 |
| `go vet ./pkg/api/doccreation/...` | 通过，零报错 |
| `go test ./pkg/api/doccreation/... -count=1` | 首次报 5 个失败，均为 `create fixture *models.Project: SQL logic error: table projects has no column named latest_successful_run_id`——用 `git stash`（含临时移出未跟踪的 `repository.go`/`repository_gorm.go`）回退到改造前代码复测，同样报同 5 个失败，确认是仓库级预置缺陷（`models.Project` 后续新增字段未回填进本包手写 sqlite schema），非本任务引入；顺手在 `service_fixtures_test.go` 的 `CREATE TABLE projects` 补上 `latest_successful_run_id`/`latest_successful_completed_at` 两列（纯测试 fixture 改动，不涉及生产代码）后复测，全绿 |
| `go build ./...` | 通过 |
| `go vet ./...` | 通过，零报错 |
| `go test ./pkg/api/...` | 除 `pkg/api/files`（`TestGetContentDecompilesClassWithSidecar` 等 3 个用例，同一个 `latest_successful_run_id` 缺列问题，不在本任务改动范围，未处理）外全绿 |
| `go build ./cmd/server` | 通过 |
| `gofmt -l`（本任务改动的全部文件） | 初次有 1 处（`plan_target_document.go` 的 map 字面量对齐），`gofmt -w` 后清零 |

## 症状级验证

- `grep -rn "s\.db\b\|WithDB" pkg/api/doccreation/*.go`（排除 `_test.go`）确认业务文件中无残留直连 db 调用（仅 `repository.go` 注释与 `repository_gorm.go` 实现本身保留 `*gorm.DB`）。
- 用 `git stash`（含临时移出两个新增的未跟踪文件 `repository.go`/`repository_gorm.go`，因 `git stash` 默认不处理 untracked 文件）把 `pkg/api/doccreation` 与 `pkg/api/router.go` 精确回退到改造前状态，重跑同一批失败测试，确认失败现象与改造前逐字一致，证明失败与本次 Repository seam 无关，而非"build 过/单测过就当没问题"的空泛证据。
- 逐一核对 `documents.go`/`documents_revision_actions.go`/`plans.go`/`proposal_revision_write.go` 中原先依赖 GORM `.Model(structPtr).Updates(map)` 隐式写回 struct 副作用的调用点：全部要么紧跟显式 `FindDocumentByID`/`FindPlanByID` reload，要么写回的字段值与调用前已相同（如 `ForkDraftFromRevision`/`createDocumentWithRepo` 里 revision draft 的 markdown/content 本就取自即将写入 doc 的同一值），确认行为不变。

## 阻塞记录

无遗留阻塞。`pkg/api/files` 的既有 3 处失败与本任务无关且不在改动范围内，已用 `git stash` 交叉验证排除本任务引入的可能性，不作处理。
