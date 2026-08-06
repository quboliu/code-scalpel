# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `sed -n ... 01-requirements.md / 02-current-state.md / 03-design.md` | 通读任务需求、现状与设计，确认 API、slog 桥接、四收口点与默认 no-op 硬约束 | 成功 |
| 2 | `rg -n "type (ServerConfig\|WorkerConfig)\|..." internal/config cmd/server cmd/worker` | 搜索配置结构与入口初始化位置 | 成功，定位 `internal/config/config.go`、`cmd/server/main.go`、`cmd/worker/main.go` |
| 3 | `rg -n "go.opentelemetry.io/otel\|otel/sdk\|otlptracegrpc\|noop" go.mod go.sum` | 确认 OTel 版本是否已存在 | 成功，确认 v1.44.0 已在 go.mod/go.sum |
| 4 | `rg -n "WriteIRIncremental\|WriteIRIncrementalScoped" -S` | 确认写图入口是否有 scoped 直接调用 | 成功，发现 worker 会直接调用 `WriteIRIncrementalScoped` |
| 5 | `go env GOMODCACHE GOPATH` 与 module cache `rg` | 查看本机 module cache 中 OTel v1.44 API | 成功，确认 `WithEndpointURL`、`WithEndpoint`、`WithInsecure`、noop provider API 可用 |
| 6 | `apply_patch` | 新增 `pkg/observability/tracing` provider、slog handler 与单测 | 成功 |
| 7 | `apply_patch` | 新增 tracing config 字段、入口 Init/slog 包装、HTTP middleware、队列/写图/LLM span、文档与 collector 示例 | 成功 |
| 8 | `gofmt -w ...` | 格式化修改过的 Go 文件 | 成功 |
| 9 | `GOCACHE=/tmp/codex-gocache go test ./pkg/observability/... ./internal/config/... ./pkg/api/middleware/... -count=1` | 先跑新增/受影响测试 | 通过 |
| 10 | `git diff -- ...` / `git status --short` / `rg -n "context.Background\|tracer.Start\|..." ...` | 检查 diff、工作区与 context/span 硬约束 | 成功；四个业务 span 均从入参/request ctx 派生 |
| 11 | `GOCACHE=/tmp/codex-gocache go build ./...` | 用户指定全仓 build | 失败：缺 `golang.org/x/oauth2 v0.36.0` go.sum h1 |
| 12 | `GOPROXY=off GOSUMDB=off go mod download golang.org/x/oauth2@v0.36.0` | 验证是否可从本机缓存补 source | 失败：module cache 只读，无法写 `v0.36.0.lock` |
| 13 | `GOCACHE=/tmp/codex-gocache go vet ./pkg/observability/... ./pkg/api/... ./pkg/queue/... ./pkg/graph/neo4j/...` | 用户指定 vet 范围 | 通过 |
| 14 | `GOCACHE=/tmp/codex-gocache go test ./pkg/observability/... ./internal/config/... ./pkg/api/middleware/... -count=1` | 用户指定 test 范围 | 通过 |
| 15 | `GOCACHE=/tmp/codex-gocache go build ./pkg/observability/... ./pkg/api/... ./pkg/queue/... ./pkg/graph/neo4j/...` | 隔离验证本次修改相关包可编译 | 通过 |
| 16 | `apply_patch go.sum` | 用本机 sumdb 缓存补 `golang.org/x/oauth2 v0.36.0` h1 | 成功，未联网 |
| 17 | `GOCACHE=/tmp/codex-gocache go build ./...` | 补 h1 后重跑用户指定全仓 build | 失败：Go 需要下载 `oauth2 v0.36.0` 源码，但 module cache 只读，无法写 lock |
| 18 | `GOCACHE=/tmp/codex-gocache go vet ...` 与 `go test ...` | 最终复跑 vet/test | 通过 |
| 19 | `apply_patch go.mod` | 将本次直接 import 的 OTel 模块从 indirect 块移到 direct require 块 | 成功 |
| 20 | `go mod edit -fmt` | 格式化 go.mod，不解析网络 | 成功 |
| 21 | `GOCACHE=/tmp/codex-gocache go build ./pkg/observability/... ./pkg/api/... ./pkg/queue/... ./pkg/graph/neo4j/...` / `go vet ...` / `go test ...` | go.mod 整理后复跑相关 build/vet/test | 通过 |
| 22 | `git diff --check` / `git diff --stat` / `git status --short` | 交付前检查空白、改动范围与工作区 | `git diff --check` 通过；未 commit/push |
