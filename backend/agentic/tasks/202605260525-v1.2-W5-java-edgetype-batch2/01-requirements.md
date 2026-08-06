# 01-需求分析：v1.2 W5 — Java EdgeType batch 2（调用/参数/字段/抛出 + 泛型）

> task-id：202605260525-v1.2-W5-java-edgetype-batch2
> 上游：[W4 EdgeType batch 1](../202605270200-v1.2-W4-java-edgetype-batch1/) commit `4f5b7a5`

---

## 1. 背景

W3 完成 Java 10 NodeType（PACKAGE / FILE / CLASS / INTERFACE / ENUM / METHOD / FIELD / VARIABLE / CONSTANT / PARAMETER），W4 完成 batch 1 EdgeType 6 项（CONTAINS / DEFINES / DECLARES / IMPORTS / IMPLEMENTS / EXTENDS）。

W5 在此基础上：

- **补 1 NodeType**：TYPE_PARAM（Java generics 类型参数 `<T>`）
- **产 batch 2 EdgeType**，覆盖三类语义：
  - 调用链：CALLS（LSP callHierarchy）
  - 类型签名：ACCEPTS / RETURNS / FIELD_OF_TYPE（DocumentSymbol detail 解析）
  - 异常 / 泛型：PANICS_WITH（throws 子句）/ TYPE_PARAM_OF（generics → 宿主）
  - 启发：CONSTRAINS（`<T extends X>`）/ TYPE_ASSERTS（cast）/ CONVERTS_TO（cast）

ADR-0003 Java 列实测均为 ❌（treesitter 限制），W5 升级为 ✅ / ⚠️（heuristic）。

---

## 2. 目标

### 2.1 三层分级

| Tier | 项 | provenance | 实施路径 |
|---|---|---|---|
| **Tier 1** jdt 铁证 | TYPE_PARAM 节点 | — | DocumentSymbol kind=26 TypeParameter |
| **Tier 1** | TYPE_PARAM_OF | `static` | TYPE_PARAM → 父 Class/Method |
| **Tier 1** | ACCEPTS | `static` | Method DocumentSymbol detail → 形参类型 |
| **Tier 1** | RETURNS | `static` | Method detail → 返回类型 |
| **Tier 1** | FIELD_OF_TYPE | `static` | Field detail → 类型 |
| **Tier 1** | CALLS | `static` | LSP `textDocument/prepareCallHierarchy` + `callHierarchy/outgoingCalls` |
| **Tier 1** | PANICS_WITH | `static` | Method detail → `throws` 子句 → 异常类型 |
| **Tier 2** regex 启发 | CONSTRAINS | `heuristic_java_generic_bound` | 解析 `<T extends X>` |
| **Tier 2** | TYPE_ASSERTS | `heuristic_java_cast_regex` | 源码 regex `\(([A-Z]\w+(<.*?>)?)\)\s*\w+` |
| **Tier 2** | CONVERTS_TO | `heuristic_java_cast_regex` | 与 TYPE_ASSERTS 共用 regex；语义上 cast 既算断言又算转换，W5 双产 |
| **Tier 3** 推 W6 | READS / WRITES / CAPTURES | — | LSP 不直接区分 r/w；lambda capture 需 enclosing scope 分析；W6 处理 |

### 2.2 W5 实施总产出

- **NodeType 增量**：+1（TYPE_PARAM）→ Java 累计 11
- **EdgeType 增量**：+9（Tier 1 六项 + Tier 2 三项）→ Java 累计 15

距离 ADR-0003 v0.4.0 验收门槛（≥12 NT + ≥22 ET）：差 1 NT + 7 ET，W6 补。

### 2.3 fixture 实测目标

`example/testdata/java-spike/Sample.java` 至少补充：

```java
package com.example;
import java.util.List;
import java.util.function.Function;

public class UserService<T extends Comparable<T>> implements Repository {
    private final Logger logger;
    public UserService(Logger logger) { this.logger = logger; }
    public T save(T entity) throws RuntimeException { return entity; }
    public String greet(String name) {
        logger.log(name);
        Object o = (Object) name;
        return "hello " + name;
    }
}
interface Repository { Object save(Object o); }
interface Logger { void log(String msg); }
```

W5 应产：
- TYPE_PARAM 节点 1 个：`tp:com.example.UserService.T`
- TYPE_PARAM_OF 1 条：T → UserService
- CONSTRAINS 1 条：T → Comparable<T>（heuristic）
- ACCEPTS ≥ 3 条：UserService(Logger) / save(T) / greet(String) / Repository.save(Object) / Logger.log(String)
- RETURNS ≥ 4 条：save → T / greet → String / Repository.save → Object / Logger.log → void
- FIELD_OF_TYPE 1 条：logger → Logger
- CALLS ≥ 1 条：greet → logger.log
- PANICS_WITH 1 条：save → RuntimeException
- TYPE_ASSERTS / CONVERTS_TO 各 1 条（greet 中的 `(Object) name`）

