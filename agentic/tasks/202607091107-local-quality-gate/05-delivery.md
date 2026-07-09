# 05 交付总结：后端质量门本地强制化

- Task ID: `202607091107-local-quality-gate`
- 日期: 2026-07-09
- 负责人: Codex
- 状态: 已闭环（hook 安装在当前沙箱受 `.git/config` 只读限制，需在普通 clone 中执行）

## 变更说明

本次按 `03-design.md` 实施了后端本地质量门：

- 将 `golangci-lint run` 从 107 个存量问题修到 `0 issues`，未批量 `nolint`，未关闭 linter。
- 真修 `cmd/server/main.go` 的 `exitAfterDefer`：`main()` 只负责 `os.Exit(run())`，退出前让 `run()` 正常走完 deferred cleanup。
- 新增 `scripts/gate.sh` 与 `make gate`，串起 `sync-go-version --check`、`check-workbench-naming`、`check-openapi-drift`、`go vet`、`golangci-lint run`、三二进制构建、`go test -coverprofile` 与 `.github/coverage-floor` 棘轮。
- `gate.sh` 使用临时目录保存覆盖率文件，避免 pre-push 后在仓库根目录留下 `coverage.out`。
- 删除已失效的 `scripts/check-routes-drift.sh`，新增 `scripts/check-openapi-drift.sh` 与 `api/openapi-coverage-floor`。当前 OpenAPI path floor 为 `5`。
- 新增 `scripts/hooks/pre-push`，失败时拒绝 push；新增 `make hooks` 设置 `core.hooksPath=scripts/hooks`。
- 更新 `AGENTS.md`，说明新 clone 需执行 `make hooks`，推送前质量门为 `make gate`。
- 为让无外部栈 gate 在受限环境中真实执行，去掉部分测试对本地 socket 与异步竞态的依赖：`pkg/api/project`、`pkg/ratelimit`、`pkg/memory`。

## 验证结果

- `golangci-lint run`: 通过，`0 issues`。
- `go build ./...`: 通过。
- `go vet ./...`: 通过。
- `go test ./...`: 通过。
- `make gate`: 通过；总覆盖率 `45.6%`，floor `35%`。
- `check-openapi-drift.sh`: 通过；`5 paths, floor 5, registered routes 258`。
- fail-closed 注入验证：lint 错、假 OpenAPI path、coverage floor `99` 三种情况均使 `make gate` 非零退出，注入随后已撤销。

## 受限事项

当前执行环境把 `.git/config` 设为只读，因此 `make hooks` 在本 clone 无法写入 `core.hooksPath`，命令按预期失败并暴露权限错误。脚本与 Makefile 目标已实现；在普通本地 clone 中执行 `make hooks` 即可安装。

本轮未 push，符合用户护栏。由于同一 `.git` 写权限限制，本轮也未提交 commit。

## 闭环结论

本地后端质量门已具备可执行绿线和 fail-closed 红线：存量 lint 债务清零，OpenAPI 不再允许幽灵 path，覆盖率与 OpenAPI path 数都有只升不降棘轮，pre-push hook 有版本化入口。除沙箱无法写本地 Git 配置外，本任务达到验收标准。
