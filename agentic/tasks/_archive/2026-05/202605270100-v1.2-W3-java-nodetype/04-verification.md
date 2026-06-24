# 04-验证：W3 Java NodeType

> task-id：202605270100-v1.2-W3-java-nodetype
> 状态：✅ 已验证

## 验证范围

本次验证覆盖 `pkg/analyzer/javajdt` 目标包，不依赖真实 jdt.ls，以 mock LSP server 验证 `Analyze` 的 LSP 初始化、`didOpen`、`documentSymbol`、解析和 shutdown 路径。

## 验证结果

| 项 | 状态 | 结果 |
|---|---|---|
| `pkg/analyzer/javajdt/analyzer.go` 去 stub | ✅ | `Analyze` 已串起 jdt.ls/LSP/documentSymbol/metrics |
| `pkg/analyzer/javajdt/files.go` | ✅ | `walkJavaFiles` 使用 `filepath.WalkDir`，跳过 `target/build/.git/node_modules/.idea/.gradle` |
| `pkg/analyzer/javajdt/symbols.go` | ✅ | 已实施 LSP `DocumentSymbol` kind → v1.1 `NodeType` 映射 |
| kind 映射单测 | ✅ | 覆盖 SymbolKind 1-14 与 22 |
| 嵌套解析单测 | ✅ | 覆盖 Class > Method > Parameter |
| jdt.ls sample 单测 | ✅ | 覆盖 `Sample.java` 形态的 interface/class/field/method/parameter |
| Analyze e2e mock | ✅ | mock LSP 返回 documentSymbol，验证 Nodes 数和类型分布 |
| ctx cancellation | ✅ | cancelled context 返回 `context.Canceled` |
| Docker container 真跑 Sample.java | 未执行 | W3 可选项；本轮按要求完成 mock e2e，不依赖真 jdt.ls |

## 实际命令

```bash
GOCACHE=/tmp/go-build-cache /usr/local/go/bin/go build ./pkg/analyzer/javajdt/...
GOCACHE=/tmp/go-build-cache /usr/local/go/bin/go test ./pkg/analyzer/javajdt/... -v -count=1
GOCACHE=/tmp/go-build-cache /usr/local/go/bin/go vet ./pkg/analyzer/javajdt/...
```

三条指定验证命令均通过。
