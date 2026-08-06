# 03-方案设计：v1.2 W7 Rust analyzer framework

> task-id：202605261221-v1.2-W7-rust-analyzer-framework

## 1. 方案选择

| 方案 | 说明 | 结论 |
|---|---|---|
| A. 保持 W2 stub，仅改版本号 | 改动小，但不满足 didOpen / documentSymbol 验收 | 放弃 |
| B. W7 只做 LSP 框架，不产 IR 节点 | 满足 W7 边界，为 W8 映射做准备 | 采用 |
| C. 顺手实现 Rust NodeType | 超出 W7，容易影响词表和后续计划 | 放弃 |

最终采用 B：Rust analyzer 包内完成 LSP 框架，实际 IR 节点/边保持空。

## 2. 文件设计

### 2.1 `analyzer.go`

- 定义 `analyzerVersion = "rustanalyzer-w7"`。
- 保留 `RustAnalyzerAnalyzer` 与 `RaConfig`。
- `Analyze` 流程：
  1. 计算 `rootDir` 绝对路径。
  2. `walkRustFiles(rootDir)`。
  3. 创建空 `AnalysisResult`。
  4. 若 `.rs` 文件数为 0，填 metrics 后直接返回。
  5. `buildRustAnalyzerCommand(a.cfg)`。
  6. `lsp.NewClient` + `Initialize`。
  7. 逐个 `.rs` 文件读取内容，发送 `textDocument/didOpen`。
  8. 对每个文件请求 `textDocument/documentSymbol`，但 W7 不解析 raw result。
  9. `Shutdown`。
  10. 填 `TotalFiles`、`TotalNodes`、`TotalEdges`、`DurationMs`。

### 2.2 `ra_process.go`

- `RustAnalyzerVersion = "rustup-component-rust-1.93"`：反映 worker-rust 当前用 Rust 1.93 toolchain 的 rustup component。
- `buildRustAnalyzerCommand(cfg)` 返回 `cfg.RaCmd` 与空 args。
- `RaConfig.MaxMemoryMB` 目前映射到环境变量需要 `exec.Cmd.Env` 支持，而共用 LSP client 尚不支持 per-command env；W7 只保留配置字段，不新增 LSP client API。

### 2.3 `files.go`

- `walkRustFiles(rootDir)` 使用 `filepath.WalkDir`。
- 收集 `.rs` 文件绝对路径。
- 跳过 `.git`、`target`、`node_modules`、`.idea`、`.vscode`、`.cargo` 等缓存目录。

### 2.4 `analyzer_test.go`

测试范围：

- 默认配置与接口元数据。
- `buildRustAnalyzerCommand`。
- `walkRustFiles` 跳过缓存目录。
- 空项目 `Analyze` 不启动 LSP，优雅返回空 result。
- mock LSP server 跑通 initialize + didOpen + documentSymbol + shutdown。

mock server 将统计收到的方法，并在退出时写入临时 log，测试读取 log 验证流程。

## 3. 兼容性

- `Language()` 继续返回 `"rust-analyzer"`，不改变 registry key。
- `SupportedExtensions()` 继续返回 `[".rs"]`。
- `Analyze` 返回 `Language="rust"`，与现有 IR 语言字段一致。
- 不改公共 proto、不改 registry、不改 worker。

## 4. 回滚方案

本任务只新增 / 修改 Rust analyzer 包与任务文档。若回滚，可恢复 `pkg/analyzer/rustanalyzer/analyzer.go` 与 `analyzer_test.go` 到 W2 stub，并删除新增 `ra_process.go` / `files.go` / 本任务目录。

## 5. 验证方案

必须执行：

- `GOCACHE=/tmp/go-build-cache /usr/local/go/bin/go test ./pkg/analyzer/rustanalyzer/... -count=1`
- `GOCACHE=/tmp/go-build-cache /usr/local/go/bin/go build ./...`
- `GOCACHE=/tmp/go-build-cache /usr/local/go/bin/go vet ./...`

最后执行：

```bash
echo 'W7 framework done'
```
