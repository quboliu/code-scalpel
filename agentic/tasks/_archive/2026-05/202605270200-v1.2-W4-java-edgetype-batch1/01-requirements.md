# 01-需求分析：v1.2 W4 — Java EdgeType batch 1（容器 + 类型层级）

> task-id：202605270200-v1.2-W4-java-edgetype-batch1
> 上游：[W3 NodeType](../202605270100-v1.2-W3-java-nodetype/) commit `5ac31a9`

---

## 1. 背景

W3 完成 Java 10 NodeType 真产出（PACKAGE / FILE / CLASS / INTERFACE / ENUM / METHOD / FIELD / VARIABLE / CONSTANT / PARAMETER）。W4 在此基础上产 **batch 1 EdgeType**（容器 + 类型层级，共 11 项）。

ADR-0001 §2.3 分组：
- 容器关系（Structural · 4 项）：CONTAINS / DEFINES / DECLARES / IMPORTS
- 类型层级（Type · 7 项）：IMPLEMENTS / EXTENDS / EMBEDS / ALIASES / UNDERLYING / CONSTRAINS / TYPE_PARAM_OF

ADR-0003 Java 列实测：
- N/A：EMBEDS / ALIASES / UNDERLYING（Java 无相应概念）
- 推 W5：CONSTRAINS / TYPE_PARAM_OF（依赖 TYPE_PARAM 节点，W3 未产）

W4 实际目标 = **6 项 EdgeType**：CONTAINS / DEFINES / DECLARES / IMPORTS / IMPLEMENTS / EXTENDS

## 2. 目标

### 2.1 EdgeType 实施细则

| EdgeType | 源 | 实施路径 |
|---|---|---|
| **CONTAINS** | DocumentSymbol 树（W3 已 parse）| Package → File；Package → Class；Class → InnerClass |
| **DEFINES** | 同上 | Class → Method/Field；Interface → Method（抽象）|
| **DECLARES** | 同上 | File → top-level Class/Interface/Enum |
| **IMPORTS** | Java import 语句 | LSP `textDocument/foldingRange` 找 import block；或简化用 regex 扫源文件 |
| **IMPLEMENTS** | LSP `textDocument/typeHierarchy/supertypes` | Class → Interface 实现关系 |
| **EXTENDS** | 同 typeHierarchy | Class → 父 Class；Interface → 父 Interface |

### 2.2 验收（W4）

- 跑 fixture `example/testdata/java-spike/Sample.java`（UserService class implements Repository interface）：
  - CONTAINS: pkg `com.example` → file Sample.java → class UserService / interface Repository / interface Logger
  - DEFINES: class UserService → method `<constructor>` / `save` / `greet`；interface Repository → method `save`；interface Logger → method `log`
  - DECLARES: file Sample.java → 三个顶层 type
  - IMPORTS: （Sample.java 无 import 暂用 0；改 fixture 加 import 测）
  - IMPLEMENTS: UserService → Repository（W4 实测目标 ≥ 1）
  - EXTENDS: 0（Sample.java 中无 extends；W4 unit test 用 mock LSP 验）

W4 总产 Edges ≥ 10（实测 Sample.java）

## 3. 非目标

- 不实施 CONSTRAINS / TYPE_PARAM_OF（推 W5 → 先产 TYPE_PARAM 节点）
- 不实施 ACCEPTS / RETURNS / CALLS / 等 batch 2 EdgeType（W5 任务）
- 不接 Worker.executeJob（W14）

## 4. 输入

| 输入 |
|---|
| W3 `pkg/analyzer/javajdt/{analyzer,symbols,files}.go` |
| W3 `pkg/analyzer/javajdt/symbols.go parseDocumentSymbols` 已 parse tree（W4 复用并加 edge 产出）|
| ADR-0001 §2.3 EdgeType 词表 |
| ADR-0004 SHACL domain/range 约束（每条边的合法 source/target NodeType）|
| LSP typeHierarchy 协议: https://microsoft.github.io/language-server-protocol/specifications/lsp/3.17/specification/#textDocument_typeHierarchy |

## 5. 输出

| 文件 | 内容 |
|---|---|
| `pkg/analyzer/javajdt/symbols.go` | 改：parseDocumentSymbols 同时返回 Edges (CONTAINS/DEFINES/DECLARES) |
| `pkg/analyzer/javajdt/imports.go` (new) | 解析 Java import 语句 → IMPORTS 边 |
| `pkg/analyzer/javajdt/typehierarchy.go` (new) | LSP typeHierarchy 请求 → IMPLEMENTS/EXTENDS 边 |
| `pkg/analyzer/javajdt/analyzer.go` | Analyze 加 edge 产出步骤 |
| `pkg/analyzer/javajdt/*_test.go` | 单测覆盖 6 项 EdgeType |

## 6. 约束

- 边的 source_id / target_id 必须 reference 已产 Node id（不能 dangling reference）
- 边 properties 必须含 `provenance` 字段（按 ADR-0001 §2.5）：
  - CONTAINS / DEFINES / DECLARES：`provenance=static`（结构性铁证）
  - IMPORTS：`provenance=static`
  - IMPLEMENTS / EXTENDS：`provenance=static`（jdt.ls 类型解析铁证）
- SHACL 校验通过（domain/range 按 ADR-0004）
- LSP timeout 30s

## 7. 风险

| 风险 | 缓解 |
|---|---|
| typeHierarchy LSP 返回慢 / 不返 | 单次请求 30s timeout；超时 skip + warn |
| import 解析简化版（regex）漏复杂 case（如 import static, wildcard）| W4 简化处理；W5 升级 |
| Edge target NodeType 不在白名单（如 IMPORTS to external class）| 标 `is_external=true` props；不产对应 Node（避免 dangling）|
| 双 codex 模型分歧 | 选 gpt55h（W3 经验）|

## 8. 验收

- ✅ `go build ./pkg/analyzer/javajdt/...`
- ✅ `go test ./pkg/analyzer/javajdt/... -v`
- ✅ mock LSP 单测覆盖 6 项 EdgeType（每项 ≥ 1 case）
- ✅ Analyze fixture Sample.java 产 ≥ 10 Edges
- ✅ 所有 Edge.Properties["provenance"] 设置
- ✅ SHACL 兼容（不产 ADR-0004 dom/range 违规边）
