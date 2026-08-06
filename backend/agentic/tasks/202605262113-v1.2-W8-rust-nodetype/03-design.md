# 03-设计：v1.2 W8 — Rust NodeType 产出

> task-id：202605262113-v1.2-W8-rust-nodetype

## 候选方案

### 方案 A：镜像 javajdt/symbols.go（推荐）

直接复用 W3 模式：新建 `pkg/analyzer/rustanalyzer/symbols.go`，包含
- `parseDocumentSymbols(raw json.RawMessage, rustFile, rootDir string) (*ParseResult, error)`
- `mapSymbolToNode(sym lspDocumentSymbol, parent *irv1.Node, ...) *irv1.Node`
- LSP kind → NodeType switch
- 递归 walk children
- isDocumentSymbolContainer

**优点**：与 Java 端对称、维护成本低、PR review 上下文复用
**缺点**：rust-analyzer 行为差异（trait kind / impl 处理）需要在实现里 case-by-case 处理

### 方案 B：tree-sitter Rust grammar Tier 2 兜底

不走 LSP，用 tree-sitter 直接 parse `.rs`。
**否决**：违反 v1.2 sprint「换语义引擎」核心目标；留给 v1.3+ 作为低保底兜底。

### 方案 C：直接读 rust-analyzer 内部 syntax tree（rowan crate FFI）

技术可行但工程量爆炸。**否决**。

## 最终方案：A

## 变更点

### 新增 `pkg/analyzer/rustanalyzer/symbols.go`

```go
package rustanalyzer

import (
    "encoding/json"
    "path/filepath"
    "strconv"

    irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

// LSP SymbolKind constants (subset relevant to Rust)
const (
    lspKindFile          = 1
    lspKindModule        = 2
    lspKindNamespace     = 3
    lspKindClass         = 5
    lspKindMethod        = 6
    lspKindField         = 8
    lspKindEnum          = 10
    lspKindInterface     = 11
    lspKindFunction      = 12
    lspKindVariable      = 13
    lspKindConstant      = 14
    lspKindStruct        = 23
    lspKindEnumMember    = 22
    lspKindTypeParameter = 26
)

type lspDocumentSymbol struct {
    Name           string              `json:"name"`
    Detail         string              `json:"detail"`
    Kind           int                 `json:"kind"`
    Range          lspRange            `json:"range"`
    SelectionRange lspRange            `json:"selectionRange"`
    Children       []lspDocumentSymbol `json:"children"`
}

type lspRange struct { Start lspPos `json:"start"`; End lspPos `json:"end"` }
type lspPos   struct { Line int `json:"line"`; Character int `json:"character"` }

type ParseResult struct {
    Nodes      []*irv1.Node
    ModuleName string // crate-relative path, e.g. "models::user"
}

func parseDocumentSymbols(raw json.RawMessage, rustFile, rootDir string) (*ParseResult, error) { ... }
func mapSymbolToNode(sym lspDocumentSymbol, parent *irv1.Node, rustFile, rootDir string) *irv1.Node { ... }
```

### 修改 `analyzer.go`

- import symbols.go 路径
- 在 documentSymbol 响应处接入：
  ```go
  parseResult, err := parseDocumentSymbols(rawSymbols, rustFile, rootDir)
  if err != nil { log.Printf(...); continue }
  result.Nodes = append(result.Nodes, parseResult.Nodes...)
  // 也产 FILE 节点 + CONTAINS 边（CONTAINS 留给 W9，W8 只 emit Node）
  ```
- analyzerVersion = "rustanalyzer-w8"

### 新增 `symbols_test.go`

mock LSP server 给定包含 12 种 kind 的 documentSymbol fixture，assert：
- 至少 emit 10 NodeType 种类
- 嵌套：method/field 节点 parent_id 正确指向 struct/trait
- TypeParameter 节点 parent_id 指向 fn 或 struct

### 扩充 fixture `example/testdata/rust-spike/`

```
Cargo.toml                  # 必须 valid，rust-analyzer 才不会降级
src/
├── main.rs                 # fn main + use + 调用 lib
├── lib.rs                  # pub mod 声明
├── models/
│   ├── mod.rs              # pub use
│   └── user.rs             # struct User { name: String, age: u32 } + enum Role + const MAX_USERS
└── traits.rs               # trait Greeter { fn greet(&self, name: &str) -> String; } + impl + 泛型 fn 与 type alias
```

## 兼容性

- 不影响 Java/Go/Python/JS/TS analyzer
- 不影响 W7 单测（保持原有 mock 模式，新增独立 symbols_test.go）

## 回滚

revert 单 commit 即可（symbols.go + analyzer.go 改动 + fixture）。

## 验证方案

1. mock 单测：`go test ./pkg/analyzer/rustanalyzer/...` PASS，含 ≥10 NodeType assert
2. e2e（可选，W8 不强求；与 W11 e2e 一起跑）：docker 内真跑 rust-analyzer 拿 fixture snapshot
3. grep 实测：`rg "NodeType_NODE_TYPE_" pkg/analyzer/rustanalyzer --glob '*.go' --glob '!**/*_test.go'` 显示 ≥10 unique kinds
4. ADR-0003 更新：Rust 列对应 NodeType 标 ✅

## 派单分工

- **codex (default model, workspace-write)**：在 worktree `feat/w8-rust-nodetype` 实施全部代码 + 单测 + fixture
- **Claude (main)**：审阅 codex output → 合并到 main → 更新 ADR-0003 → commit
- **Explore**：已用于现状摸排（本设计已包含其产出）
