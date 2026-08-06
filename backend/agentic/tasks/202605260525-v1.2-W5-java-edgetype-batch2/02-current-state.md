# 02-现状分析：v1.2 W5 — Java EdgeType batch 2

> task-id：202605260525-v1.2-W5-java-edgetype-batch2

---

## 1. W4 baseline (commit `4f5b7a5`)

### 1.1 已实施文件

| 文件 | 行数 | 职责 |
|---|---|---|
| `pkg/analyzer/javajdt/analyzer.go` | ~220 | Analyze 主流程：launch jdt.ls → workspace ready 5s → walk .java 文件 → didOpen + documentSymbol → parseDocumentSymbols → 产 PACKAGE/FILE CONTAINS + DECLARES + IMPORTS + typeHierarchy + Metrics |
| `pkg/analyzer/javajdt/symbols.go` | ~280 | DocumentSymbol → ParseResult { Nodes, Edges (CONTAINS/DEFINES), PackageName }；walkSymbols + pickContainerEdge |
| `pkg/analyzer/javajdt/imports.go` | ~80 | regex 扫 Java import → IMPORTS edges |
| `pkg/analyzer/javajdt/typehierarchy.go` | ~120 | LSP prepareTypeHierarchy + supertypes → IMPLEMENTS/EXTENDS edges |
| `pkg/analyzer/javajdt/files.go` | ~40 | walkJavaFiles |
| `pkg/analyzer/javajdt/jdt_process.go` | ~80 | buildJdtCommand + resolveLauncherJar + resolveConfigDir (arch-aware) |
| `pkg/analyzer/javajdt/{symbols,edges,imports,typehierarchy,analyzer}_test.go` | ~600 | mock LSP server + 11+ EdgeType case |

### 1.2 W4 已产 6 EdgeType

CONTAINS / DEFINES / DECLARES / IMPORTS / IMPLEMENTS / EXTENDS — 全部 `provenance=static`。

### 1.3 W4 已产 10 NodeType

PACKAGE / FILE / CLASS / INTERFACE / ENUM / METHOD / FIELD / VARIABLE / CONSTANT / PARAMETER。

---

## 2. 关键代码点

### 2.1 `symbols.go` 入口

```go
type ParseResult struct {
    Nodes       []*irv1.Node
    Edges       []*irv1.Edge
    PackageName string
}

func parseDocumentSymbols(raw json.RawMessage, javaFile, rootDir string) (*ParseResult, error)
```

W5 扩展点：

- 加 `lspKindTypeParameter = 26` 常量
- `mapSymbolToNode` 加 kind=26 分支 → 产 TYPE_PARAM 节点（id = `typeparam:<parent_id>.<name>`）
- walkSymbols 加：当 child kind=26 时，额外产 TYPE_PARAM_OF 边（source = TYPE_PARAM child, target = parent class/method）

### 2.2 `typehierarchy.go` 复用模板

W5 新 `callhierarchy.go` 与 W4 typehierarchy.go 结构高度对称：

```go
// W4 typehierarchy.go 模式（W5 callhierarchy.go 复用）
1. textDocument/prepareCallHierarchy { textDocument: uri, position: {line, col} }
   → 返回 CallHierarchyItem[]
2. 对每个 item：callHierarchy/outgoingCalls { item }
   → 返回 CallHierarchyOutgoingCall[] { to, fromRanges }
3. 把 to.uri + to.name + to.kind 映射为 target node id
```

### 2.3 DocumentSymbol.detail 实际格式（W4 实测）

```
// jdt.ls 1.41.0 实测：
method DocumentSymbol:
  name = "save"
  detail = "(T) : T"                          // 形参 + 返回
  detail = "(Logger) throws IOException"     // 构造函数 + throws
  detail = "(String, int) : void throws IOException"

field DocumentSymbol:
  name = "logger"
  detail = " : Logger"                        // 字段类型
  detail = " : List<String>"                  // 泛型字段

class DocumentSymbol:
  name = "UserService"
  detail = "<T extends Comparable<T>>"        // 泛型约束
```

**解析 regex**（W5 实施）：

- 形参列表：`^\(([^)]*)\)`，按 `,` 拆 + 去括号嵌套（泛型 `Map<K,V>` 内的逗号要 balance）
- 返回类型：`:\s*([\w.<>\[\],\s]+?)(\s+throws|$)`
- throws：`throws\s+([\w.,\s]+)$`
- 泛型约束：`<([^>]+)>` 里 `(\w+)\s+extends\s+([\w.<>\[\],\s]+)`

### 2.4 `analyzer.go` Analyze 主流程已 hook 点

