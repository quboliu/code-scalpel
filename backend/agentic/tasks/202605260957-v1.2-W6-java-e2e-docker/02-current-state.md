# 02-现状分析：v1.2 W6 — Java JDT e2e in docker

> task-id：202605260957-v1.2-W6-java-e2e-docker

---

## 1. W5 收尾状态

### 1.1 commit + 验证

- main HEAD：`30340eb feat(analyzer): v1.2 W5 — Java EdgeType batch 2 ...`
- `go build ./pkg/analyzer/javajdt/...` ✅
- `go vet ./pkg/analyzer/javajdt/...` ✅
- `go test ./pkg/analyzer/javajdt/... -v -count=1` ✅（mock LSP）

### 1.2 已产出词表（grep 实测）

`rg -o "NodeType_NODE_TYPE_[A-Z_]+|EdgeType_EDGE_TYPE_[A-Z_]+" pkg/analyzer/javajdt --glob '*.go' --glob '!**/*_test.go'`：

**NodeType（11，不含 UNSPECIFIED）**：
- `PACKAGE` / `FILE` / `CLASS` / `INTERFACE` / `ENUM` / `METHOD` / `FIELD` / `VARIABLE` / `CONSTANT` / `PARAMETER` / `TYPE_PARAM`

**EdgeType（15，不含 UNSPECIFIED）**：
- `CONTAINS` / `DEFINES` / `DECLARES` / `IMPORTS` / `IMPLEMENTS` / `EXTENDS`（W4 batch 1）
- `ACCEPTS` / `RETURNS` / `FIELD_OF_TYPE` / `CALLS` / `PANICS_WITH` / `TYPE_PARAM_OF` / `CONSTRAINS` / `TYPE_ASSERTS` / `CONVERTS_TO`（W5 batch 2）

### 1.3 ADR-0003 验收门槛差距

ADR-0003 v0.4.0：Java Worker acceptance gate = **≥12 NodeType + ≥22 EdgeType**。

| 维度 | 当前 | 门槛 | 差距 |
|---|---|---|---|
| NodeType | 11 | 12 | **+1** |
| EdgeType | 15 | 22 | **+7** |

---

## 2. W3-W5 实施位置

| 关注点 | 文件 | 关键函数 |
|---|---|---|
| Analyze 主流程（per-file 循环 + hooks）| `pkg/analyzer/javajdt/analyzer.go` | `JdtAnalyzer.Analyze` |
| LSP 客户端 / jdt.ls 进程启动 | `pkg/analyzer/lsp/`（client）+ `pkg/analyzer/javajdt/jdt_process.go` | `buildJdtCommand` |
| documentSymbol → IR Node | `pkg/analyzer/javajdt/symbols.go` | `parseDocumentSymbols` + `walkSymbols` |
| import 解析（regex）| `pkg/analyzer/javajdt/imports.go` | `parseImports` |
| typeHierarchy（supertypes）| `pkg/analyzer/javajdt/typehierarchy.go` | `fetchTypeHierarchy` |
| signature 解析（ACCEPTS/RETURNS/FIELD_OF_TYPE/PANICS_WITH）| `pkg/analyzer/javajdt/signatures.go` | `parseMethodSignatures` / `parseFieldSignatures` |
| callHierarchy（CALLS）| `pkg/analyzer/javajdt/callhierarchy.go` | `fetchOutgoingCalls` |
| regex 启发（CONSTRAINS/TYPE_ASSERTS/CONVERTS_TO）| `pkg/analyzer/javajdt/heuristics.go` | `parseGenericBounds` / `parseCastExprs` |

`analyzerVersion = "javajdt-w5"`。

---

## 3. mock vs 真实 jdt.ls 偏差面（已知 + 推测）

### 3.1 已知

- 所有单测使用 `analyzer_test.go::mockLspServer`，按设计协议构造 fake response（DocumentSymbol kind enum、detail 字符串）
- 没有任何 case 走过真实 jdt.ls 1.41.0 进程

### 3.2 推测（W6 e2e 时需要核实）

| 项 | W5 设计假设 | 真实 jdt.ls 可能不同 |
|---|---|---|
| method detail | `"(T) : T"` 或 `"(Logger) throws IOException"` | 实际可能含可见性修饰 / `public ` 前缀 / 不同空白 |
| field detail | `" : Logger"`（前导空格）| 可能 `"Logger"` 或 `"private final Logger"` |
| generics detail | `"<T extends Comparable<T>>"` | jdt.ls 可能把 generics 折到 method name 而非 detail |
| TypeParameter (kind=26) | 作为 Method/Class 的 child 出现 | jdt.ls 1.41.0 是否对 generics 真返回 kind=26 节点未确认（jdt.ls 历史版本对 type parameter 支持不一致）|
| callHierarchy URI | 同文件返回 file:// 本地 path | 跨文件调用可能返回 jdt://（jdt.ls 虚拟 URI）|

### 3.3 fixture 当前状态

`example/testdata/java-spike/Sample.java`（20 行）：
- `class UserService<T extends Comparable<T>> implements Repository`
- `throws RuntimeException`
- `(Object) name` cast
- 跨方法 `logger.log(name)` 调用
- 无 lambda / 无 `@Override` 注解 / 无 `new X()` 实例化 / 无 `module-info.java`

---

## 4. docker 基础设施

### 4.1 镜像

