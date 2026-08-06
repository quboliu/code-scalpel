# 03-设计方案：v1.2 W5 — Java EdgeType batch 2

> task-id：202605260525-v1.2-W5-java-edgetype-batch2

---

## 1. 总体策略

按 [01-requirements.md §2.1](./01-requirements.md) 三层分级 + [02-current-state.md §2](./02-current-state.md) 扩展点。

**新增文件**：
- `pkg/analyzer/javajdt/signatures.go`（detail 解析）
- `pkg/analyzer/javajdt/callhierarchy.go`（LSP）
- `pkg/analyzer/javajdt/heuristics.go`（regex 启发）
- `pkg/analyzer/javajdt/signatures_test.go`
- `pkg/analyzer/javajdt/callhierarchy_test.go`
- `pkg/analyzer/javajdt/heuristics_test.go`

**修改文件**：
- `pkg/analyzer/javajdt/symbols.go`：加 lspKindTypeParameter + TYPE_PARAM 节点 + TYPE_PARAM_OF 边
- `pkg/analyzer/javajdt/analyzer.go`：Analyze 加 5 处 W5 边产出 + Metrics
- `pkg/analyzer/javajdt/analyzer_test.go`：mock LSP 加 callHierarchy
- `example/testdata/java-spike/Sample.java`：升级 fixture
- `docs/adr/0003-vocabulary-coverage-matrix.md`：Java 列 9 项 EdgeType + 1 NodeType 标记升级 + version bump
- `pkg/analyzer/javajdt/analyzer.go`：`analyzerVersion = "javajdt-w5"`

---

## 2. Task 1 — `symbols.go` 改

### 2.1 加常量

```go
const (
    // ... 已有 W4 常量 ...
    lspKindTypeParameter = 26
)
```

### 2.2 `mapSymbolToNode` 加分支

```go
case lspKindTypeParameter:
    // parentID 必填（TYPE_PARAM 不应在顶层出现）
    if parentID == "" {
        return nil
    }
    nodeID := fmt.Sprintf("typeparam:%s.%s", parentID, s.Name)
    props["entity_kind"] = "type_param"
    return &irv1.Node{
        Id:         nodeID,
        Type:       irv1.NodeType_NODE_TYPE_TYPE_PARAM,
        Name:       s.Name,
        Properties: props,
    }
```

### 2.3 `walkSymbols` 加 TYPE_PARAM_OF 产边

在产 CONTAINS/DEFINES 边的同一逻辑块旁：

```go
if symbol.Kind == lspKindTypeParameter && parentID != "" {
    result.Edges = append(result.Edges, staticEdge(node.Id, parentID, irv1.EdgeType_EDGE_TYPE_TYPE_PARAM_OF))
}
```

注意：TYPE_PARAM_OF 的 source 是 TYPE_PARAM，target 是 parent（class/method），与 CONTAINS 方向相反。

### 2.4 `isDocumentSymbolContainer` 不变（TYPE_PARAM 不是容器）。

### 2.5 `pickContainerEdge` 不变（kind=26 进 walkSymbols 单独分支处理，不走 CONTAINS/DEFINES）。

---

## 3. Task 2 — `signatures.go` 新文件

### 3.1 入口

```go
package javajdt

import (
    "regexp"
    "strings"

    irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

// parseMethodSignatures 从 method DocumentSymbol detail 解析 ACCEPTS / RETURNS / PANICS_WITH 边
func parseMethodSignatures(nodes []*irv1.Node) []*irv1.Edge {
    var edges []*irv1.Edge
    for _, n := range nodes {
        if n.Type != irv1.NodeType_NODE_TYPE_METHOD {
            continue
        }
        detail := n.Properties["detail"]
        if detail == "" {
            continue
        }
        edges = append(edges, accepts(n, detail)...)
        if e := returns(n, detail); e != nil {
            edges = append(edges, e)
        }
        edges = append(edges, panicsWith(n, detail)...)
    }
    return edges
}

// parseFieldSignatures: field detail = " : Logger" → FIELD_OF_TYPE
func parseFieldSignatures(nodes []*irv1.Node) []*irv1.Edge {
    var edges []*irv1.Edge
    for _, n := range nodes {
        if n.Type != irv1.NodeType_NODE_TYPE_FIELD {
            continue
        }
        if e := fieldOfType(n); e != nil {
            edges = append(edges, e)
        }
    }
    return edges
}
```

