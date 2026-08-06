# 04 部署与验证

## 文档信息

- Task ID: 202606202109-analyze-api-typescript
- 日期: 2026-06-20

## 1. 验证范围与边界

- 本任务在**隔离 worktree** 内进行，按纪律**绝不**运行 docker compose / 不部署（compose 固定 `container_name` + 相对 `.data` bind 会把主库卷重指到 worktree 空目录致数据丢失）。
- 故验证级别为：`go build ./...` + 相关 `go test` + `go vet`，并新增针对性 DTO 校验单测直接断言新行为。
- live 端到端冒烟（建 TS 项目 → analyze → worker-ts 认领完成）需在主栈执行，列为交付边界。

## 2. 构建验证

命令：`go build ./...`

结果：**通过**（退出码 0，无输出）。

## 3. 测试验证

### 3.1 相关包测试

命令：`go test ./pkg/api/job/... ./pkg/api/project/... ./pkg/analyzer/...`

结果：**全部通过**。关键行：

```
ok  	github.com/quboliu/code-scalpel/backend/pkg/api/job	0.017s
ok  	github.com/quboliu/code-scalpel/backend/pkg/api/project	0.018s
ok  	github.com/quboliu/code-scalpel/backend/pkg/analyzer	0.003s
ok  	github.com/quboliu/code-scalpel/backend/pkg/analyzer/golang	5.931s
ok  	github.com/quboliu/code-scalpel/backend/pkg/analyzer/javajdt	0.564s
ok  	github.com/quboliu/code-scalpel/backend/pkg/analyzer/javasoot	0.014s
ok  	github.com/quboliu/code-scalpel/backend/pkg/analyzer/joern	0.009s
ok  	github.com/quboliu/code-scalpel/backend/pkg/analyzer/lsp	0.627s
ok  	github.com/quboliu/code-scalpel/backend/pkg/analyzer/rustanalyzer	0.400s
ok  	github.com/quboliu/code-scalpel/backend/pkg/analyzer/typescript	0.006s
```

### 3.2 新增校验单测（直接断言新行为）

命令：`go test -v -run 'LanguageValidation' ./pkg/api/job/... ./pkg/api/project/...`

结果：**通过**。

```
=== RUN   TestCreateJobRequestLanguageValidation
--- PASS: TestCreateJobRequestLanguageValidation (0.00s)
ok  	github.com/quboliu/code-scalpel/backend/pkg/api/job	0.014s
=== RUN   TestCreateProjectRequestLanguageValidation
--- PASS: TestCreateProjectRequestLanguageValidation (0.00s)
ok  	github.com/quboliu/code-scalpel/backend/pkg/api/project	0.013s
```

断言内容（`binding.Validator.ValidateStruct` 与 `ShouldBindJSON` 同一校验路径）：

- analyze（`CreateJobRequest`）：`typescript` 被接受；`go/java/python/c/cpp/rust` 仍接受；`javascript`、`ruby`、`kotlin`、空值被拒绝。
- 项目创建（`CreateProjectRequest`）：空值 + 六语言 + `typescript` 接受；`javascript`、`ruby` 拒绝。

### 3.3 既有路由测试未退化

命令：`go test -v -run 'Resolve|Router|Typescript' ./pkg/analyzer/`

结果：**通过**。`TestResolve/typescript_engine_on`、`TestResolve/javascript_engine_on`、`TestResolve/typescript_engine_off` 等子用例全绿，佐证 worker 侧 typescript → `typescript-tsc` 路由链未受影响。

## 4. 静态检查

命令：`go vet ./pkg/api/job/... ./pkg/api/project/... ./cmd/cli/...`

结果：**通过**（退出码 0）。

## 5. 改动 diff 概览

```
 cmd/cli/platform.go    | 2 +-
 pkg/api/job/dto.go     | 2 +-
 pkg/api/project/dto.go | 2 +-
 3 files changed, 3 insertions(+), 3 deletions(-)
```

外加新增两份测试文件 `pkg/api/job/dto_test.go`、`pkg/api/project/dto_test.go`。

## 6. 验证结论

- 代码级证据齐备：build + test + vet 全绿，新增单测直接证明「typescript 被接受、六语言不退化、javascript 不接受」。
- 端到端 live 冒烟受 worktree 纪律限制未跑，作为交付边界明示——下游链路（queue 频道、worker 注册、引擎 flag、router、Dequeue、analyzer、compose `worker-ts-runtime`）经 02 现状分析逐跳确认已支持 typescript，且 `pkg/analyzer/router_test.go` 现有绿测佐证路由可用。
