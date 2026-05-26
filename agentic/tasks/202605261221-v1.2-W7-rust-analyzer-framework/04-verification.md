# 04-验证：v1.2 W7 Rust analyzer framework

> task-id：202605261221-v1.2-W7-rust-analyzer-framework
> 状态：✅ 已完成代码级验证

## 1. 验证项

| 项 | 结果 |
|---|---|
| `pkg/analyzer/rustanalyzer/` W7 框架 | ✅ |
| `RustAnalyzerAnalyzer.Analyze` 空 `.rs` 项目优雅返回空 result | ✅ |
| mock LSP 跑通 initialize + didOpen + documentSymbol + shutdown | ✅ |
| 不实施 NodeType / EdgeType | ✅，result 保持 0 nodes / 0 edges |
| 不改 worker / registry / cmd / Java 引擎 | ✅ |
| `analyzerVersion = rustanalyzer-w7` | ✅ |

## 2. 实际验证命令

| 命令 | 结果 |
|---|---|
| `GOCACHE=/tmp/go-build-cache /usr/local/go/bin/go test ./pkg/analyzer/rustanalyzer/... -count=1 -v` | ✅ 通过 |
| `GOCACHE=/tmp/go-build-cache /usr/local/go/bin/go build ./...` | ✅ 通过 |
| `GOCACHE=/tmp/go-build-cache /usr/local/go/bin/go vet ./...` | ✅ 通过 |
| `GOCACHE=/tmp/go-build-cache /usr/local/go/bin/go test ./pkg/analyzer/rustanalyzer/... -count=1` | ✅ 通过 |

## 3. mock LSP 证据

`TestAnalyzeDocumentSymbolsWithMockLSP` 的 mock server 在 shutdown 后写出方法计数，测试断言以下方法均收到一次：

- `initialize=1`
- `initialized=1`
- `textDocument/didOpen=1`
- `textDocument/documentSymbol=1`
- `shutdown=1`
- `exit=1`

## 4. 未执行项

未在 Docker 内启动真实 rust-analyzer。用户本轮硬性验证要求是 Go build / vet / Rust analyzer 包单测；真实镜像 smoke 可留到 W12 e2e 或 W14 worker 接入阶段。