合计 ≥ 14 Edges。

---

## 3. 非目标

- 不实施 Tier 3（READS / WRITES / CAPTURES），W6 处理
- 不接 Worker.executeJob（W14）
- 不动 Rust 引擎（W7-W12）
- 不优化 LSP 性能（callHierarchy per-method 串行调，性能问题 W14 灰度时再调）

---

## 4. 输入

| 输入 |
|---|
| W4 `pkg/analyzer/javajdt/{analyzer,symbols,imports,typehierarchy,files}.go` |
| ADR-0001 §2.3 EdgeType / NodeType 词表 |
| ADR-0004 SHACL domain/range 约束 |
| ADR-0001 §2.5 provenance 取值（`static` / `heuristic_*`）|
| LSP callHierarchy 协议：https://microsoft.github.io/language-server-protocol/specifications/lsp/3.17/#callHierarchy |
| jdt.ls DocumentSymbol.detail 实际格式（W4 已观察：method 形如 `save(T) : T`、field 形如 `logger : Logger`）|

---

## 5. 输出

| 文件 | 用途 |
|---|---|
| `pkg/analyzer/javajdt/symbols.go` | 补 `lspKindTypeParameter = 26`；walk 树时产 TYPE_PARAM 节点 + TYPE_PARAM_OF 边 |
| `pkg/analyzer/javajdt/signatures.go` (new) | 解析 method/field detail → ACCEPTS / RETURNS / FIELD_OF_TYPE / PANICS_WITH 边 |
| `pkg/analyzer/javajdt/callhierarchy.go` (new) | LSP callHierarchy → CALLS 边 |
| `pkg/analyzer/javajdt/heuristics.go` (new) | regex 启发：CONSTRAINS / TYPE_ASSERTS / CONVERTS_TO |
| `pkg/analyzer/javajdt/analyzer.go` | Analyze 加 W5 边产出步骤 + Metrics |
| `pkg/analyzer/javajdt/*_test.go` | 单测覆盖 9 EdgeType + TYPE_PARAM 节点 |
| `example/testdata/java-spike/Sample.java` | 改写：含 generics / throws / cast / 跨方法调用 |

---

## 6. 约束

- 边的 source_id / target_id 必须 reference 已产 Node id；若 target 为外部类型（如 `String` / `RuntimeException`），用稳定外部 id（`class:java.lang.String` 等），并 `Properties["is_external"]="true"`
- 边 properties 必填：
  - Tier 1：`provenance=static`
  - Tier 2：`provenance=heuristic_java_generic_bound` / `heuristic_java_cast_regex`
- SHACL 校验通过（ADR-0004 domain/range）
- LSP 请求单次 30s timeout；超时 skip + warn，不阻断整个 Analyze
- TYPE_PARAM 节点 id：`typeparam:<parent_id>.<name>`（沿用 ADR-0001 §2.3 命名风格扩展）

---

## 7. 风险

| 风险 | 缓解 |
|---|---|
| jdt.ls DocumentSymbol.detail 格式跨版本不稳定 | 用宽松 regex；解析失败标 `provenance=heuristic_java_detail_parse_failed` |
| callHierarchy 在大项目慢（per-method O(N)）| W5 串行 + 单次 30s timeout；W14 灰度时再优化 |
| TYPE_ASSERTS / CONVERTS_TO 共用 cast regex 产生双边 | 设计上接受：cast 在 Java 语义上既是断言又是转换；分别打 provenance 区分 |
| 双 codex 模型分歧 | 按经验选 gpt55h；spark 仅用于 e2e helpers |
| Java cast regex 误报（如 `(int) x` 与 `(myMethod)` 调用括号）| regex 限定大写开头 + 后跟变量名；标 heuristic |

---

## 8. 验收

- ✅ `go build ./pkg/analyzer/javajdt/...`
- ✅ `go test ./pkg/analyzer/javajdt/... -v -count=1`
- ✅ `go vet ./pkg/analyzer/javajdt/...`
- ✅ 单测覆盖 9 EdgeType + TYPE_PARAM 节点（每项 ≥ 1 case）
- ✅ Analyze 新 fixture Sample.java 产 ≥ 14 Edges + 1 TYPE_PARAM 节点
- ✅ Tier 1 边 `provenance=static`；Tier 2 边 `provenance=heuristic_java_*`
- ✅ SHACL 兼容（不产 ADR-0004 dom/range 违规边）
- ✅ ADR-0003 Java 列 9 项 EdgeType + 1 NodeType 升级标记
