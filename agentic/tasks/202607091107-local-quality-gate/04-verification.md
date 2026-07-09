# 04 验证：后端质量门本地强制化

- Task ID: `202607091107-local-quality-gate`
- 日期: 2026-07-09
- 负责人: Codex

## 验证环境

- 工作目录: `/home/quboliu/WorkSpace/Aranya/ResumeProj/00-代码手术刀/gate-backend`
- Go cache: `GOCACHE=/tmp/code-scalpel-gocache`
- golangci cache: `GOLANGCI_LINT_CACHE=/tmp/code-scalpel-golangci-cache`
- `golangci-lint`: v2.12.2

因为当前沙箱把仓库 `.git/config` 设为只读，`make hooks` 的 `git config core.hooksPath scripts/hooks` 无法在本 clone 写入；脚本与 Makefile 目标已实现，安装动作需在有 `.git` 写权限的普通本地 clone 中执行。

## 正向验证

| 验证项 | 命令 | 结果 |
| --- | --- | --- |
| Lint 基线修绿 | `GOCACHE=/tmp/code-scalpel-gocache GOLANGCI_LINT_CACHE=/tmp/code-scalpel-golangci-cache golangci-lint run` | 通过；`0 issues` |
| OpenAPI 漂移检查 | `bash scripts/check-openapi-drift.sh` | 通过；`5 paths, floor 5, registered routes 258` |
| 全仓构建 | `GOCACHE=/tmp/code-scalpel-gocache go build ./...` | 通过 |
| Vet | `GOCACHE=/tmp/code-scalpel-gocache go vet ./...` | 通过 |
| 全仓测试 | `GOCACHE=/tmp/code-scalpel-gocache go test ./...` | 通过 |
| 本地质量门 | `GOCACHE=/tmp/code-scalpel-gocache GOLANGCI_LINT_CACHE=/tmp/code-scalpel-golangci-cache make gate` | 通过；总覆盖率 `45.6%`，floor `35%` |
| 覆盖率产物清洁 | `test ! -e coverage.out && echo no-coverage-out` | 通过；gate 使用临时覆盖率文件，未污染仓库根目录 |
| 脚本执行位 | `ls -l scripts/gate.sh scripts/check-openapi-drift.sh scripts/hooks/pre-push` | 通过；三者均为可执行 |

## Fail-Closed 实测

| 注入项 | 操作 | 预期 | 实际结果 |
| --- | --- | --- | --- |
| Lint 错误 | 临时在 `pkg/runtimeconfig/runtime_config.go` 注入 misspell `behaviour` 后跑 `make gate` | gate 非零退出 | 通过；`golangci-lint` 报 misspell 并非零退出 |
| 假 OpenAPI path | 临时在 `api/openapi.yaml` 注入 `/__ghost` 后跑 `make gate` | gate 非零退出 | 通过；`check-openapi-drift` 报 `/api/v1/__ghost` 为幽灵 path |
| 覆盖率 floor 过高 | 临时把 `.github/coverage-floor` 调到 `99` 后跑 `make gate` | gate 非零退出 | 通过；gate 报 `45.6% < 99%` 并非零退出 |

三项注入均已撤销，最终 `make gate` 已重新跑绿。

## 过程中暴露并修复的问题

- `cmd/server/main.go` 的 `exitAfterDefer` 改为 `main()` 调 `os.Exit(run())`，所有退出路径先从 `run()` 返回，确保 tracing/cache 等 deferred cleanup 可执行。
- `pkg/api/project` 原测试使用 `httptest.NewServer`，在当前无外部栈 gate 的沙箱中因本地 socket 监听被拒绝；已改为 in-memory `http.RoundTripper`。
- `pkg/ratelimit` 原测试使用 `miniredis` 监听本地 socket；已改为既有 Redis script simulator，保留语义断言。
- `pkg/memory` 测试在完整 gate 中暴露 SQLite `:memory:` 多连接空库和异步 embedding 回填竞态；已改为每测试独立命名共享内存库、单连接，并让向量用例只在搜索阶段启用 provider。

## 未完成或受限验证

- `make hooks && git config --get core.hooksPath` 在当前沙箱失败，错误为 `.git/config: Read-only file system`。这是环境写权限限制，不是 Makefile 目标逻辑失败。目标实现为 `git config core.hooksPath scripts/hooks`，普通本地 clone 可执行。
- 未执行 `git push` 或 push dry-run；用户明确要求不 push，且本地 hook 安装受 `.git/config` 写权限限制。

## 验证结论

除当前沙箱无法写 `.git/config` 导致 hook 安装动作不能落到本 clone 外，本任务的代码、脚本、OpenAPI 棘轮、lint 修复和 fail-closed gate 均已通过实际验证。质量门最终绿灯，且三类故障注入均能非零退出。
