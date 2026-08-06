# 命令与工具记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `git rev-parse --show-toplevel && git branch --show-current` | 确认 worktree 根与分支 | 成功，worktree 在 `.claude/worktrees/agent-a65e1a29935162a02`，分支 `worktree-agent-a65e1a29935162a02` |
| 2 | `grep -rn "go\|java\|python\|c\|cpp\|rust"`（多次变体） | 搜 language oneof / 校验串 | 成功，定位 `pkg/api/job/dto.go:14`、`pkg/api/project/dto.go:13` |
| 3 | `Read proto/ir/v1/analysis.proto` | 确认 proto language 类型 | 成功，`language` 为自由 string（非 enum），无需 protoc/buf |
| 4 | `Read cmd/worker/main.go` | 看 worker 分发 / analyzer 注册 | 成功，已注册 typescript 分析器、引擎 flag、频道监听 |
| 5 | `Read pkg/api/job/{dto,handler,service}.go` | 看 analyze 入口校验 + 业务 + 入队 | 成功，缺口确认在 dto oneof |
| 6 | `Read pkg/analyzer/{analyzer,router,registry}.go` | 看常量 + 路由 + 注册 | 成功，analyzer 层早已支持 typescript/javascript |
| 7 | `grep JobReadyChannel / Dequeue` | 确认频道命名 + 按语言精确认领 | 成功，`job_ready_<lang>` + `AND language = ?` |
| 8 | `grep worker-ts / LANGUAGE in deployments` | 确认 worker-ts compose 服务 | 成功，`worker-ts-runtime` 设 `LANGUAGE=typescript`+`CS_TYPESCRIPT_ENGINE=true` |
| 9 | `grep 语言列表/前端下拉/swagger` | 找其它需改位置 | 成功，确认仅 dto 两处 + CLI 帮助；前端下拉与 observability 列表评估为范围外 |
| 10 | `grep 测试断言 typescript/oneof` | 确认无矛盾测试 | 成功，无既有测试断言 typescript 被拒 |
| 11 | `Edit pkg/api/job/dto.go` | oneof 加 typescript | 成功 |
| 12 | `Edit pkg/api/project/dto.go` | oneof 加 typescript | 成功 |
| 13 | `Edit cmd/cli/platform.go` | `--language` 帮助串加 typescript | 成功 |
| 14 | `Write pkg/api/job/dto_test.go` | 新增 analyze 校验单测 | 成功 |
| 15 | `Write pkg/api/project/dto_test.go` | 新增项目创建校验单测 | 成功 |
| 16 | `go build ./...` | 全量构建 | **通过**（退出码 0） |
| 17 | `go test ./pkg/api/job/... ./pkg/api/project/... ./pkg/analyzer/...` | 相关包测试 | **通过**（全 ok） |
| 18 | `go test -v -run 'LanguageValidation' ./pkg/api/job/... ./pkg/api/project/...` | 新增单测 verbose | **通过**（2 PASS） |
| 19 | `go test -v -run 'Resolve\|Router\|Typescript' ./pkg/analyzer/` | 路由未退化 | **通过**（typescript/javascript 子用例全绿） |
| 20 | `go vet ./pkg/api/job/... ./pkg/api/project/... ./cmd/cli/...` | 静态检查 | **通过**（退出码 0） |
| 21 | `git add ... && git commit` | 提交改动 | 见 05-delivery |