```go
// W4 Analyze 现有 edge 产出点（W5 在此追加）:
for _, javaFile := range files {
    didOpen(...)
    raw := documentSymbol(...)
    parse := parseDocumentSymbols(raw, javaFile, rootDir)
    addNodes(parse.Nodes)
    addEdges(parse.Edges)  // CONTAINS / DEFINES

    addPackageFileEdge(...)   // CONTAINS
    addDeclaresEdges(...)     // DECLARES
    addImportEdges(...)       // IMPORTS

    // W5 加：
    // signatures.go: parseMethodSignatures(parse.Nodes) → ACCEPTS / RETURNS / FIELD_OF_TYPE / PANICS_WITH
    // signatures.go: parseFieldSignatures(parse.Nodes) → FIELD_OF_TYPE
    // heuristics.go: parseGenericBounds(parse.Nodes, source) → CONSTRAINS
    // heuristics.go: parseCastExprs(source) → TYPE_ASSERTS / CONVERTS_TO
    // callhierarchy.go: 对 method node 调 outgoingCalls → CALLS

    for _, classNode := range topLevelTypes {
        fetchTypeHierarchy(...)  // W4: IMPLEMENTS / EXTENDS
    }
}
Metrics.TotalEdges + EdgesByType
```

---

## 3. LSP callHierarchy 协议要点

```jsonc
// Step 1
→ "textDocument/prepareCallHierarchy"
  { textDocument: { uri }, position: { line, character } }
← CallHierarchyItem[]:
  { name, kind, detail, uri, range, selectionRange, data }

// Step 2
→ "callHierarchy/outgoingCalls"
  { item: CallHierarchyItem }
← CallHierarchyOutgoingCall[]:
  { to: CallHierarchyItem, fromRanges: Range[] }
```

调用位置：method 节点的 `selectionRange.start`（W4 typehierarchy.go 同模式）。

CALLS 边映射：
- source = caller method node id
- target = 通过 `to.uri` + `to.name` + `to.kind` 拼 entity id；若 to.uri 不在 fixture 内（标准库 / 三方），target id 用 `method:<外部类全名>.<name>` + `is_external=true`

---

## 4. ADR-0001 §2.3 entity id 命名（W5 扩展）

| 实体 | id 模式 |
|---|---|
| TYPE_PARAM | `typeparam:<parent_id>.<name>` 例 `typeparam:class:com.example.UserService.T` |
| 外部 class | `class:<fqn>` 例 `class:java.lang.String` / `class:java.lang.RuntimeException` |
| 外部 method | `method:class:<fqn>.<name>` 例 `method:class:java.io.PrintStream.println` |

---

## 5. SHACL domain/range（ADR-0004）

W5 涉及边的合法 domain/range：

| Edge | domain（source） | range（target） |
|---|---|---|
| TYPE_PARAM_OF | TYPE_PARAM | CLASS / INTERFACE / METHOD |
| ACCEPTS | METHOD | CLASS / INTERFACE / TYPE_PARAM / PRIMITIVE |
| RETURNS | METHOD | CLASS / INTERFACE / TYPE_PARAM / PRIMITIVE |
| FIELD_OF_TYPE | FIELD | CLASS / INTERFACE / TYPE_PARAM |
| CALLS | METHOD | METHOD |
| PANICS_WITH | METHOD | CLASS（Throwable subclass）|
| CONSTRAINS | TYPE_PARAM | CLASS / INTERFACE |
| TYPE_ASSERTS | METHOD | CLASS / INTERFACE |
| CONVERTS_TO | METHOD | CLASS / INTERFACE / PRIMITIVE |

W5 实施时所有外部类型作为外部 Node（不产新 Node，仅边 target 引用稳定 id）；W6 考虑是否补外部 Node stub。

---

## 6. 测试基础设施

`pkg/analyzer/javajdt/analyzer_test.go` 已有 mock LSP server pattern（`mockLSPServer`）：

```go
case "textDocument/typeHierarchy/supertypes":
    return mockedSupertypes
```

W5 扩展：
- `case "textDocument/prepareCallHierarchy"` → 返 mocked CallHierarchyItem
- `case "callHierarchy/outgoingCalls"` → 返 mocked OutgoingCall[]

---

## 7. fixture 现状

`example/testdata/java-spike/Sample.java` 当前简化版（W3/W4 用）。W5 需扩展：

- 加 generics: `class UserService<T extends Comparable<T>>`
- 加 throws: `public T save(T entity) throws RuntimeException`
- 加 cast: `Object o = (Object) name;`
- 加 cross-method call: `greet` 调 `logger.log`

升级后 fixture 仍向后兼容 W3/W4 测试（保留原结构）。
