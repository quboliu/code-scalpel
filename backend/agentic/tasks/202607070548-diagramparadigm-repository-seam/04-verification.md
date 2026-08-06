# 验证说明

## 构建 / 单测

| 命令 | 结果 |
| --- | --- |
| `go build ./pkg/api/diagramparadigm/...` | 通过 |
| `go vet ./pkg/api/diagramparadigm/...` | 通过，零报错 |
| `go test ./pkg/api/diagramparadigm/...` | 通过（`ok`，sqlite 内存库跑完整 CRUD/绑定/蒸馏/fork 生命周期用例） |
| `go vet ./...`（过滤已知 doccreation 并行任务噪音） | 首次报 `pkg/api/drawchat` 联动错误（见下），修复后通过 |
| `go test ./pkg/api/drawchat/...` | 通过（`ok`，验证 `paradigm_inject_test.go` 的两处构造调用同步改造无误） |
| `go build ./...`（过滤已知 doccreation 并行任务噪音） | 通过，无本任务引入的新增错误 |
| `go test $(go list ./... \| grep -v pkg/api/doccreation)` | 除 `pkg/api/files`/`pkg/artifact`/`pkg/hooks` 三个与本任务无关的既有失败（`table projects has no column named latest_successful_run_id`，`git status` 确认零改动）外全绿 |
| `go build ./cmd/server` | **复验后通过（exit 0）**。首次验证时因 `pkg/api/doccreation` 处于另一个并行 agent 任务的编辑中间态而失败，与本任务无关；该并行任务收敛后重跑本命令已转绿。 |
| `go vet $(go list ./... \| grep -v pkg/api/doccreation)` | 通过，零报错 |

## 症状级验证

- `TestDistillRejectsCrossEngineSource`/`TestDistillRejectsMixedEngineSource`/`TestDistillSameEngineCreatesNewTemplate`/`TestDistillAddsVersionToExistingTemplate`/`TestDistillWithoutLLMUsesStub` 全绿，证明蒸馏事务（`DistillParadigm` 内部的 `WithinTx`）搬迁后行为不变。
- `TestSetBinding_BorrowOtherUserPublic_Success`/`TestBinding_UpstreamWithdrawn_SnapshotFallback` 全绿，证明跨域直读/写 `diagram_sets.bound_*` 列的行为在 Repository 化后保持一致。
- `TestPublishThenDraftEditDoesNotChangePublicDiagramParadigm` 全绿，证明 `assets.PublishPointer`/`UnpublishPointer` 包一层非泛型方法后语义不变。
- `grep -n "s\.db" pkg/api/diagramparadigm/*.go`（排除 `repository_gorm.go`）确认业务文件中无残留直连 db 调用。

## 阻塞记录（已解除，非本任务引入）

同 `202607070548-space-repository-seam` 任务：验证过程中 `pkg/api/doccreation` 一度处于另一个并行 repository-seam 任务的编辑中间态，导致整仓 `go build ./cmd/server` 短暂失败，与本任务改动零交集（`git status --short` 全程确认）。待该任务提交/收敛后复验，`go build ./cmd/server` 已转绿，硬性约束第 4 条已闭环。
