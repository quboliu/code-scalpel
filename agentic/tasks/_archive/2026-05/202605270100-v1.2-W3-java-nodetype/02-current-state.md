# 02-现状分析：W3 启动前

> task-id：202605270100-v1.2-W3-java-nodetype
> main HEAD：`36bdb12`

---

## 1. W2 已落地（W3 基础）

| 项 | 文件 | 状态 |
|---|---|---|
| LSP client | `pkg/analyzer/lsp/client.go` (240 行) | ✅ Initialize/Request/Notify/Shutdown |
| LSP protocol | `pkg/analyzer/lsp/protocol.go` (128 行) | ✅ Content-Length + JSON-RPC types |
| Mock LSP server (test) | `pkg/analyzer/lsp/mock_test.go` | ✅ for tests |
| JdtAnalyzer 框架 | `pkg/analyzer/javajdt/analyzer.go` | ✅ Analyze() 是 STUB |
| jdt.ls 进程启动 | `pkg/analyzer/javajdt/jdt_process.go` | ✅ arch-aware + glob expand |
| Router + EngineFlags | `pkg/analyzer/router.go` | ✅ feature flag 路由 |
| Java Dockerfile | `deployments/docker/worker-java/Dockerfile` | ✅ JDT_LS_VERSION=1.41.0 |
| Fixture | `example/testdata/java-spike/Sample.java` | ✅ UserService impl Repository |

## 2. W3 要补的实现

`pkg/analyzer/javajdt/analyzer.go Analyze()` 当前是 stub：

```go
func (a *JdtAnalyzer) Analyze(ctx context.Context, rootDir string) (*irv1.AnalysisResult, error) {
    // STUB: 启 jdt.ls + initialize → empty result + shutdown
    return &irv1.AnalysisResult{}, nil
}
```

W3 改造：

1. 启 jdt.ls（buildJdtCommand → lsp.NewClient）
2. Initialize（rootURI）
3. Walk `.java` files → didOpen + documentSymbol
4. Map DocumentSymbol → NodeType
5. Shutdown

## 3. LSP DocumentSymbol kind ↔ v1.1 NodeType 映射表

| LSP SymbolKind | 值 | v1.1 NodeType | 备注 |
|---|---|---|---|
| File | 1 | FILE | 文件 |
| Module | 2 | PACKAGE | Java package |
| Namespace | 3 | PACKAGE | 备用 |
| Package | 4 | PACKAGE | |
| Class | 5 | CLASS | |
| Method | 6 | METHOD | |
| Property | 7 | FIELD | (Java 无；备用)|
| Field | 8 | FIELD | |
| Constructor | 9 | METHOD | 标 `is_constructor=true` |
| Enum | 10 | ENUM | |
| Interface | 11 | INTERFACE | |
| Function | 12 | METHOD | (Java 无顶层函数；备用)|
| Variable | 13 | VARIABLE | |
| Constant | 14 | CONSTANT | static final → 映射 |
| EnumMember | 22 | CONSTANT | 标 `is_enum_member=true` |

不识别的 kind log + skip。

## 4. Entity ID 命名约定（ADR-0001 §2.3）

| NodeType | id 格式 | 示例 |
|---|---|---|
| PACKAGE | `pkg:<full.package.name>` | `pkg:com.example.user` |
| FILE | `file:<absolute_path>` | `file:/workspace/Sample.java` |
| CLASS | `class:<package>.<ClassName>` | `class:com.example.UserService` |
| INTERFACE | `iface:<package>.<InterfaceName>` | `iface:com.example.Repository` |
| ENUM | `enum:<package>.<EnumName>` | `enum:com.example.Status` |
| METHOD | `method:<class_id>.<method_name>(<param_types>)` | `method:class:com.example.UserService.greet(java.lang.String)` |
| FIELD | `field:<class_id>.<field_name>` | `field:class:com.example.UserService.prefix` |
| PARAMETER | `param:<method_id>.<param_name>` | `param:method:class:com.example.UserService.greet.name` |

(param_types 可选；W3 简化暂用 `(...)`，W5 完善)

## 5. 与 v1.1 兼容性

- IR struct (`*irv1.AnalysisResult`) 不变
- Node.Properties map 可加任意 key （`file_path` / `line_start` / `line_end` / `is_constructor` / `package` / etc）
- SHACL 校验（v1.1 P0.1 实施）会验所有 NodeType 在白名单 → W3 不能产新 NodeType
