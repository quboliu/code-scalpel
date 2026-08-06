# 02 现状分析

## 文档信息

- Task ID: 202606201505-ts-package-ownership
- 日期: 2026-06-20

## 1. 架构定位（关键纠偏）

包归属逻辑 **不在** `pkg/analyzer/typescript/analyzer.go`。该 Go 文件只是一个 subprocess 外壳
（123 行）：`Analyze()` fork Node worker `/opt/worker-ts/index.js`，传 `--source <root> --emit
proto`，把 stdout 当 `AnalysisResult` proto 反序列化回来（`analyzer.go:57-98`）。

真正决定「文件属于哪个 package」的代码在 **Node worker 源码**：
`deployments/docker/worker-ts/index.ts`（26 KB）。worker 的 `node_modules` 与 `dist` 只在 Docker
build 阶段生成（见 `Dockerfile` 多 stage），仓库内不存在；本机有 `node v22.22.0` 与 `go 1.26.0`。

## 2. 根因（逐条在真实代码里验证）

### 根因 A：单一扁平 package

`index.ts` 的 `Emitter` 构造器（行 77-90）：

```ts
const packageName = path.basename(sourceRoot) || "root";
this.packageId = `package:${stableKey(packageName)}`;
this.addNode({ id: this.packageId, type: "NODE_TYPE_PACKAGE", ... });
```

整个分析 **只创建一个 package 节点**（= 源根目录的 basename）。`registerFile()`（行 132-152）对
每个项目文件都连一条到这个唯一 package 的 `EDGE_TYPE_CONTAINS`（行 151）：

```ts
this.addEdge(this.packageId, id, "EDGE_TYPE_CONTAINS");
```

**完全没有按目录 / package.json 的归属逻辑**。所以 zod 的 345 个文件全部塌缩到一个 package，
zod 的真实子包（`packages/zod`、`packages/docs`、`packages/bench`）丢失。

### 根因 B：编译器自身 / 外部 `.d.ts` 泄漏进项目文件集

`emit()`（行 92-105）的主循环用 `!file.isDeclarationFile && isUnderRoot(...)` 过滤，正确排除了
`.d.ts` 与源根外文件。但存在一条 **懒注册旁路**：`fileId()`（行 448-476）。

调用链：`registerRelations` 遇到 CallExpression → `resolvedCallTarget()`（行 300-318）用
type checker 解析调用目标声明 → 若声明是函数则 `addFunctionLikeDeclaration()`（行 320-331）→
行 322 `this.fileId(node.getSourceFile())`。当这个调用目标解析到 **编译器 lib**
（`Array.prototype.map`、`console.log` 等声明在 `/opt/worker-ts/node_modules/typescript/lib/lib.*.d.ts`）
时，`fileId()` 给这个外部 `.d.ts` **懒创建一个 FILE 节点**，并连
`this.packageId → fileId CONTAINS`（行 474）。

于是编译器 lib 文件作为「项目文件」被塞进唯一 package（仅打了 `provenance: external` 标记，
但仍是 package 的 CONTAINS 成员）。这就是「编译器 .d.ts 混进 zod 文件集」。

### 根因 C：为什么 package 路径解析成 `typescript/lib`（下游放大）

下游 `pkg/api/graph/code_graph_builder.go` 的 `buildCardsUaPackageGroups()`（行 159-185）把每个
package 的展示目录 **从其成员文件路径推导**，在分歧时保留 **字典序最小** 的路径（行 170-173）：

```go
if existing, ok := relByPackage[packageID]; !ok || rel < existing {
    relByPackage[packageID] = rel
}
```

文件路径经 `pkg/graph/neo4j/writer.go:150`（`props["file"] = loc.GetFilePath()`）落到 `file`
属性，再被 `firstStringProperty(..., "file_path", "file", "path")` 读出。

外部 lib 文件的相对路径形如 `../../../../../opt/worker-ts/node_modules/typescript/lib/lib.es5.d.ts`
（已用真实 `node path.relative` 验证），以 `.`（ASCII 46）开头，**字典序小于** 真实路径
`packages/...`（`p`=112）。所以唯一 package 的目录 = `.../typescript/lib`。Node 实测：
`relLib < relReal === true`。

三条根因叠加 = 「345 文件归一个 package + 路径指向 typescript/lib」。

## 3. 正确参照：Go / Java 分析器如何归包

- Go（`pkg/analyzer/golang/ir_converter.go:50-78`）：`packages.Load` 给出真实包，按包逐个建
  PACKAGE 节点，`PACKAGE→FILE`、`PACKAGE→符号` CONTAINS。外部 import 走独立 external package
  节点（行 346-348），**外部包无 FILE 节点**；调用图 `Collector.shouldFilterPkg`
  （`collector.go:197-209`）过滤外部包。
- Java（`pkg/analyzer/javajdt`）：`packageNameFromPath()`（`symbols.go:202-218`）按文件相对目录
  推导包名（`dir.replace("/", ".")`）；`analyzer.go:165-174` 每个不同包名建一个 `packageNode`，
  连 `pkg:<name> → file CONTAINS`；FILE 节点带 `properties["package"]`。`node_modules` 在
  `files.go` 的 `skippedJavaDirs` 中被跳过。

**结论**：行业内一致约定是「package = 目录」+「外部依赖不产出项目 FILE 节点」。TS worker 两者都缺。

## 4. 下游兼容性（已验证可直接受益）

`code_graph_builder.go:64-98` 从 CONTAINS 边重建层级：`PACKAGE→FILE` 设 `packageForNode[file]`，
`FILE→符号` 设 `fileForNode[符号]`，符号再从其文件继承 package。只要 TS 产出
「每目录 package → 文件 → 符号」的 CONTAINS 链，下游即可正确分组——无需改下游。

## 5. 测试现状

- `analyzer_test.go`：仅 2 个用例，用 mock subprocess 验证 proto 透传与非 proto 拒绝，**不覆盖
  包归属**。
- worker 侧 `test/smoke.js`：JS 级冒烟，仅断言 ≥2 节点、≥1 CALLS 边，**不覆盖包归属**。
