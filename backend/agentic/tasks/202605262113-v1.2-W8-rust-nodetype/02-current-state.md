# 02-现状：v1.2 W8 — Rust NodeType 产出

> task-id：202605262113-v1.2-W8-rust-nodetype

## 关键路径

### W7 框架已 ship

- `pkg/analyzer/rustanalyzer/ra_process.go`：rust-analyzer 进程启动 + 版本探测
- `pkg/analyzer/rustanalyzer/files.go`：walkRustFiles 递归 `.rs`
- `pkg/analyzer/rustanalyzer/analyzer.go`：Analyze() 主流程，LSP Initialize / didOpen / documentSymbol / Shutdown 全链路
- `pkg/analyzer/rustanalyzer/analyzer_test.go`：mock LSP server 验证通路

### 关键 gap：analyzer.go:99-107 不 emit Node

```go
// 当前实现：拿到 documentSymbol 响应直接丢弃
rawSymbols, err := client.Request(reqCtx, "textDocument/documentSymbol", ...)
if err != nil { continue }
// 注意：rawSymbols 没被任何 parse 函数消费
```

返回值 `result.Nodes` 一直为空（仅有 metrics 框架），grep code 实测 `NodeType_NODE_TYPE_*` 在该目录 emit 出现次数 = 0。

## 镜像基线：Java JDT W3 实现

来自 Explore subagent 复盘：

| Java 落点 | 行号 | Rust 镜像目标 |
|---|---|---|
| `javajdt/symbols.go:62-114` parseDocumentSymbols 递归 walk | L62-114 | `rustanalyzer/symbols.go` 全套 |
| `javajdt/symbols.go:134-196` LSP kind → NodeType switch | L134-196 | 同模式，但 kind 映射按 rust-analyzer 行为 |
| `javajdt/symbols.go:286-293` isDocumentSymbolContainer | L286-293 | 同模式（CLASS/INTERFACE/ENUM → STRUCT/ENUM/MODULE/IMPL） |
| `javajdt/symbols.go:83-85` PARAMETER 条件分支（METHOD 内 Variable） | L83-85 | 同模式（FUNCTION/METHOD 内 Variable） |

## LSP SymbolKind 标准映射（待 codex 实测确认）

| Rust 语法对象 | LSP Kind | 目标 NodeType |
|---|---|---|
| struct | 23 (Struct) | STRUCT |
| enum | 10 (Enum) | ENUM |
| trait | 5 (Class)？或 11 (Interface)？ | INTERFACE |
| fn (free function) | 12 (Function) | FUNCTION |
| method (in impl) | 6 (Method) | METHOD |
| field | 8 (Field) | FIELD |
| enum variant | 22 (EnumMember) | CONSTANT |
| const | 14 (Constant) | CONSTANT |
| static | 13 (Variable) | VARIABLE 或 CONSTANT |
| mod | 2 (Module) | MODULE |
| type alias | 5 (Class)？ | 暂归 TYPE_PARAM？或新增 TYPE_ALIAS（不在 ADR-0001 词表）→ 跳过 |
| 泛型参数 `<T>` | 26 (TypeParameter)? | TYPE_PARAM |
| impl 块 | 5 (Class)? | 跳过（语义已在 struct/trait） |

## 已知问题

- rust-analyzer 跟 jdt.ls 一样可能在缺 valid Cargo.toml 时降级到 isolated 模式 → fixture 必须确保 Cargo.toml + workspace 完整
- LSP detail 字段 rust-analyzer 给的格式与 jdt.ls 不同（Rust 是 `fn foo(x: i32) -> String`，Java 是 `(int) : String`）→ 但 W8 不解析 detail，留给 W9 signatures 阶段

## fixture 现状

```
example/testdata/rust-spike/
├── Cargo.toml
└── src/
    └── main.rs    （≤51 行，简单 fn）
```

W8 需扩展到至少：`Cargo.toml` + `src/{lib.rs,main.rs,models/mod.rs,models/user.rs,traits.rs}`，覆盖 STRUCT/ENUM/TRAIT/FUNCTION/METHOD/FIELD/CONSTANT/MODULE/TYPE_PARAM 全部 ≥10 种。
