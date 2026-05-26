# 03-方案设计：W4 Java EdgeType batch 1 实施

> task-id：202605270200-v1.2-W4-java-edgetype-batch1

---

## 1. Codex 双模型

| Track | Worktree | 模型 |
|---|---|---|
| A | `feat/v1.2-W4.spark` | gpt-5.3-codex-spark |
| B | `feat/v1.2-W4.gpt55h` | gpt-5.5 high |

Claude 选优。

## 2. 文件落点

```
pkg/analyzer/javajdt/
├── analyzer.go        (改: Analyze 加 edge 产出步骤)
├── symbols.go         (改: parseDocumentSymbols 同时返 Edges 容器+DEFINES+DECLARES)
├── imports.go         (new: parseImports → IMPORTS edges)
├── typehierarchy.go   (new: 用 LSP typeHierarchy 拿 IMPLEMENTS/EXTENDS)
├── edges_test.go      (new: 6 EdgeType 单测)
└── analyzer_test.go   (改: e2e 含 edges)
```

## 3. 实施分解

### 3.1 容器/DEFINES/DECLARES（不需新 LSP 请求）

改 `parseDocumentSymbols` 签名：

```go
type ParseResult struct {
    Nodes []*irv1.Node
    Edges []*irv1.Edge
    PackageName string
}

func parseDocumentSymbols(raw json.RawMessage, javaFile, rootDir string) (*ParseResult, error)
```

walk DocumentSymbol 时：
- 每发现 child symbol（class within class / method within class）→ 产 CONTAINS edge
- DEFINES：class → method/field（class.Kind=5 且 child.Kind in 6/8/9）
- DECLARES：file → top-level class/interface/enum（顶层 symbol 时）

实施：

```go
func walkSymbols(symbols []lspDocumentSymbol, parentID string, parentKind int, javaFile, pkgName string) (nodes []*irv1.Node, edges []*irv1.Edge) {
    for _, s := range symbols {
        node := mapSymbolToNode(s, javaFile, pkgName, parentID)
        if node == nil { continue }
        nodes = append(nodes, node)

        // Edge: parent → node
        if parentID != "" {
            edgeType := pickContainerEdge(parentKind, s.Kind)
            // class → method/field = DEFINES
            // class → inner class = CONTAINS
            // file → top class = DECLARES (parentID="" handled outside)
            if edgeType != irv1.EdgeType_EDGE_TYPE_UNSPECIFIED {
                edges = append(edges, &irv1.Edge{
                    SourceId: parentID,
                    TargetId: node.Id,
                    Type:     edgeType,
                    Properties: map[string]string{"provenance": "static"},
                })
            }
        }

        // recurse
        if hasChildren(s.Kind) {
            childNodes, childEdges := walkSymbols(s.Children, node.Id, s.Kind, javaFile, pkgName)
            nodes = append(nodes, childNodes...)
            edges = append(edges, childEdges...)
        }
    }
    return
}

func pickContainerEdge(parentKind, childKind int) irv1.EdgeType {
    switch parentKind {
    case 5: // Class
        if childKind == 5 || childKind == 11 || childKind == 10 {
            return EDGE_TYPE_CONTAINS  // inner class/interface/enum
        }
        return EDGE_TYPE_DEFINES  // method/field
    case 11: // Interface
        return EDGE_TYPE_DEFINES  // 抽象方法
    case 10: // Enum
        if childKind == 14 || childKind == 22 { return EDGE_TYPE_DEFINES }  // const member
        return EDGE_TYPE_DEFINES
    }
    return EDGE_TYPE_UNSPECIFIED
}
```

外层 Analyze：
- file → top-level class/interface/enum = DECLARES（用 javaFile id + top symbol id）
- package → file = CONTAINS（用 pkg id + file id）

### 3.2 IMPORTS（new file `imports.go`）

```go
// parseImports 用 regex 扫源文件 import 语句
// 返回 IMPORTS edges (source=file_id, target=external class qualified name)
func parseImports(javaFile, fileID string) ([]*irv1.Edge, error) {
    contents, err := os.ReadFile(javaFile)
    if err != nil { return nil, err }
    re := regexp.MustCompile(`(?m)^\s*import\s+(static\s+)?([a-zA-Z_$][\w.$]*)\s*;`)
    matches := re.FindAllStringSubmatch(string(contents), -1)
    var edges []*irv1.Edge
    for _, m := range matches {
        target := m[2]
        // wildcard import: java.util.* → target = pkg
        var targetID string
        var targetTypeHint string
        if strings.HasSuffix(target, ".*") {
            pkg := strings.TrimSuffix(target, ".*")
            targetID = "pkg:" + pkg
            targetTypeHint = "package"
        } else {
            targetID = "class:" + target
            targetTypeHint = "class"
        }
        edges = append(edges, &irv1.Edge{
            SourceId: fileID,
            TargetId: targetID,
            Type:     EDGE_TYPE_IMPORTS,
            Properties: map[string]string{
                "provenance":     "static",
                "is_static":      strconv.FormatBool(m[1] != ""),
                "target_kind":    targetTypeHint,
                "is_external":    "true",  // import 通常指外部 (W4 不分析项目内 vs 外部)
            },
        })
    }
    return edges, nil
}
```

