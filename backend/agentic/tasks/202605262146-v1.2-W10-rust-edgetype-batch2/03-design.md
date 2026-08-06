# 03-设计：v1.2 W10 — Rust EdgeType batch 2

> task-id：202605262146-v1.2-W10-rust-edgetype-batch2

## 最终方案

镜像 Java W5：detail 解析（Tier 1）+ callHierarchy（Tier 1）+ regex（Tier 2）。

## 变更点

### 新增 `pkg/analyzer/rustanalyzer/signatures.go`

```go
package rustanalyzer

import (
    "regexp"
    "strconv"
    "strings"

    irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

// rust-analyzer fn detail: "fn(name: &str, age: u32) -> User"
//                          "fn(&self, other: &Self) -> bool"
//                          "fn(self) -> Self"
//                          "fn() -> Result<Vec<u8>, Error>"
// 注意：&self / &mut self / self 是 receiver 不是 ACCEPTS

var (
    reRustFnParams  = regexp.MustCompile(`^(?:pub\s+)?(?:async\s+)?(?:unsafe\s+)?fn\s*\(([^)]*)\)`)
    reRustFnReturn  = regexp.MustCompile(`\)\s*->\s*([\w&<>:,\s]+?)(?:\s+where\b|\s+\{|$)`)
    reRustFieldType = regexp.MustCompile(`^\s*:?\s*(.+?)\s*$`)  // field detail just the type
)

func parseMethodSignatures(nodes []*irv1.Node) []*irv1.Edge { ... }
func parseFieldSignatures(nodes []*irv1.Node) []*irv1.Edge { ... }
```

### 新增 `pkg/analyzer/rustanalyzer/callhierarchy.go`

直接镜像 `javajdt/callhierarchy.go`，把 file path / URI 类型保持一致。Rust 没有受 throws/panics 语义影响，更简单。

### 新增 `pkg/analyzer/rustanalyzer/heuristics.go`

```go
var (
    // <T: Bound1 + Bound2>
    reRustGenericBound = regexp.MustCompile(`<([^>]+)>`)
    
    // `where T: Bound1 + Bound2`
    reRustWhereClause = regexp.MustCompile(`where\s+([^{]+?)\s*(?:\{|$)`)
    
    // expr as TargetType
    reRustAsExpr = regexp.MustCompile(`\b(\w+)\s+as\s+(\w+(?:::\w+)*)`)
    
    // expr.into() / Type::from(...)
    reRustIntoCall = regexp.MustCompile(`\.into\(\)`)
    reRustFromCall = regexp.MustCompile(`(\w+(?:::\w+)*)::from\(`)
)

func parseGenericBounds(contents []byte, nodes []*irv1.Node) []*irv1.Edge // CONSTRAINS
func parseTypeAssertions(contents []byte, file *irv1.Node, nodes []*irv1.Node) []*irv1.Edge // TYPE_ASSERTS
func parseConversions(contents []byte, file *irv1.Node, nodes []*irv1.Node) []*irv1.Edge // CONVERTS_TO
```

### 修改 `analyzer.go`

在 documentSymbol 响应处理循环里追加：
```go
result.Edges = append(result.Edges, parseMethodSignatures(parseResult.Nodes)...)
result.Edges = append(result.Edges, parseFieldSignatures(parseResult.Nodes)...)
result.Edges = append(result.Edges, parseGenericBounds(contents, parseResult.Nodes)...)
result.Edges = append(result.Edges, parseTypeAssertions(contents, fileNode, parseResult.Nodes)...)
result.Edges = append(result.Edges, parseConversions(contents, fileNode, parseResult.Nodes)...)
```

外加（在文件循环外，因 callHierarchy 是 per-method LSP 调用）：
```go
for _, node := range parseResult.Nodes {
    if node.Type != irv1.NodeType_NODE_TYPE_METHOD && node.Type != irv1.NodeType_NODE_TYPE_FUNCTION {
        continue
    }
    lineStart, charStart := nodePositionRust(node)
    callCtx, cancelCall := lspTimeoutContext(ctx)
    edges, err := fetchRustOutgoingCalls(callCtx, client, rustFile, node, lineStart-1, charStart-1)
    cancelCall()
    if err != nil {
        log.Printf("rustanalyzer: callHierarchy %s %s: %v", rustFile, node.Id, err)
        continue
    }
    result.Edges = append(result.Edges, edges...)
}
```

`analyzerVersion = "rustanalyzer-w10"`。

## 边 properties 约定

- `parseMethodSignatures` / `parseFieldSignatures` / `fetchRustOutgoingCalls` → `provenance="static"`
- `parseGenericBounds` → `provenance="heuristic_rust_generic_bound_regex"`
- `parseTypeAssertions` → `provenance="heuristic_rust_as_regex"`
- `parseConversions` → `provenance="heuristic_rust_into_regex"`

## 验证

- 三连 PASS
- mock LSP server 响应 detail + prepareCallHierarchy + outgoingCalls 模拟
- analyzer_test.go 端到端 assert ≥12 unique EdgeType 累计

## 派单分工

- codex (default gpt-5.5 high, sandbox workspace-write)：在 worktree `feat/w10-rust-edges-batch2` 实施
- Claude（main）：合并 + ADR + commit
