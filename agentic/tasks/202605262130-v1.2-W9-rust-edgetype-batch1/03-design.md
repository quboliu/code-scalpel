# 03-设计：v1.2 W9 — Rust EdgeType batch 1

> task-id：202605262130-v1.2-W9-rust-edgetype-batch1

## 最终方案

镜像 Java W4：Tier 1 边从 W8 emit 节点的 parent_id / 类型推导；Tier 2 边走源码 regex。

## 变更点

### 新增 `pkg/analyzer/rustanalyzer/edges.go`

```go
package rustanalyzer

import (
    irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

// containsEdges：基于 parent_id 派生 CONTAINS 边
// - mod → submod
// - struct/enum/trait → method/field/variant/typeparam
// - file → top-level mod
func containsEdges(nodes []*irv1.Node, fileNode *irv1.Node) []*irv1.Edge { ... }

// declaresEdges：file → top-level struct/enum/trait/fn (parent_id == "")
func declaresEdges(nodes []*irv1.Node, fileNode *irv1.Node) []*irv1.Edge { ... }

// implementsEdges / extendsEdges：源码 regex Tier 2
func implementsEdges(contents []byte, fileNode *irv1.Node, nodes []*irv1.Node) []*irv1.Edge { ... }
func extendsEdges(contents []byte, fileNode *irv1.Node, nodes []*irv1.Node) []*irv1.Edge { ... }
```

### 新增 `pkg/analyzer/rustanalyzer/imports.go`

```go
var reUseStmt = regexp.MustCompile(`^\s*(?:pub\s+)?use\s+([\w:]+(?:::\{[^}]+\}|::\*)?)\s*;`)

func parseImports(contents []byte, fileNode *irv1.Node) []*irv1.Edge {
    // emit IMPORTS edges with target = "use:<path>" string IDs
    // is_external = !strings.HasPrefix(path, "crate::") && !strings.HasPrefix(path, "self::") && !strings.HasPrefix(path, "super::")
}
```

### 修改 `analyzer.go`

在 documentSymbol 响应处理循环里追加：
```go
result.Edges = append(result.Edges, containsEdges(parseResult.Nodes, fileNode)...)
result.Edges = append(result.Edges, declaresEdges(parseResult.Nodes, fileNode)...)
result.Edges = append(result.Edges, parseImports(contents, fileNode)...)
result.Edges = append(result.Edges, implementsEdges(contents, fileNode, parseResult.Nodes)...)
result.Edges = append(result.Edges, extendsEdges(contents, fileNode, parseResult.Nodes)...)
```

analyzerVersion = `rustanalyzer-w9`。

### 单测

- `edges_test.go`：给定 W8 emit 出的 Node 数组（mock），assert containsEdges/declaresEdges 数量与方向
- `imports_test.go`：给定一组 use 语句字符串，assert 边产出
- `analyzer_test.go` 扩展：mock LSP 走通 + 文件含 use/impl/trait supertrait → 端到端 assert ≥5 EdgeType 种类

## Regex 详细规则

```
IMPLEMENTS:
  re = /^\s*impl(?:<[^>]+>)?\s+([\w:]+(?:<[^>]+>)?)\s+for\s+([\w:]+(?:<[^>]+>)?)/m
  group[1]=Trait, group[2]=Type → IMPLEMENTS(struct:<...>::Type → trait:<...>::Trait)

EXTENDS (supertrait):
  re = /^\s*(?:pub\s+)?trait\s+([\w]+)(?:<[^>]+>)?\s*:\s*([^{]+?)\s*(?:where|{)/m
  group[1]=Foo, group[2]=supers (split by '+') → EXTENDS(trait:<...>::Foo → trait:<...>::Super_i)

IMPORTS:
  re = /^\s*(?:pub\s+)?use\s+([\w:]+(?:::\{[^}]+\}|::\*)?)\s*;/m
  group[1]=path → IMPORTS(file → use:<path>)
```

Tier 2 边均带 `provenance=heuristic_rust_<kind>_regex`。

## 兼容性 / 回滚

- 不影响其他语言 analyzer
- 单 commit 即可 revert

## 派单分工

- codex（default gpt-5.5 high, sandbox workspace-write）：在 worktree `feat/w9-rust-edges-batch1` 实施
- Claude（main）：合并 + ADR + commit

## 验收

- 三连 PASS
- `rg "EdgeType_EDGE_TYPE_" pkg/analyzer/rustanalyzer --glob '*.go' --glob '!**/*_test.go' | sort -u | wc -l` ≥5
- ADR-0003 Rust EdgeType 5 行升级
