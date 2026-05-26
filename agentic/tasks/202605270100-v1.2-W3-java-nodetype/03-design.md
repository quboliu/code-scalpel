# 03-方案设计：W3 Java NodeType 实施

> task-id：202605270100-v1.2-W3-java-nodetype

---

## 1. Codex 双模型策略

| Track | Worktree | 模型 |
|---|---|---|
| A | `feat/v1.2-W3.spark` | `gpt-5.3-codex-spark` |
| B | `feat/v1.2-W3.gpt55h` | gpt-5.5 high |

跑同 prompt；Claude 选优。

## 2. 实施分解

### 2.1 文件列表

```
pkg/analyzer/javajdt/
├── analyzer.go          (改: Analyze 真实现，去 stub)
├── files.go             (new: Walk .java files)
├── symbols.go           (new: DocumentSymbol → NodeType)
├── symbols_test.go      (new: mock symbol kind map)
├── jdt_process.go       (已有)
├── analyzer_test.go     (改: e2e mock 验整流程)
```

### 2.2 Analyze 流程

```go
func (a *JdtAnalyzer) Analyze(ctx context.Context, rootDir string) (*irv1.AnalysisResult, error) {
    // 1. 起 jdt.ls 进程
    cmd, args, err := buildJdtCommand(a.cfg)
    if err != nil { return nil, err }
    client, err := lsp.NewClient(cmd, args)
    if err != nil { return nil, err }
    defer client.Close()

    // 2. Initialize
    rootURI := "file://" + rootDir
    if _, err := client.Initialize(ctx, rootURI, nil); err != nil { return nil, err }

    // 3. 等 workspace ready (W3 简化：sleep 5s + 假定 ready)
    // W4+ 用 progress notification 精准等
    select {
    case <-time.After(5 * time.Second):
    case <-ctx.Done(): return nil, ctx.Err()
    }

    // 4. Walk .java files
    javaFiles, err := walkJavaFiles(rootDir)
    if err != nil { return nil, err }

    // 5. 对每个 .java 发 didOpen + documentSymbol，收集 Nodes
    result := &irv1.AnalysisResult{
        Nodes:   []*irv1.Node{},
        Metrics: &irv1.AnalysisMetrics{},
    }

    // FILE node + PACKAGE node by directory
    pkgSet := make(map[string]bool)
    for _, javaFile := range javaFiles {
        // 5a. didOpen
        contents, _ := os.ReadFile(javaFile)
        if err := client.Notify("textDocument/didOpen", map[string]any{
            "textDocument": map[string]any{
                "uri":        "file://" + javaFile,
                "languageId": "java",
                "version":    1,
                "text":       string(contents),
            },
        }); err != nil { /* log; continue */ }

        // 5b. documentSymbol
        symbols, err := client.Request(ctx, "textDocument/documentSymbol", map[string]any{
            "textDocument": map[string]any{"uri": "file://" + javaFile},
        })
        if err != nil { /* log warning; skip file */ continue }

        // 5c. Parse → NodeType
        nodes, pkgName := parseDocumentSymbols(symbols, javaFile, rootDir)
        result.Nodes = append(result.Nodes, nodes...)

        // 5d. PACKAGE node (一次)
        if pkgName != "" && !pkgSet[pkgName] {
            result.Nodes = append(result.Nodes, &irv1.Node{
                Id:   "pkg:" + pkgName,
                Type: irv1.NodeType_NODE_TYPE_PACKAGE,
                Name: pkgName,
            })
            pkgSet[pkgName] = true
        }

        // 5e. FILE node
        result.Nodes = append(result.Nodes, &irv1.Node{
            Id:   "file:" + javaFile,
            Type: irv1.NodeType_NODE_TYPE_FILE,
            Name: filepath.Base(javaFile),
            Properties: map[string]string{"package": pkgName},
        })
    }

    // 6. Shutdown
    _ = client.Shutdown(ctx)

    // 7. Metrics
    result.Metrics.TotalNodes = int64(len(result.Nodes))
    result.Metrics.NodesByType = countNodesByType(result.Nodes)

    return result, nil
}
```

### 2.3 `parseDocumentSymbols` 实施