### 3.2 detail 解析 regex（已实测稳定）

```go
var (
    // method signature: (params) : returnType throws Ex1, Ex2
    reMethodParams  = regexp.MustCompile(`^\(([^)]*)\)`)
    reMethodReturn  = regexp.MustCompile(`\)\s*:\s*([\w.\[\]<>,?\s]+?)(?:\s+throws\b|$)`)
    reMethodThrows  = regexp.MustCompile(`throws\s+(.+)$`)
    reFieldType     = regexp.MustCompile(`^\s*:\s*([\w.\[\]<>,?\s]+)$`)
    reTypeIdentifier = regexp.MustCompile(`^[\w.]+`)
)
```

### 3.3 ACCEPTS 实施

```go
func accepts(method *irv1.Node, detail string) []*irv1.Edge {
    m := reMethodParams.FindStringSubmatch(detail)
    if len(m) < 2 || strings.TrimSpace(m[1]) == "" {
        return nil
    }
    paramTypes := splitParamTypes(m[1])  // balance 泛型逗号
    var edges []*irv1.Edge
    for i, t := range paramTypes {
        targetID := canonicalTypeID(t)
        if targetID == "" {
            continue
        }
        e := &irv1.Edge{
            Id:         fmt.Sprintf("edge:%s->%s:accepts:%d", method.Id, targetID, i),
            SourceId:   method.Id,
            TargetId:   targetID,
            Type:       irv1.EdgeType_EDGE_TYPE_ACCEPTS,
            Properties: map[string]string{
                "provenance":  "static",
                "param_index": strconv.Itoa(i),
            },
        }
        if isExternal(t) {
            e.Properties["is_external"] = "true"
        }
        edges = append(edges, e)
    }
    return edges
}
```

### 3.4 RETURNS 实施

```go
func returns(method *irv1.Node, detail string) *irv1.Edge {
    m := reMethodReturn.FindStringSubmatch(detail)
    if len(m) < 2 {
        return nil
    }
    t := strings.TrimSpace(m[1])
    if t == "" || t == "void" {
        return nil  // void 不产边
    }
    targetID := canonicalTypeID(t)
    if targetID == "" {
        return nil
    }
    return &irv1.Edge{
        Id:       fmt.Sprintf("edge:%s->%s:returns", method.Id, targetID),
        SourceId: method.Id,
        TargetId: targetID,
        Type:     irv1.EdgeType_EDGE_TYPE_RETURNS,
        Properties: map[string]string{
            "provenance":  "static",
            "is_external": strconv.FormatBool(isExternal(t)),
        },
    }
}
```

### 3.5 PANICS_WITH 实施

```go
func panicsWith(method *irv1.Node, detail string) []*irv1.Edge {
    m := reMethodThrows.FindStringSubmatch(detail)
    if len(m) < 2 {
        return nil
    }
    excTypes := strings.Split(m[1], ",")
    var edges []*irv1.Edge
    for _, t := range excTypes {
        t = strings.TrimSpace(t)
        if t == "" {
            continue
        }
        targetID := canonicalTypeID(t)
        if targetID == "" {
            continue
        }
        edges = append(edges, &irv1.Edge{
            Id:       fmt.Sprintf("edge:%s->%s:panics_with", method.Id, targetID),
            SourceId: method.Id,
            TargetId: targetID,
            Type:     irv1.EdgeType_EDGE_TYPE_PANICS_WITH,
            Properties: map[string]string{
                "provenance":  "static",
                "is_external": strconv.FormatBool(isExternal(t)),
            },
        })
    }
    return edges
}
```