### 3.3 IMPLEMENTS / EXTENDS（new file `typehierarchy.go`）

```go
// fetchTypeHierarchy 用 LSP typeHierarchy 拿 super types (IMPLEMENTS + EXTENDS)
func fetchTypeHierarchy(ctx context.Context, client *lsp.Client, javaFile string, classNode *irv1.Node) ([]*irv1.Edge, error) {
    // 1. prepare type hierarchy at class location
    prep, err := client.Request(ctx, "textDocument/prepareTypeHierarchy", map[string]any{
        "textDocument": map[string]any{"uri": "file://" + javaFile},
        "position": map[string]int{
            "line":      lineStart - 1,  // class declaration line
            "character": colStart,
        },
    })
    if err != nil { return nil, err }
    var items []TypeHierarchyItem
    if err := json.Unmarshal(prep, &items); err != nil { return nil, err }
    if len(items) == 0 { return nil, nil }

    // 2. supertypes
    supers, err := client.Request(ctx, "textDocument/typeHierarchy/supertypes", map[string]any{
        "item": items[0],
    })
    if err != nil { return nil, err }
    var superItems []TypeHierarchyItem
    if err := json.Unmarshal(supers, &superItems); err != nil { return nil, err }

    var edges []*irv1.Edge
    for _, s := range superItems {
        // Java: super class 用 EXTENDS, interface 用 IMPLEMENTS
        // s.Kind = 5 (Class) → EXTENDS; 11 (Interface) → IMPLEMENTS
        var edgeType irv1.EdgeType
        if s.Kind == 11 {
            edgeType = EDGE_TYPE_IMPLEMENTS
        } else {
            edgeType = EDGE_TYPE_EXTENDS
        }
        edges = append(edges, &irv1.Edge{
            SourceId: classNode.Id,
            TargetId: buildClassIDFromTypeHierarchyItem(s),
            Type:     edgeType,
            Properties: map[string]string{"provenance": "static"},
        })
    }
    return edges, nil
}
```

### 3.4 Analyze 主流程加 edge 产出

`analyzer.go Analyze` 改：

```go
for _, javaFile := range javaFiles {
    // didOpen + documentSymbol (W3 已实施)
    pr, err := parseDocumentSymbols(symbolRaw, javaFile, rootDir)  // 改返 ParseResult
    if err != nil { continue }
    result.Nodes = append(result.Nodes, pr.Nodes...)
    result.Edges = append(result.Edges, pr.Edges...)  // 容器/DEFINES/DECLARES

    // PACKAGE node + Package → File CONTAINS
    if pr.PackageName != "" {
        addPackageNode(result, pr.PackageName)
        result.Edges = append(result.Edges, &irv1.Edge{
            SourceId: "pkg:" + pr.PackageName,
            TargetId: fileID(javaFile),
            Type: EDGE_TYPE_CONTAINS,
            Properties: map[string]string{"provenance": "static"},
        })
    }

    // FILE → top-level CLASS DECLARES
    for _, n := range pr.Nodes {
        if isTopLevelType(n) {  // CLASS/INTERFACE/ENUM 在 file root
            result.Edges = append(result.Edges, &irv1.Edge{
                SourceId: fileID(javaFile),
                TargetId: n.Id,
                Type: EDGE_TYPE_DECLARES,
                Properties: map[string]string{"provenance": "static"},
            })
        }
    }

    // IMPORTS
    importEdges, _ := parseImports(javaFile, fileID(javaFile))
    result.Edges = append(result.Edges, importEdges...)

    // IMPLEMENTS / EXTENDS (per class)
    for _, n := range pr.Nodes {
        if n.Type == NODE_TYPE_CLASS || n.Type == NODE_TYPE_INTERFACE {
            edges, _ := fetchTypeHierarchy(ctx, client, javaFile, n)
            result.Edges = append(result.Edges, edges...)
        }
    }
}

// Metrics
result.Metrics.TotalEdges = int64(len(result.Edges))
result.Metrics.EdgesByType = countEdgesByType(result.Edges)
```

### 3.5 单测

`edges_test.go` 11+ case：
- CONTAINS: package → file / file → class（mock parseDocumentSymbols 输入）
- DEFINES: class → method, interface → method
- DECLARES: file → top class
- IMPORTS: regex 单测 (static / wildcard / 普通)
- IMPLEMENTS: typeHierarchy mock 返 Interface kind=11 → 验产 IMPLEMENTS
- EXTENDS: typeHierarchy mock 返 Class kind=5 → 验产 EXTENDS
- 不产违反 SHACL domain/range 的边

## 4. 选优合并标准

按 W3 经验：GPT-5.5 High 一次过 build/test 概率高。

## 5. 风险

| 风险 | 缓解 |
|---|---|
| typeHierarchy LSP 协议 jdt.ls 实施不完整 | mock 测试 + 真 jdt.ls 跑 W6 e2e 验证 |
| import 用 regex 漏 case（多行 import / 注释干扰）| W4 用 strict regex；W5 升级 java parser |
| 大文件 N 个 class × typeHierarchy = N 个 LSP 请求 | W4 串行；W14 加并发限制 |
| 双 codex 分歧 | 选 GPT-5.5 High |