```go
// pkg/analyzer/javajdt/symbols.go
type lspDocumentSymbol struct {
    Name           string                `json:"name"`
    Detail         string                `json:"detail,omitempty"`
    Kind           int                   `json:"kind"`
    Range          lspRange              `json:"range"`
    SelectionRange lspRange              `json:"selectionRange"`
    Children       []lspDocumentSymbol   `json:"children,omitempty"`
}

type lspRange struct {
    Start lspPos `json:"start"`
    End   lspPos `json:"end"`
}

type lspPos struct {
    Line      int `json:"line"`
    Character int `json:"character"`
}

// parseDocumentSymbols: jdt.ls 可能返 DocumentSymbol[] (新) 或 SymbolInformation[] (旧)
// W3 仅处理 DocumentSymbol[] (jdt.ls 1.40+ 默认)
func parseDocumentSymbols(raw json.RawMessage, javaFile, rootDir string) (nodes []*irv1.Node, pkgName string) {
    var syms []lspDocumentSymbol
    if err := json.Unmarshal(raw, &syms); err != nil { return nil, "" }

    // package 从 file path 推断 (rootDir 下相对路径)
    rel, _ := filepath.Rel(rootDir, javaFile)
    pkgName = strings.ReplaceAll(filepath.Dir(rel), "/", ".")

    // walk symbols tree
    parentClass := ""
    var walk func(syms []lspDocumentSymbol, parentID string)
    walk = func(syms []lspDocumentSymbol, parentID string) {
        for _, s := range syms {
            node := mapSymbolToNode(s, javaFile, pkgName, parentClass)
            if node == nil { continue }
            nodes = append(nodes, node)
            if s.Kind == 5 || s.Kind == 10 || s.Kind == 11 { // Class/Enum/Interface
                walk(s.Children, node.Id)
            } else {
                walk(s.Children, parentID)
            }
        }
    }
    walk(syms, "")
    return
}

func mapSymbolToNode(s lspDocumentSymbol, javaFile, pkgName, parentID string) *irv1.Node {
    var nodeType irv1.NodeType
    var id string
    props := map[string]string{
        "file_path":  javaFile,
        "line_start": strconv.Itoa(s.Range.Start.Line + 1),
        "line_end":   strconv.Itoa(s.Range.End.Line + 1),
    }
    switch s.Kind {
    case 5: // Class
        nodeType = irv1.NodeType_NODE_TYPE_CLASS
        id = fmt.Sprintf("class:%s.%s", pkgName, s.Name)
    case 11: // Interface
        nodeType = irv1.NodeType_NODE_TYPE_INTERFACE
        id = fmt.Sprintf("iface:%s.%s", pkgName, s.Name)
    case 10: // Enum
        nodeType = irv1.NodeType_NODE_TYPE_ENUM
        id = fmt.Sprintf("enum:%s.%s", pkgName, s.Name)
    case 6, 9, 12: // Method / Constructor / Function
        nodeType = irv1.NodeType_NODE_TYPE_METHOD
        id = fmt.Sprintf("method:%s.%s", parentID, s.Name)
        if s.Kind == 9 { props["is_constructor"] = "true" }
    case 8: // Field
        nodeType = irv1.NodeType_NODE_TYPE_FIELD
        id = fmt.Sprintf("field:%s.%s", parentID, s.Name)
    case 13: // Variable
        nodeType = irv1.NodeType_NODE_TYPE_VARIABLE
        id = fmt.Sprintf("var:%s.%s", parentID, s.Name)
    case 14: // Constant
        nodeType = irv1.NodeType_NODE_TYPE_CONSTANT
        id = fmt.Sprintf("const:%s.%s", parentID, s.Name)
    case 22: // EnumMember
        nodeType = irv1.NodeType_NODE_TYPE_CONSTANT
        id = fmt.Sprintf("const:%s.%s", parentID, s.Name)
        props["is_enum_member"] = "true"
    default:
        return nil // skip unknown kinds
    }
    return &irv1.Node{
        Id:         id,
        Type:       nodeType,
        Name:       s.Name,
        Properties: props,
    }
}
```

PARAMETER 节点：通过 Method 的 children (kind=Variable + parent is Method) 识别。

### 2.4 单测覆盖

`symbols_test.go`：
- 10 case 覆盖 SymbolKind 1-14 + 22 映射到 NodeType
- 嵌套 Class > Method > Parameter 3 层树
- jdt.ls 真实回的 JSON sample 作 fixture

`analyzer_test.go` 扩展：
- mock LSP server 返预定义 documentSymbol JSON
- 验 Analyze() 返回 Nodes 数 + 类型分布

## 3. 选优合并标准

按 W1-W2 经验：
- 优先 GPT-5.5 High（更工整 + 严格 scope）
- spark 通常多做（W14 越界）— 避免

## 4. 时间预算

| Day | 内容 |
|---|---|
| D1 | 派 codex 双跑；同步 Claude 写 W3 sub-task 文档 |
| D2 | 等 codex；Claude 选优 + merge main |
| D3 | docker container 内真跑 java-spike Sample.java 验 6+ Node 产出 |
| D4 | 写 W3 收尾报告 + W3 闭环 |

总计 3-4 个工作日。

## 5. 风险

| 风险 | 缓解 |
|---|---|
| jdt.ls 5s sleep 等 ready 不够 | W3 试；W4 改为 progress notification 精准等 |
| LSP DocumentSymbol 返 SymbolInformation[] (旧格式) | 只支持新格式；旧的 log warning + skip |
| jdt.ls Java 21 + Java 8 项目兼容性 | jdt.ls 1.41.0 支持 8-21；不在 W3 测旧版本 |
| 千万级 .java 文件并发 | W3 串行（简单）；W14 加并发限制 |