### 3.6 FIELD_OF_TYPE 实施

```go
func fieldOfType(field *irv1.Node) *irv1.Edge {
    detail := field.Properties["detail"]
    m := reFieldType.FindStringSubmatch(detail)
    if len(m) < 2 {
        return nil
    }
    t := strings.TrimSpace(m[1])
    if t == "" {
        return nil
    }
    targetID := canonicalTypeID(t)
    if targetID == "" {
        return nil
    }
    return &irv1.Edge{
        Id:       fmt.Sprintf("edge:%s->%s:field_of_type", field.Id, targetID),
        SourceId: field.Id,
        TargetId: targetID,
        Type:     irv1.EdgeType_EDGE_TYPE_FIELD_OF_TYPE,
        Properties: map[string]string{
            "provenance":  "static",
            "is_external": strconv.FormatBool(isExternal(t)),
        },
    }
}
```

### 3.7 辅助函数

```go
// splitParamTypes 按逗号拆形参，balance 泛型嵌套
func splitParamTypes(s string) []string {
    var out []string
    depth := 0
    start := 0
    for i, r := range s {
        switch r {
        case '<', '(':
            depth++
        case '>', ')':
            depth--
        case ',':
            if depth == 0 {
                out = append(out, strings.TrimSpace(s[start:i]))
                start = i + 1
            }
        }
    }
    if start < len(s) {
        last := strings.TrimSpace(s[start:])
        if last != "" {
            out = append(out, last)
        }
    }
    // 每项可能是 "Type name" 或仅 "Type"
    for i, p := range out {
        p = stripParamName(p)  // jdt.ls detail 通常只有类型，但稳健起见去 trailing identifier
        out[i] = p
    }
    return out
}

// stripParamName: "Logger logger" → "Logger"；"List<String> xs" → "List<String>"
func stripParamName(s string) string {
    // 找最后一个非泛型边界的空白
    depth := 0
    for i := len(s) - 1; i >= 0; i-- {
        switch s[i] {
        case '>':
            depth++
        case '<':
            depth--
        case ' ':
            if depth == 0 {
                return strings.TrimSpace(s[:i])
            }
        }
    }
    return s
}

// canonicalTypeID: 把 Java 类型名 → entity id
// "String"        → "class:java.lang.String" (best-effort 标准库)
// "List<String>"  → "class:java.util.List"  (擦除泛型)
// "Logger"        → "class:Logger" (fallback；若 fixture 同包内会被 SHACL fix 跨包补)
// 简化版：W5 不做完整 import 解析；只做：
//   - java.lang.* 短名 → 全限定
//   - 含 '.' 视为已限定
//   - 其余视为同包（用 fileNode 所在 package 前缀；signatures.go 拿不到 package，先回退用短名 "class:<name>" + is_external=false）
func canonicalTypeID(t string) string {
    t = strings.TrimSpace(t)
    if t == "" {
        return ""
    }
    // 去泛型
    if idx := strings.Index(t, "<"); idx > 0 {
        t = t[:idx]
    }
    // 去数组 []
    t = strings.TrimSuffix(t, "[]")
    if t == "" {
        return ""
    }
    if isPrimitive(t) {
        return "primitive:" + t
    }
    if knownStdShort(t) {  // String / Object / Integer / RuntimeException / Exception / Throwable / ...
        return "class:java.lang." + t
    }
    if strings.Contains(t, ".") {
        return "class:" + t
    }
    return "class:" + t
}

func isExternal(t string) bool {
    // 简化：去泛型/数组后，java.lang 视为 external；其余依赖 SHACL 后续解析
    t = strings.TrimSpace(t)
    if idx := strings.Index(t, "<"); idx > 0 {
        t = t[:idx]
    }
    t = strings.TrimSuffix(t, "[]")
    return isPrimitive(t) || knownStdShort(t) || strings.HasPrefix(t, "java.")
}

func isPrimitive(t string) bool {
    switch t {
    case "void", "boolean", "byte", "char", "short", "int", "long", "float", "double":
        return true
    }
    return false
}

func knownStdShort(t string) bool {
    switch t {
    case "String", "Object", "Integer", "Long", "Boolean", "Byte", "Short", "Float", "Double",
        "Character", "Number", "Throwable", "Exception", "RuntimeException", "Error",
        "Class", "System", "Thread", "Runnable":
        return true
    }
    return false
}
```