`deployments/docker/worker-java/Dockerfile`：
- `FROM eclipse-temurin:21-jre`
- 装 jdt-language-server-1.41.0-202502261506.tar.gz 解到 `/opt/jdt.ls`
- 装 Go 1.24.1（用于跑 spike 客户端代码）
- `WORKDIR /workspace`

### 4.2 compose service

`deployments/docker-compose.yml:275-320 worker-java-runtime`：
- **复用 `code-scalpel-worker:latest` 镜像**（不是 cs-spike-java:v1.2），原因见 `tasks/202605182225-seed-builtin-verify-and-fix/03-design.md` —— BuildKit 并行 export 撞 tag
- ENV `LANGUAGE=java` + DB/Neo4j/MinIO 全套
- container name `codescalpel-worker-java`
- ports `9092:9091`（worker metrics）

W6 的 e2e 不需要 DB/Neo4j/MinIO，只需要 jdt.ls + Sample.java + Analyze。可以：
- 路径 A：直接 `docker run --rm -v $(pwd):/workspace cs-spike-java:v1.2 <cmd>`（独立 spike 镜像）
- 路径 B：`docker exec codescalpel-worker-java <cmd>`（复用 compose 起的 worker，但镜像里只有 binary，没 Go toolchain）

→ 路径 A 更干净。

### 4.3 已存在 spike 工具

- `cmd/` 下没有 `spike-jdt` / `spike-java` 入口
- W1 只 build 了镜像，没写 client（W1 sub-task：`agentic/tasks/202605260027-v1.2-W1-docker-spike/`）

---

## 5. 调用链 + 数据流（W5 Analyze 内部）

```
JdtAnalyzer.Analyze(ctx, rootDir)
├── buildJdtCommand(cfg) → exec.Cmd
├── lsp.NewClient(cmd, args) → 启 jdt.ls 子进程
├── client.Initialize(rootURI, {})
├── sleep workspaceReadyDelay (5s, jdt.ls 索引 workspace)
├── walkJavaFiles(rootDir) → []string
└── for each javaFile:
    ├── client.Notify("textDocument/didOpen", {uri, languageId, version, text})
    ├── client.Request("textDocument/documentSymbol", {textDocument:{uri}}) → rawSymbols
    ├── parseDocumentSymbols(rawSymbols, javaFile, rootDir) → {Nodes, Edges, PackageName}
    ├── append fileNode + packageNode + CONTAINS/DECLARES
    ├── parseImports(javaFile, file.Id) → IMPORTS edges
    ├── parseMethodSignatures(Nodes) → ACCEPTS/RETURNS/PANICS_WITH edges
    ├── parseFieldSignatures(Nodes) → FIELD_OF_TYPE edges
    ├── parseGenericBounds(Nodes) → CONSTRAINS edges (regex)
    ├── parseCastExprs(contents, file, Nodes) → TYPE_ASSERTS + CONVERTS_TO edges (regex)
    ├── for each Class/Interface:
    │   └── fetchTypeHierarchy(ctx, client, javaFile, node, lineStart, charStart) → IMPLEMENTS/EXTENDS edges
    └── for each Method:
        └── fetchOutgoingCalls(ctx, client, javaFile, node, lineStart-1, charStart-1) → CALLS edges
└── client.Shutdown(ctx)
```

---

## 6. 已知问题 / 上下游影响

### 6.1 已知问题

- W5 单测全 mock，无真实 jdt.ls 覆盖 → W6 主要解决目标
- `documentHighlight` / `textDocument/references` 在 W5 中**未使用** → 如果 W6 候选 READS/WRITES 需要，必须新接

### 6.2 上下游影响

| 上下游 | 影响 |
|---|---|
| `pkg/analyzer/lsp/` | W6 可能需要 `lsp.Client` 暴露更多 LSP method 调用（如 `documentHighlight`），需要确认接口 |
| `pkg/analyzer/registry/` | W6 不改 Registry 接口（W14 才接入 Worker） |
| `cmd/worker/main.go` | W6 不改（W14 才挂 javajdt） |
| Worker `executeJob` | W6 不接 |
| `proto/ir/v1/analysis.proto` | W6 不改 proto（候选 NT/ET 均已存在）|
| Neo4j / GraphService | W6 不写图（只跑 Analyzer 出 IR JSON） |
| ADR-0001 词表 | W6 不立新词 |
| ADR-0003 | W6 升级 Java 列若干单元格 + v0.5.0 history 行 |
| ADR-0006 (Java engine) | 若 W6 实施引入新 LSP method，补章节 |

---

## 7. agy 调研报告（待嵌入）

> 见 03-design.md §2，agy 输出的 +1 NT + +7 ET 候选清单将作为 W6 实施输入。

---

## 8. 待 W6 解答的问题

1. jdt.ls 1.41.0 真实 detail 格式 是否与 W5 mock 一致？
2. callHierarchy 跨文件返回的 URI 是 `file://` 还是 `jdt://`？是否需要解析 jdt:// 拿到 entity id？
3. TypeParameter (kind=26) 是否真在 documentSymbol 树里？还是要 textDocument/hover？
4. `documentHighlight` 在 jdt.ls 1.41.0 是否区分 read/write kind？
5. `module-info.java` 在没有 module-path 配置时是否能被 jdt.ls 正常 analyze？
6. e2e harness 走 `cmd/spike-jdt/main.go` + `go run` 还是 `pkg/analyzer/javajdt/e2e_test.go` + `//go:build e2e`？
