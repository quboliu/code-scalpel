# 01-需求分析：v1.2 W2 — Java/Rust analyzer 框架 + 共用 LSP client

> task-id：202605270000-v1.2-W2-analyzer-framework
> 上游：[W1 spike PASS](../202605260930-v1.2-engine-swap-kickoff/) + ADR-0006/0007

---

## 1. 背景

W1 spike 在 docker 内验通 LSP 通路（rust-analyzer + jdt.ls 都 initialize ok），暴露 4 个工程化坑：

1. jdt.ls URL 用 snapshots/latest 不稳；生产需锁版本
2. ARM64 host 需 `config_linux_arm`；x86 需 `config_linux`；M1 Mac 需 `config_mac_arm`
3. jdt.ls JVM 启动需要 5+ 个 `-D` flag 必须显式设
4. Go `exec.Command` 不展开 shell glob `*`，launcher jar 路径需 `filepath.Glob`

W2 把"spike 验通路"升到"production 框架"：

- 抽 `pkg/analyzer/lsp/` 共用 LSP client（Java/Rust 共用）
- `pkg/analyzer/javajdt/` + `pkg/analyzer/rustanalyzer/` 包实现 `pkg/analyzer.Analyzer` interface（按 ADR-0006/0007 §4.2 设计）
- 修 4 个坑
- 不实施 NodeType / EdgeType 产出（W3-W5 范围）

## 2. 目标

- `pkg/analyzer/lsp/`：通用 LSP JSON-RPC client（exec process + stdio + initialize + 请求 / 响应 / shutdown）
- `pkg/analyzer/javajdt/`：实现 Analyzer interface，调 LSP client，stub Analyze() 返回空 IR（W3 填实）
- `pkg/analyzer/rustanalyzer/`：同上
- 修 W1 spike 4 个坑（lock JDT version / arch-aware config / JVM flags 工程化 / glob expand）
- 单测：mock LSP server 验 client 通信；analyzer.Analyze() returns empty IR
- feature flag：`JavaEngine` / `RustEngine`（默认 false → 走 treesitter fallback）

## 3. 非目标

- 不产 NodeType / EdgeType（W3-W5 任务）
- 不接 Worker.executeJob（W14 任务）
- 不实施 LSP 进程池化（W2 单进程 OK；池化 W14 时做）
- 不修改 ADR-0006/0007（spike 验证后细节稳定）

## 4. 输入

| 输入 |
|---|
| `pkg/analyzer/spike/lsp_smoke.go`（W1 spike，作 reference 实施）|
| `pkg/analyzer/analyzer.go`（Analyzer interface）|
| `pkg/analyzer/registry.go`（注册到 registry）|
| ADR-0006 §4.2 LSP 请求映射 |
| ADR-0007 §4.2 LSP 请求映射 |
| `deployments/docker/worker-{java,rust}/Dockerfile`（已用，需 lock 版本）|

## 5. 输出

| 路径 | 内容 |
|---|---|
| `pkg/analyzer/lsp/` (new) | 共用 LSP client：Client / Request / Response / shutdown |
| `pkg/analyzer/lsp/lsp_test.go` | mock LSP server 单测 |
| `pkg/analyzer/javajdt/` (new) | JdtAnalyzer struct + Analyze stub + jdt.ls 启动逻辑（arch-aware）|
| `pkg/analyzer/javajdt/analyzer_test.go` | mock LSP 路径测试 |
| `pkg/analyzer/rustanalyzer/` (new) | RustAnalyzerAnalyzer struct + Analyze stub + rust-analyzer 启动 |
| `pkg/analyzer/rustanalyzer/analyzer_test.go` | 同上 |
| `internal/config/config.go` | feature flag `JavaEngine` / `RustEngine` |
| `pkg/analyzer/registry.go` | 注册 java-jdt / rust-analyzer 到 registry（仅当 flag 开）|
| `deployments/docker/worker-java/Dockerfile` | 锁 jdt.ls 版本 |
| `pkg/analyzer/spike/` | **删**（spike 完成）；保留 reference 在文档 |

## 6. 约束

- 全部新代码 Go 标准风格，复用 `golang.org/x/exp` 等已在 go.mod
- LSP client 实现协议 JSON-RPC 2.0 + Content-Length header
- 不引入新 LSP client 库（`go.lsp.dev/protocol` 不依赖，自实现简版）
- jdt.ls 版本锁到一个 known-good milestone
- arch detection：用 `runtime.GOARCH`（`amd64`/`arm64`）
- LSP 进程退出：Analyzer.Close() 必须发 LSP `shutdown` + `exit` notification

## 7. 风险

| 风险 | 缓解 |
|---|---|
| LSP client 实现细节多（content-length / id matching / notifications）| 复用 spike code 框架；不引入新 dep |
| jdt.ls 锁版本后续过期 | W2 commit 备注 next-bump 时机 |
| Test mock LSP server 复杂 | 实施简版 mock：accept stdio + echo predefined response |
| codex 双模型分歧 | 经验：选 GPT-5.5 High（W1-W3 经验）|

## 8. 验收

- ✅ `go build ./pkg/analyzer/...`
- ✅ `go test ./pkg/analyzer/lsp/... ./pkg/analyzer/javajdt/... ./pkg/analyzer/rustanalyzer/...`
- ✅ `go vet ./pkg/analyzer/...`
- ✅ JdtAnalyzer / RustAnalyzerAnalyzer 启动真实 LSP（在 docker container 内测）+ initialize 成功
- ✅ Analyzer.Close() 干净退出 LSP 进程（无 zombie）
- ✅ feature flag 关 → registry 仍走 treesitter（兼容 v1.1）
- ✅ jdt.ls 版本锁到 known-good
- ✅ W1 spike 4 个坑全修