---

## 4. Task 3 — `callhierarchy.go` 新文件

### 4.1 入口

```go
package javajdt

import (
    "context"
    "encoding/json"
    "fmt"
    "log"
    "net/url"
    "strconv"
    "strings"

    "github.com/quboliu/code-scalpel/backend/pkg/analyzer/lsp"
    irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

type lspCallHierarchyItem struct {
    Name           string   `json:"name"`
    Kind           int      `json:"kind"`
    Detail         string   `json:"detail,omitempty"`
    URI            string   `json:"uri"`
    Range          lspRange `json:"range"`
    SelectionRange lspRange `json:"selectionRange"`
    Data           json.RawMessage `json:"data,omitempty"`
}

type lspOutgoingCall struct {
    To         lspCallHierarchyItem `json:"to"`
    FromRanges []lspRange           `json:"fromRanges"`
}

// fetchOutgoingCalls 对 method node 调 LSP prepareCallHierarchy + outgoingCalls → CALLS edges
func fetchOutgoingCalls(ctx context.Context, client *lsp.Client, javaFile string, method *irv1.Node, line, col int) ([]*irv1.Edge, error) {
    uri := &url.URL{Scheme: "file", Path: javaFile}
    rawPrep, err := client.Request(ctx, "textDocument/prepareCallHierarchy", map[string]any{
        "textDocument": map[string]string{"uri": uri.String()},
        "position":     map[string]int{"line": line, "character": col},
    })
    if err != nil {
        return nil, fmt.Errorf("prepareCallHierarchy: %w", err)
    }
    var items []lspCallHierarchyItem
    if err := json.Unmarshal(rawPrep, &items); err != nil {
        return nil, fmt.Errorf("decode prepareCallHierarchy: %w", err)
    }
    var edges []*irv1.Edge
    for _, item := range items {
        rawOut, err := client.Request(ctx, "callHierarchy/outgoingCalls", map[string]any{"item": item})
        if err != nil {
            log.Printf("javajdt: outgoingCalls %s %s: %v", javaFile, method.Id, err)
            continue
        }
        var calls []lspOutgoingCall
        if err := json.Unmarshal(rawOut, &calls); err != nil {
            log.Printf("javajdt: decode outgoingCalls %s %s: %v", javaFile, method.Id, err)
            continue
        }
        for _, c := range calls {
            targetID := callTargetID(c.To)
            if targetID == "" {
                continue
            }
            edges = append(edges, &irv1.Edge{
                Id:       fmt.Sprintf("edge:%s->%s:calls", method.Id, targetID),
                SourceId: method.Id,
                TargetId: targetID,
                Type:     irv1.EdgeType_EDGE_TYPE_CALLS,
                Properties: map[string]string{
                    "provenance":  "static",
                    "is_external": strconv.FormatBool(isExternalURI(c.To.URI, javaFile)),
                },
            })
        }
    }
    return edges, nil
}

// callTargetID: CallHierarchyItem → entity id
//   uri in fixture → method:class:<pkg.Class>.<name>
//   uri not in fixture → method:class:<best-effort>.<name>
func callTargetID(item lspCallHierarchyItem) string {
    if item.Name == "" {
        return ""
    }
    // detail 通常含 enclosing class, e.g. "Logger.log(String) : void"
    cls := ""
    if item.Detail != "" {
        if idx := strings.Index(item.Detail, "."); idx > 0 {
            cls = strings.TrimSpace(item.Detail[:idx])
        }
    }
    if cls == "" {
        return fmt.Sprintf("method:class:%s", item.Name)
    }
    return fmt.Sprintf("method:class:%s.%s", cls, item.Name)
}

func isExternalURI(callee, current string) bool {
    if !strings.HasPrefix(callee, "file://") {
        return true
    }
    return !strings.HasPrefix(callee, "file://"+current)
}
```

