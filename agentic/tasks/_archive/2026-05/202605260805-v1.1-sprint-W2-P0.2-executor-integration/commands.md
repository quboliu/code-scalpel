# commands.md：W2 P0.2 executor integration

> task-id：202605260805-v1.1-sprint-W2-P0.2-executor-integration

| # | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `sed -n ... 03-design.md / 01-requirements.md / 02-current-state.md` | 按要求读取任务设计、需求和现状文档 | ✅ 完成 |
| 2 | `rg -n ...` / `sed -n ... pkg/worker ... internal/models ... docs/adr/0005...` | 分析现有 Worker、W1 helper、models、ADR 关键段落和测试形态 | ✅ 完成 |
| 3 | `apply_patch` | 修改 `worker.go`、`cmd/worker/main.go`，新增 `incremental_executor.go` 和测试文件 | ✅ 完成 |
| 4 | `gofmt -w ... && GOCACHE=/tmp/go-build-cache /usr/local/go/bin/go test ./pkg/worker -run TestNonExistent` | 格式化与快速编译检查 | ❌ 失败：本机 PATH 没有 `gofmt` |
| 5 | `/usr/local/go/bin/gofmt -w ... && GOCACHE=/tmp/go-build-cache /usr/local/go/bin/go test ./pkg/worker -run TestNonExistent` | 使用 Go 安装路径格式化与快速编译检查 | ❌ 首次失败：`incremental_executor.go` 有未使用 import；修复后 ✅ 通过 |
| 6 | `/usr/local/go/bin/gofmt -w ... && GOCACHE=/tmp/go-build-cache /usr/local/go/bin/go test ./pkg/worker -run 'Test(ExecuteJob|AnalyzeWithFingerprint|UpdateLatest)' -count=1` | 跑新增目标单测 | ✅ 通过 |
| 7 | `GOCACHE=/tmp/go-build-cache /usr/local/go/bin/go test ./pkg/worker/... ./internal/models/...` | 跑指定 worker/models 单测 | ✅ 通过 |
| 8 | `GOCACHE=/tmp/go-build-cache /usr/local/go/bin/go build ./...` | 跑指定全仓库 build | ✅ 通过 |
| 9 | `GOCACHE=/tmp/go-build-cache /usr/local/go/bin/go vet ./pkg/worker/... ./internal/models/...` | 跑指定 vet | ✅ 通过 |
| 10 | `git status --short` / `git diff -- ...` | 检查变更范围 | ✅ 仅包含本任务相关代码、测试和 task 文档 |
| 11 | `git add ... && git diff --cached --stat` | 准备按要求提交 commit | ❌ 失败：实际 `.git/worktrees/.../index.lock` 位于 worktree 外部只读路径，sandbox 无法写入 index |