### 4.2 在 analyzer.go 调用

```go
// 在每个 javaFile 的 documentSymbol loop 内、TypeHierarchy 之后：
for _, n := range parse.Nodes {
    if n.Type != irv1.NodeType_NODE_TYPE_METHOD {
        continue
    }
    lineS, _ := strconv.Atoi(n.Properties["line_start"])
    colS, _ := strconv.Atoi(n.Properties["column_start"])
    callCtx, cancel := context.WithTimeout(ctx, lspRequestTimeout)
    callEdges, err := fetchOutgoingCalls(callCtx, client, javaFile, n, lineS-1, colS-1)
    cancel()
    if err != nil {
        log.Printf("javajdt: callHierarchy %s %s: %v", javaFile, n.Id, err)
        continue
    }
    result.Edges = append(result.Edges, callEdges...)
}
```

---

## 5. Task 4 — `heuristics.go` 新文件

### 5.1 入口

```go
package javajdt

import (
    "fmt"
    "regexp"
    "strings"

    irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

var (
    // <T extends Comparable<T>> / <T extends Foo & Bar>
    reGenericBounds = regexp.MustCompile(`<\s*(\w+)\s+extends\s+([\w.<>\[\],&\s]+?)\s*>`)
    // (Type) expr — cast；要求大写开头，避免误抓方法调用括号
    reCastExpr = regexp.MustCompile(`\(\s*([A-Z][\w.<>\[\]]*)\s*\)\s*[\w(]`)
)

// parseGenericBounds: 扫所有 class/interface/method node 的 detail，产 CONSTRAINS 边
//   source = TYPE_PARAM 节点（已在 W5 Task 1 产）
//   target = bound 类型
func parseGenericBounds(nodes []*irv1.Node) []*irv1.Edge {
    // 建 TYPE_PARAM 索引：parent_id + name → TYPE_PARAM node id
    typeParamByParent := map[string]*irv1.Node{}
    for _, n := range nodes {
        if n.Type == irv1.NodeType_NODE_TYPE_TYPE_PARAM {
            key := n.Properties["parent_id"] + "::" + n.Name
            typeParamByParent[key] = n
        }
    }
    var edges []*irv1.Edge
    for _, host := range nodes {
        if host.Type != irv1.NodeType_NODE_TYPE_CLASS &&
            host.Type != irv1.NodeType_NODE_TYPE_INTERFACE &&
            host.Type != irv1.NodeType_NODE_TYPE_METHOD {
            continue
        }
        detail := host.Properties["detail"]
        if detail == "" {
            continue
        }
        for _, m := range reGenericBounds.FindAllStringSubmatch(detail, -1) {
            if len(m) < 3 {
                continue
            }
            tp, ok := typeParamByParent[host.Id+"::"+m[1]]
            if !ok {
                continue
            }
            // m[2] 可能是 "Comparable<T>" / "Foo & Bar"
            for _, bound := range strings.Split(m[2], "&") {
                bound = strings.TrimSpace(bound)
                targetID := canonicalTypeID(bound)
                if targetID == "" {
                    continue
                }
                edges = append(edges, &irv1.Edge{
                    Id:       fmt.Sprintf("edge:%s->%s:constrains", tp.Id, targetID),
                    SourceId: tp.Id,
                    TargetId: targetID,
                    Type:     irv1.EdgeType_EDGE_TYPE_CONSTRAINS,
                    Properties: map[string]string{
                        "provenance":  "heuristic_java_generic_bound",
                        "is_external": "true",
                    },
                })
            }
        }
    }
    return edges
}

// parseCastExprs: 扫源码产 TYPE_ASSERTS + CONVERTS_TO（双产）
//   source = enclosing method（用最近 method node by line range；W5 简化：附到 file-level，W6 补 enclosing）
//   target = cast 类型
func parseCastExprs(source []byte, fileNode *irv1.Node, methodNodes []*irv1.Node) []*irv1.Edge {
    var edges []*irv1.Edge
    lines := strings.Split(string(source), "\n")
    for lineIdx, line := range lines {
        for _, m := range reCastExpr.FindAllStringSubmatch(line, -1) {
            if len(m) < 2 {
                continue
            }
            t := m[1]
            targetID := canonicalTypeID(t)
            if targetID == "" {
                continue
            }
            // 找 enclosing method（line+1 落在 method range 内）
            host := enclosingMethod(methodNodes, lineIdx+1)
            if host == nil {
                host = fileNode  // 顶级表达式（罕见）
            }
            for _, et := range []irv1.EdgeType{
                irv1.EdgeType_EDGE_TYPE_TYPE_ASSERTS,
                irv1.EdgeType_EDGE_TYPE_CONVERTS_TO,
            } {
                edges = append(edges, &irv1.Edge{
                    Id:       fmt.Sprintf("edge:%s->%s:%d:%s", host.Id, targetID, lineIdx+1, et.String()),
                    SourceId: host.Id,
                    TargetId: targetID,
                    Type:     et,
                    Properties: map[string]string{
                        "provenance":  "heuristic_java_cast_regex",
                        "line":        strconv.Itoa(lineIdx + 1),
                        "is_external": strconv.FormatBool(isExternal(t)),
                    },
                })
            }
        }
    }
    return edges
}

func enclosingMethod(methods []*irv1.Node, line int) *irv1.Node {
    for _, m := range methods {
        if m.Type != irv1.NodeType_NODE_TYPE_METHOD {
            continue
        }
        s, _ := strconv.Atoi(m.Properties["line_start"])
        e, _ := strconv.Atoi(m.Properties["line_end"])
        if line >= s && line <= e {
            return m
        }
    }
    return nil
}
```

---

## 6. Task 5 — `analyzer.go` Analyze 修改

### 6.1 在 `result.Edges = append(...)` 6 处 hook 之后追加

```go
// W5: detail-based edges (Tier 1)
result.Edges = append(result.Edges, parseMethodSignatures(parse.Nodes)...)
result.Edges = append(result.Edges, parseFieldSignatures(parse.Nodes)...)

// W5: generic bounds (Tier 2)
result.Edges = append(result.Edges, parseGenericBounds(parse.Nodes)...)

// W5: cast exprs (Tier 2) — 需源码
src, err := os.ReadFile(javaFile)
if err == nil {
    result.Edges = append(result.Edges, parseCastExprs(src, fileNode, parse.Nodes)...)
}

// W5: callHierarchy (Tier 1)
for _, n := range parse.Nodes {
    if n.Type != irv1.NodeType_NODE_TYPE_METHOD {
        continue
    }
    lineS, _ := strconv.Atoi(n.Properties["line_start"])
    colS, _ := strconv.Atoi(n.Properties["column_start"])
    callCtx, cancel := context.WithTimeout(ctx, lspRequestTimeout)
    callEdges, err := fetchOutgoingCalls(callCtx, client, javaFile, n, lineS-1, colS-1)
    cancel()
    if err != nil {
        log.Printf("javajdt: callHierarchy %s %s: %v", javaFile, n.Id, err)
        continue
    }
    result.Edges = append(result.Edges, callEdges...)
}
```

### 6.2 改 analyzerVersion

```go
const analyzerVersion = "javajdt-w5"
```

### 6.3 Metrics 累加

W4 已实现 EdgesByType；W5 仅扩展统计范围。

---

## 7. Task 6 — fixture 升级

`example/testdata/java-spike/Sample.java`：

```java
package com.example;

public class UserService<T extends Comparable<T>> implements Repository {
    private final Logger logger;
    public UserService(Logger logger) {
        this.logger = logger;
    }
    public T save(T entity) throws RuntimeException {
        return entity;
    }
    public String greet(String name) {
        logger.log(name);
        Object o = (Object) name;
        return "hello " + name;
    }
}

interface Repository {
    Object save(Object o);
}

interface Logger {
    void log(String msg);
}
```

注：W3/W4 测试不依赖具体 fixture 内容（用 mock LSP），fixture 升级仅服务 W6 e2e。

---

## 8. Task 7 — 单测

### 8.1 `signatures_test.go`

| 测试函数 | 覆盖项 |
|---|---|
| `TestParseMethodSignaturesAccepts` | `(Logger)` / `(String, int)` / `(T)` / `()` (空) |
| `TestParseMethodSignaturesReturns` | `: T` / `: void`（跳）/ `: List<String>` / `: String[]` |
| `TestParseMethodSignaturesPanicsWith` | `throws RuntimeException` / `throws IOException, SQLException` / 无 throws（跳）|
| `TestParseFieldSignaturesFieldOfType` | `: Logger` / `: List<String>` / 空 detail（跳）|
| `TestSplitParamTypesGenericBalance` | `Map<K, V>, String` 不被逗号拆乱 |
| `TestCanonicalTypeID` | String → class:java.lang.String / Logger → class:Logger / int → primitive:int |

### 8.2 `callhierarchy_test.go`

mock LSP server：
- `case "textDocument/prepareCallHierarchy"` → 返 1 个 item
- `case "callHierarchy/outgoingCalls"` → 返 2 个 OutgoingCall
- 验返 2 条 CALLS 边 + provenance=static + is_external 正确

### 8.3 `heuristics_test.go`

| 测试 | 覆盖 |
|---|---|
| `TestParseGenericBoundsSimple` | `<T extends Comparable<T>>` → 1 CONSTRAINS |
| `TestParseGenericBoundsMulti` | `<T extends Foo & Bar>` → 2 CONSTRAINS |
| `TestParseCastExprsBasic` | `(Object) name` → 1 TYPE_ASSERTS + 1 CONVERTS_TO（双产）|
| `TestParseCastExprsLowercase` | `(int) x`（lowercase 字母开头）→ 不匹配（W5 限制大写）|
| `TestParseCastExprsEnclosingMethod` | cast 在 greet method 内 → source = method:com.example.UserService.greet |

### 8.4 `symbols_test.go` 扩展

TYPE_PARAM + TYPE_PARAM_OF case：

```go
// mock DocumentSymbol with kind=26 TypeParameter child of kind=5 Class
// 验产 1 TYPE_PARAM node + 1 TYPE_PARAM_OF edge
// edge.source = typeparam id, edge.target = class id, provenance=static
```

### 8.5 `analyzer_test.go` 扩展 mock LSP

加：
- `case "textDocument/prepareCallHierarchy"` 返 mocked item
- `case "callHierarchy/outgoingCalls"` 返 mocked OutgoingCall[]

e2e 验：result.Edges ≥ 10（含 W4 6 项 + W5 至少 4 项核心）。

---

## 9. ADR-0003 升级

`docs/adr/0003-vocabulary-coverage-matrix.md` Java 列改：

| 行 | 改前 | 改后 |
|---|---|---|
| TYPE_PARAM | ❌ | ✅ |
| TYPE_PARAM_OF | ❌ | ✅ |
| CONSTRAINS | ❌ | ⚠️（regex heuristic） |
| ACCEPTS | ❌ | ✅ |
| RETURNS | ❌ | ✅ |
| FIELD_OF_TYPE | ❌ | ✅ |
| CALLS | ❌ | ✅ |
| PANICS_WITH | ❌ | ⚠️（throws 子句，partial）|
| TYPE_ASSERTS | ❌ | ⚠️（regex heuristic）|
| CONVERTS_TO | ❌ | ⚠️（regex heuristic）|

末尾 history 加 v0.3.0 行：`Java 列 W5 升级：+1 NodeType (TYPE_PARAM) + 6 EdgeType 升 ✅ + 3 EdgeType 升 ⚠️ heuristic`。

---

## 10. 验证

```bash
cd /home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel
GOCACHE=/tmp/go-build-cache /usr/local/go/bin/go build ./pkg/analyzer/javajdt/...
GOCACHE=/tmp/go-build-cache /usr/local/go/bin/go test ./pkg/analyzer/javajdt/... -v -count=1
GOCACHE=/tmp/go-build-cache /usr/local/go/bin/go vet ./pkg/analyzer/javajdt/...
```

---

## 11. 兼容性 / 回滚

- W5 仅扩展 javajdt 子包；不动 Analyzer interface、Registry、Router、config、其他 analyzer
- JavaEngine flag 仍 default false；启用前不影响 v1.1 stack
- 回滚：`git revert <W5 commit>` 即可，W4 不受影响

---

## 12. Commit message 模板

```text
feat(analyzer): v1.2 W5 — Java EdgeType batch 2 (CALLS/ACCEPTS/RETURNS/
                                                  FIELD_OF_TYPE/PANICS_WITH/
                                                  TYPE_PARAM_OF/CONSTRAINS/
                                                  TYPE_ASSERTS/CONVERTS_TO)
                                                + TYPE_PARAM 节点

W4 完成 6 EdgeType 容器/类型层级；W5 加 9 EdgeType + 1 NodeType：

Tier 1 (jdt 铁证 static):
- TYPE_PARAM 节点 (DocumentSymbol kind=26)
- TYPE_PARAM_OF (TYPE_PARAM → 父 Class/Method)
- ACCEPTS / RETURNS / FIELD_OF_TYPE (DocumentSymbol detail 解析)
- CALLS (LSP prepareCallHierarchy + outgoingCalls)
- PANICS_WITH (method detail throws 子句)

Tier 2 (regex heuristic):
- CONSTRAINS (<T extends X> regex; provenance=heuristic_java_generic_bound)
- TYPE_ASSERTS / CONVERTS_TO (cast regex; provenance=heuristic_java_cast_regex;
  cast 双产，语义上既是断言又是转换)

实施:
- symbols.go: 加 lspKindTypeParameter; walkSymbols 产 TYPE_PARAM + TYPE_PARAM_OF
- signatures.go (new): parseMethodSignatures + parseFieldSignatures
- callhierarchy.go (new): fetchOutgoingCalls LSP 协议
- heuristics.go (new): parseGenericBounds + parseCastExprs
- analyzer.go: Analyze 加 5 处 W5 边产出 + analyzerVersion=javajdt-w5
- {signatures,callhierarchy,heuristics,symbols,analyzer}_test.go: 单测

未做 (W6):
- READS / WRITES (LSP 不直接区分；需 DocumentHighlight + 局部 AST)
- CAPTURES (Java lambda capture；需 enclosing scope 分析)
- MODULE 节点 + 外部 Node stub

ADR-0003 Java 列 9 EdgeType + 1 NodeType 升级 (v0.3.0).

task: 202605260525-v1.2-W5-java-edgetype-batch2
```

---

## 13. Constraints

- DO NOT 改 Analyzer interface / Registry / Router / config
- DO NOT touch rustanalyzer/ (W7-W12 任务)
- DO NOT 实施 Tier 3 (READS / WRITES / CAPTURES) — W6 任务
- DO NOT 改 W4 已实施代码逻辑（除了 symbols.go 加 W5 分支）
- 所有 Edge.Properties["provenance"] 必填
- Tier 1 边 provenance=static；Tier 2 边 provenance=heuristic_java_*
- Entity ID 严格按 ADR-0001 §2.3 + W5 扩展（typeparam: 前缀）
- SHACL domain/range 合规（ADR-0004）
- LSP timeout 30s 防卡死
