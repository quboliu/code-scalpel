# ADR-0001：v1.1 封闭词表（NodeType / EdgeType）canonical 化

- **状态**：已接受（accepted）
- **日期**：2026-05-25
- **决策范围**：v1.1 P0.1 全部 Worker / Neo4j writer / IR converter / MCP retrieval
- **替代关系**：本 ADR 是 Code Scalpel 首份词表 ADR，不替代任何既有 ADR
- **配套 ADR**：[0002-vocabulary-evolution.md](./0002-vocabulary-evolution.md)、[0003-vocabulary-coverage-matrix.md](./0003-vocabulary-coverage-matrix.md)、[0004-vocabulary-domain-range.yaml](./0004-vocabulary-domain-range.yaml)

---

## 1. 背景与问题

Code Scalpel 当前的 IR / Neo4j 数据模型在词表（vocabulary）层面存在三个具体缺陷，已在 v1.1 立项调研中核实：

1. **proto enum 不是真理源**：`proto/ir/v1/analysis.proto:49-69` 已经枚举了 18 项 NodeType、`proto/ir/v1/analysis.proto:98-132` 已经枚举了 32 项 EdgeType，但 Worker 输出与 Neo4j writer 并未一致以 enum 为唯一入口。`pkg/graph/neo4j/writer.go:692-693` 在遇到未识别 NodeType 时静默 fallback 为 `"Unknown"` label；`pkg/graph/neo4j/writer.go:764-766` 在遇到未识别 EdgeType 时静默 fallback 为 `"RELATED"` 关系类型。
2. **跨工具命名冲突**：`pkg/graph/neo4j/writer.go:728-731` 把 `EDGE_TYPE_CFG_TRUE_BRANCH` / `EDGE_TYPE_CFG_FALSE_BRANCH` 映射成 Neo4j 短名 `CFG_TRUE` / `CFG_FALSE`，与 proto enum 长名（`CFG_TRUE_BRANCH` / `CFG_FALSE_BRANCH`）不一致。所有现存 Cypher 查询、MCP `get_*` 接口以及前端面板都已经依赖这两个短名。一刀切改长名会破坏所有线上查询。
3. **provenance 字段不区分静态/合成**：CodeGraph 参考实现（详见 `docs/research/reference-codegraph-research.md` §3.3）把 `edges.provenance` 设计为 `null`（静态）/ `"heuristic"`（合成）二分。Code Scalpel 目前的 IR 没有这个字段，所有边混在一起，下游无法过滤"只看静态强证据"或"只看启发式弱证据"。

调研中对照过的两份外部参考：

- **CodeGraph**（`docs/research/reference-codegraph-research.md` §3.2）：12 EdgeKind + 22 NodeKind，封闭词表跨 19 种语言统一。
- **Understand-Anything**（`docs/research/reference-understand-anything-research.md` §7.2-7.3）：21 NodeType + 35 EdgeType，按 8 类（Structural / Behavioral / Data flow / Dependencies / Semantic / Infrastructure / Schema / Domain / Knowledge）组织。

两个参考的共同结论是：**词表必须封闭、跨语言统一、且有 provenance 区分静态边与合成边**，否则 Agent 推理与跨语言查询都会因数据噪声崩溃。

## 2. 决策

### 2.1 总原则

1. `proto/ir/v1/analysis.proto` 的 `NodeType` enum（18 项）与 `EdgeType` enum（32 项）是**唯一**词表 canonical 真理源。Worker、IR converter、Neo4j writer、MCP retrieval 全部走 enum，不允许字符串字面量。
2. Neo4j writer **fail-fast** 处理未识别 NodeType / EdgeType：直接返回 error，**不再** silent 写成 `"Unknown"` / `"RELATED"`。
3. 每条边在 IR 阶段必须携带 `provenance` 字段；缺省值 `"static"`（tree-sitter / SSA / type-checker 等静态分析结果），启发式合成边写 `"heuristic_<name>"`（例如 `"heuristic_go_interface_implements"`、`"heuristic_react_render"`）。
4. 词表演进必须走 ADR 流程，新增 NodeType / EdgeType 需要满足 [ADR-0002](./0002-vocabulary-evolution.md) 的入库条件。

### 2.2 NodeType 完整列表（18 项）

按语义分类组织。每一项给出：proto enum、Neo4j label、语义说明、跨语言映射示例、使用约束。

#### 2.2.1 容器与组织结构（Structural · 5 项）

| Proto enum | Neo4j label | 语义 | 跨语言映射 | 使用约束 |
|---|---|---|---|---|
| `NODE_TYPE_MODULE` | `Module` | 模块单元（编译/分发的最大顶层单位） | Go module / Java JAR module / Rust crate / Python top-level package | 一个项目可有 0..N 个 module；module 通过 `CONTAINS` 包含 package |
| `NODE_TYPE_PACKAGE` | `Package` | 命名空间或包 | Go package / Java package / Rust mod / Python package | 一个 module 包含 0..N 个 package；package 通过 `CONTAINS` 包含 file |
| `NODE_TYPE_FILE` | `File` | 源代码文件 | 所有语言通用，1 文件 1 节点 | 一个 package 包含 0..N 个 file；file 通过 `DECLARES` 声明顶层实体 |
| `NODE_TYPE_CLASS` | `Class` | 面向对象类 | Java/Kotlin/Python/C# class | 单继承语言下，至多 1 条 `EXTENDS`；多实现可多条 `IMPLEMENTS` |
| `NODE_TYPE_STRUCT` | `Struct` | 值类型聚合 | Go struct / Rust struct / C struct | 不允许 `EXTENDS`；可通过 `EMBEDS` 嵌入其它 STRUCT/INTERFACE |

#### 2.2.2 类型与接口（Type · 5 项）

| Proto enum | Neo4j label | 语义 | 跨语言映射 | 使用约束 |
|---|---|---|---|---|
| `NODE_TYPE_INTERFACE` | `Interface` | 接口契约 | Go interface / Java interface / Rust trait / Swift protocol | INTERFACE 之间允许 `EXTENDS`；STRUCT/CLASS 通过 `IMPLEMENTS` 实现它 |
| `NODE_TYPE_ENUM` | `Enum` | 枚举类型 | Java enum / Rust enum / Swift enum / TypeScript enum | enum member 暂未独立成节点，作为 property 落在 ENUM 节点上 |
| `NODE_TYPE_TYPE_ALIAS` | `TypeAlias` | 类型别名（不引入新类型） | Go `type X = Y` / TypeScript `type X = Y` / Rust `type X = Y` | 必须有 1 条 `ALIASES` 指向目标 |
| `NODE_TYPE_NAMED_TYPE` | `NamedType` | 命名类型（引入新类型） | Go `type X int` / Rust `struct X(i32)` | 必须有 1 条 `UNDERLYING` 指向底层类型 |
| `NODE_TYPE_TYPE_PARAM` | `TypeParam` | 泛型类型参数 | Go `[T any]` / Java `<T>` / Rust `<T: Trait>` / TypeScript `<T extends ...>` | 必须有 1 条 `TYPE_PARAM_OF` 指向宿主泛型实体；可有 0..N 条 `CONSTRAINS` 指向约束接口 |

#### 2.2.3 可执行实体（Behavioral · 3 项）

| Proto enum | Neo4j label | 语义 | 跨语言映射 | 使用约束 |
|---|---|---|---|---|
| `NODE_TYPE_FUNCTION` | `Function` | 顶层函数（不绑定到具体类型） | Go top-level func / Rust free fn / Python module-level def | source 可为 `CALLS` 起点 |
| `NODE_TYPE_METHOD` | `Method` | 绑定到具体类型的方法 | Go method / Java method / Rust impl 方法 / Python class 方法 | 必须由 STRUCT/CLASS/INTERFACE 通过 `DEFINES` 拥有 |
| `NODE_TYPE_BASIC_BLOCK` | `BasicBlock` | CFG 基本块（无内部分支） | 仅 SSA-rich worker（当前 Go SSA）产出 | 通过 `CONTAINS` 归属到 FUNCTION/METHOD；之间走 `CFG_NEXT` / `CFG_TRUE_BRANCH` / `CFG_FALSE_BRANCH` |

#### 2.2.4 数据元素（Data · 5 项）

| Proto enum | Neo4j label | 语义 | 跨语言映射 | 使用约束 |
|---|---|---|---|---|
| `NODE_TYPE_VARIABLE` | `Variable` | 包/模块级变量 | Go package var / Java static field / Python module-level var | 局部变量不入图（避免 token 爆炸） |
| `NODE_TYPE_CONSTANT` | `Constant` | 常量 | Go const / Java `static final` / Rust `const` | 同 Variable，但语义上不可变 |
| `NODE_TYPE_FIELD` | `Field` | 结构体/类的字段 | Go struct field / Java instance field / Rust struct field | 必须由 STRUCT/CLASS 通过 `DEFINES` 拥有；可通过 `FIELD_OF_TYPE` 指向字段类型 |
| `NODE_TYPE_PARAMETER` | `Parameter` | 函数/方法参数 | 所有语言通用 | 必须由 FUNCTION/METHOD 通过 `DEFINES` 拥有；通过 `ACCEPTS` 指向参数类型 |
| `NODE_TYPE_RESULT` | `Result` | 函数返回值 | Go named/anonymous return / Rust 返回值 | 必须由 FUNCTION/METHOD 通过 `DEFINES` 拥有；通过 `RETURNS` 指向返回类型 |

### 2.3 EdgeType 完整列表（32 项）

按语义分类组织。每一项给出：proto enum、Neo4j 关系类型名（决策见 §2.4）、语义、跨语言映射示例。完整 source/target 约束见 [ADR-0004](./0004-vocabulary-domain-range.yaml)。

#### 2.3.1 容器关系（Structural · 4 项）

| Proto enum | Neo4j rel | 语义 | 跨语言映射 |
|---|---|---|---|
| `EDGE_TYPE_CONTAINS` | `CONTAINS` | 包含关系（强归属） | module 含 package / package 含 file / function 含 basic block |
| `EDGE_TYPE_DEFINES` | `DEFINES` | 定义关系（拥有声明） | class 定义 method / struct 定义 field / function 定义 parameter |
| `EDGE_TYPE_DECLARES` | `DECLARES` | 声明关系（文件级） | file 声明顶层 function/class/struct 等 |
| `EDGE_TYPE_IMPORTS` | `IMPORTS` | 包导入 | Go `import` / Java `import` / Rust `use` / Python `import` |

#### 2.3.2 类型层级（Type · 7 项）

| Proto enum | Neo4j rel | 语义 | 跨语言映射 |
|---|---|---|---|
| `EDGE_TYPE_IMPLEMENTS` | `IMPLEMENTS` | 类型实现接口 | struct → interface（Go 隐式）/ class → interface（Java 显式）/ struct → trait（Rust）|
| `EDGE_TYPE_EXTENDS` | `EXTENDS` | 类型扩展类型 | Java class → class / TypeScript interface → interface / Rust trait → trait |
| `EDGE_TYPE_EMBEDS` | `EMBEDS` | 嵌入（method/field 提升） | Go struct 嵌入 struct / interface 嵌入 interface |
| `EDGE_TYPE_ALIASES` | `ALIASES` | 类型别名指向 | TypeAlias → 目标类型 |
| `EDGE_TYPE_UNDERLYING` | `UNDERLYING` | 命名类型底层类型 | NamedType → 底层类型（`type X int` 中 X → int）|
| `EDGE_TYPE_CONSTRAINS` | `CONSTRAINS` | 类型参数约束 | TypeParam → 约束接口（Go `[T comparable]` → comparable）|
| `EDGE_TYPE_TYPE_PARAM_OF` | `TYPE_PARAM_OF` | 类型参数归属 | TypeParam → 宿主 FUNCTION/METHOD/STRUCT/INTERFACE |

#### 2.3.3 调用与引用（Behavioral · 4 项）

| Proto enum | Neo4j rel | 语义 | 跨语言映射 |
|---|---|---|---|
| `EDGE_TYPE_CALLS` | `CALLS` | 调用 | function → function / method → method（含跨包） |
| `EDGE_TYPE_REFERENCES` | `REFERENCES` | 通用引用（弱关系，找不到强语义时兜底）| 注释中的类型提及 / 文档链接 |
| `EDGE_TYPE_INSTANTIATES` | `INSTANTIATES` | 创建实例 | `new Foo()` / `Foo{}` / `Foo::new()` |
| `EDGE_TYPE_TYPE_ASSERTS` | `TYPE_ASSERTS` | 类型断言 | Go `x.(T)` / Rust `match` 类型分支 |

#### 2.3.4 数据流（Data flow · 4 项）

| Proto enum | Neo4j rel | 语义 | 跨语言映射 |
|---|---|---|---|
| `EDGE_TYPE_READS` | `READS` | 读 | function 读取 variable/field |
| `EDGE_TYPE_WRITES` | `WRITES` | 写 | function 修改 variable/field |
| `EDGE_TYPE_ACCEPTS` | `ACCEPTS` | 参数接收类型 | parameter 节点 → 类型节点 |
| `EDGE_TYPE_RETURNS` | `RETURNS` | 返回值类型 | result 节点 → 类型节点 |

#### 2.3.5 类型成员（Type member · 2 项）

| Proto enum | Neo4j rel | 语义 | 跨语言映射 |
|---|---|---|---|
| `EDGE_TYPE_FIELD_OF_TYPE` | `FIELD_OF_TYPE` | 字段类型指向 | field → 类型节点 |
| `EDGE_TYPE_PROMOTES` | `PROMOTES` | 嵌入提升（method/field） | Go embedded type → 被提升 method/field |

#### 2.3.6 控制流（CFG · 3 项）

| Proto enum | Neo4j rel（兼容映射，见 §2.4） | 语义 | 跨语言映射 |
|---|---|---|---|
| `EDGE_TYPE_CFG_NEXT` | `CFG_NEXT` | 无条件后继 | basic block → basic block |
| `EDGE_TYPE_CFG_TRUE_BRANCH` | `CFG_TRUE`（兼容）/ `CFG_TRUE_BRANCH`（新名） | 条件分支真分支 | 仅 SSA-rich worker 产 |
| `EDGE_TYPE_CFG_FALSE_BRANCH` | `CFG_FALSE`（兼容）/ `CFG_FALSE_BRANCH`（新名） | 条件分支假分支 | 仅 SSA-rich worker 产 |

#### 2.3.7 并发原语（Concurrency · 4 项）

| Proto enum | Neo4j rel | 语义 | 跨语言映射 |
|---|---|---|---|
| `EDGE_TYPE_SENDS_TO` | `SENDS_TO` | 向 channel 发送 | Go `ch <- x` |
| `EDGE_TYPE_RECEIVES_FROM` | `RECEIVES_FROM` | 从 channel 接收 | Go `<-ch` |
| `EDGE_TYPE_LAUNCHES` | `LAUNCHES` | 启动 goroutine | Go `go f()` |
| `EDGE_TYPE_SELECTS` | `SELECTS` | select 语句涉及的 channel | Go `select { case <-ch: }` |

#### 2.3.8 控制流副作用（Side effect · 3 项）

| Proto enum | Neo4j rel | 语义 | 跨语言映射 |
|---|---|---|---|
| `EDGE_TYPE_CAPTURES` | `CAPTURES` | 闭包捕获变量 | Go func literal / Rust closure / Java lambda |
| `EDGE_TYPE_DEFERS` | `DEFERS` | defer 延迟调用 | Go defer |
| `EDGE_TYPE_PANICS_WITH` | `PANICS_WITH` | panic 值类型 | Go `panic(err)` / Rust `panic!` |

#### 2.3.9 类型转换（Conversion · 1 项）

| Proto enum | Neo4j rel | 语义 | 跨语言映射 |
|---|---|---|---|
| `EDGE_TYPE_CONVERTS_TO` | `CONVERTS_TO` | 类型转换目标 | Go `T(x)` / Rust `as T` / Java cast |

### 2.4 CFG 命名冲突决策（**关键决策点**）

**问题陈述**：`proto/ir/v1/analysis.proto:114-115` 把分支边命名为 `EDGE_TYPE_CFG_TRUE_BRANCH` / `EDGE_TYPE_CFG_FALSE_BRANCH`（含 `_BRANCH` 后缀），而 `pkg/graph/neo4j/writer.go:728-731` 把它们映射成 Neo4j 短名 `CFG_TRUE` / `CFG_FALSE`（无 `_BRANCH` 后缀）。后续所有 Cypher 查询、MCP `get_call_path` 类工具、前端图谱面板都已经按短名编写。

如果按"enum 去掉 `EDGE_TYPE_` 前缀"的简单规则把所有 EdgeType 映射成 Neo4j 关系类型，那么 `CFG_TRUE_BRANCH` / `CFG_FALSE_BRANCH` 会破坏现有所有查询。

#### 方案 A：保留短名兼容映射（推荐）

- **行为**：维护一份显式 enum → Neo4j 关系名映射表 `pkg/graph/neo4j/edge_naming.go`：
  - 30 条边走 "EDGE_TYPE_ 去前缀" 规则（一致命名）
  - 2 条 CFG 分支边走兼容映射：`CFG_TRUE_BRANCH` → `CFG_TRUE`、`CFG_FALSE_BRANCH` → `CFG_FALSE`
- **API 侧**：MCP / REST / Cypher 查询的关系名仍是短名 `CFG_TRUE` / `CFG_FALSE`，不强制下游迁移
- **代码组织**：`edge_naming.go` 提供 `func RelationName(et irv1.EdgeType) string` 与反向 `func ParseRelationName(s string) (irv1.EdgeType, bool)`；兼容表显式列出，方便人工审阅
- **改动面**：~50 行新增 + 删除 `writer.go:698-767` 的 switch 主体（改用 `RelationName`）

#### 方案 B：一次性 migration 全部到长名

- **行为**：写一次性 Cypher migration，将所有 `CFG_TRUE` 关系重命名为 `CFG_TRUE_BRANCH`、`CFG_FALSE` 关系重命名为 `CFG_FALSE_BRANCH`；同时同步修改所有已知 Cypher 查询、MCP 工具实现、前端常量
- **改动面**：约 15-25 处 Cypher / Go / TypeScript 文件，且包含运行中 Neo4j 数据迁移
- **风险**：现存项目数据需要全量重写；迁移过程中读流量必须暂停；前端、MCP、REST 三处必须同时上线，否则破坏一致性

#### 对比与决策

| 维度 | 方案 A（兼容映射） | 方案 B（一次性 migration） |
|---|---|---|
| 改动面 | 小（~50 行 + 删除现有 switch） | 大（15-25 处 + 数据迁移） |
| 数据迁移成本 | 0 | 需停写迁移；项目越大风险越高 |
| 词表"干净度" | enum 是干净的（CFG_TRUE_BRANCH），Neo4j 映射有 1 处不规则 | enum 与 Neo4j 完全一致 |
| 未来扩展 | 兼容映射表会持续维护，未来类似冲突可按此模式处理 | 任何短名都必须经过 migration 才能改 |
| 风险 | 低（不动数据、不动查询） | 中-高（停写窗口 + 三端同步） |
| 评审鸽派一致性 | 与 codex r2 提的 "v1.1 优先不破坏现存查询" 一致 | 与 codex r2 顾虑相悖 |
| 回滚成本 | 低（删一行兼容映射） | 高（需要反向 migration） |

**决策：选方案 A**。理由：

1. v1.1 P0.1 的目标是"封闭词表 + fail-fast"，不是"统一所有命名"。命名一致性是 nice-to-have，不是 must。
2. 现有短名 `CFG_TRUE` / `CFG_FALSE` 在 Neo4j 数据、Cypher 查询、MCP API、前端面板四个层面都已落地，方案 B 的"三端同步"对 v1.1 周期是 unacceptable risk。
3. proto enum 是 canonical 真理源（含 `_BRANCH` 后缀），Neo4j 关系名只是 _wire format_，兼容映射不污染 canonical。
4. 兼容映射有"自记录"价值——`edge_naming.go` 显式列出"我们历史上有过这个分歧"，比 grep-able 的 implicit knowledge 更可维护。
5. 如果未来再有类似冲突（例如 Rust 引入更细粒度的 CFG 边），同一个映射表机制可以承载。

**遗留**：方案 A 在 ADR-0002 的"词表演进规范"里被明确为允许模式——**新增边类型时必须避免引入兼容映射**，老映射保留但不繁衍。

### 2.5 provenance 字段语义

每条 IR `Edge` 在 `properties` map 里必须包含 `provenance` key，值为字符串：

- `"static"`（缺省）：直接来自静态分析（tree-sitter / Go SSA / Java javac / Rust rustc-mir）的强证据边。Worker 入口默认填这个值。
- `"heuristic_<name>"`：启发式合成边。`<name>` 必须能唯一标识合成器（小写下划线），例如：
  - `"heuristic_go_interface_implements"`（Go 隐式接口实现合成器）
  - `"heuristic_react_render"`（React setState → render）
  - `"heuristic_eventemitter"`（EventEmitter callback bridging）

**约束**：

1. provenance 是 enum-style 字符串，但**不强制收敛到 proto enum**——合成器是开放扩展点，每个合成器自定义名称即可。新增合成器只需在 [`docs/synthesizers.md`](../research/v1.1-rd-guidance.md) 登记（待落盘）。
2. provenance 用于 MCP retrieval 的过滤参数：`get_call_path(only_static=true)` 默认排除所有 `heuristic_*` 边。
3. 单条边的 provenance 不可同时是 `static` 与 `heuristic_*`——如果某条静态边后来又被启发式确认，保留 `static`（静态优先）。

**证据来源**：CodeGraph schema（`docs/research/reference-codegraph-research.md` §3.3）使用相同设计，已在 19 种语言上验证可行。Code Scalpel 不发明新 schema。

### 2.6 命名空间隔离

Neo4j label 与关系类型用 SCREAMING_SNAKE_CASE（关系）/ PascalCase（label）。这与 Neo4j 社区惯例一致。proto enum 名 `EDGE_TYPE_*` / `NODE_TYPE_*` 与 Neo4j wire name 不同——这是有意的，proto 是 source-of-truth，Neo4j 是 sink。

#### 与"Entity" / "Deleted" 系统 label 的关系

Neo4j writer 在每个节点上额外打 `:Entity` 基础 label，软删除时打 `:Deleted` label。这两个**不**在 NodeType 词表内，验收 query 必须排除：

```cypher
MATCH (n:Entity)
WITH [l IN labels(n) WHERE l <> 'Entity' AND l <> 'Deleted'] AS type_labels
RETURN DISTINCT type_labels
```

详见 [`docs/research/v1.1-rd-guidance.md`](../research/v1.1-rd-guidance.md) §2.5 验收标准。

## 3. 影响范围

| 模块 | 改动内容 | 风险 |
|---|---|---|
| `proto/ir/v1/analysis.proto` | 词表收口，本 ADR 不新增枚举 | 低（已存在的 18+32 不动）|
| `pkg/graph/neo4j/writer.go` | 删除 silent `Unknown` / `RELATED` fallback，引入 fail-fast；CFG 短名映射保留 | 中（要扫存量数据） |
| `pkg/graph/neo4j/edge_naming.go` | **新增**，统一 enum → Neo4j 名映射入口 | 低 |
| `pkg/graph/neo4j/vocab_validator.go` | **新增**，enum 白名单 + provenance 校验 | 低 |
| `pkg/analyzer/golang` / `java` / `treesitter` | Worker 入口处给所有 edge 默认填 `provenance="static"`；合成器入口填 `provenance="heuristic_<name>"` | 中（要审计所有 Worker edge 生产代码） |
| MCP retrieval（`pkg/mcp/tools.go`、`get_call_path` 等） | provenance 过滤参数下沉；关系名继续用短名 | 低 |
| 前端图谱面板 | 不变（短名兼容） | 0 |

## 4. 验收标准

承接 [`docs/research/v1.1-rd-guidance.md`](../research/v1.1-rd-guidance.md) §2.5：

1. `grep -rn 'EdgeType_EDGE_TYPE_\|EdgeType: irv1.EdgeType' pkg/analyzer/ pkg/graph/ | wc -l > 0` 且 Worker 出口处无字符串字面量边类型。
2. Writer 对 `EDGE_TYPE_UNSPECIFIED` / `NODE_TYPE_UNSPECIFIED` 写入返回 error（单测覆盖在 `pkg/graph/neo4j/vocab_validator_test.go`）。
3. Writer 不再产 silent `RELATED` / `Unknown` fallback。
4. 任意项目 `MATCH ()-[r]->() RETURN DISTINCT type(r)` 全在 ADR-0001 决议的白名单内（含 CFG 兼容映射）。
5. 任意项目 `MATCH (n:Entity) WITH [l IN labels(n) WHERE l <> 'Entity' AND l <> 'Deleted'] AS type_labels RETURN DISTINCT type_labels` 全在 NodeType enum 推导出的白名单内。
6. 跨语言能力矩阵（[ADR-0003](./0003-vocabulary-coverage-matrix.md)）落盘且与实际 Worker 输出一致。
7. domain/range 约束（[ADR-0004](./0004-vocabulary-domain-range.yaml)）落盘且 32 条边全部覆盖。

## 5. 风险与降级

| 风险 | 概率 | 缓解 |
|---|---|---|
| 现存 Neo4j 数据中混有非 enum 关系类型（历史 silent fallback 写的 `RELATED`） | 高 | dry-run migration script 先扫描，对每一项决议：映射到现有 enum、新增 enum（走 ADR-0002）、或 quarantine |
| proto enum 扩展触发全量编译 + cgo 重新生成 | 中 | v1.1 锁定不新增；后续走 ADR-0002 的 MINOR 版本 |
| 多语言 Worker 能力不对称导致 "为何 Java 跑不出 CFG_TRUE_BRANCH" 类问题 | 高 | 由 ADR-0003 能力矩阵显式回答；FAQ 在文档化 |
| CFG 兼容映射"短期方案变长期方案" | 中 | ADR-0002 明确：新增边类型禁止引入兼容映射；CFG 是 v1.1 唯一允许例外 |
| 第三方 Worker 接入时绕开 enum | 中 | Writer 入口的 fail-fast 是硬约束，绕不开；同时 ADR-0002 提供新增 EdgeType 流程 |

## 6. 回滚方案

如果 fail-fast 在生产环境制造大量 worker 失败：

1. **短期止血**：在 `vocab_validator.go` 加 feature flag `STRICT_VOCAB=false`，回退到 warning + 写入 quarantine label，不阻塞写入。
2. **诊断**：Worker 出错日志会带 `EdgeType` / `NodeType` 字段，扫一遍找出违规来源。
3. **决议**：违规来源进 ADR-0002 流程——要么修 Worker 走合法 enum，要么扩 enum 词表。
4. **取消止血**：违规收敛后关闭 feature flag。

回滚操作不需要 Neo4j 数据库变更——quarantine label 在收敛后可一次性 drop。

## 7. 与现有代码的具体接入点

为方便实施阶段对照，下表列出本 ADR 落地涉及的所有关键代码位置（行号以 v1.1 启动当下的 HEAD 为准）：

| 代码位置 | 当前状态 | 本 ADR 要求 |
|---|---|---|
| `proto/ir/v1/analysis.proto:49-69` | 18 NodeType 已定义 | 顶部追加 `// vocabulary_version: 1.0.0` 注释 |
| `proto/ir/v1/analysis.proto:98-132` | 32 EdgeType 已定义 | 保持不变 |
| `pkg/graph/neo4j/writer.go:692-693` | `default: return "Unknown"` silent fallback | 改为 fail-fast 返回 error |
| `pkg/graph/neo4j/writer.go:764-766` | `default: return "RELATED"` silent fallback | 同上 |
| `pkg/graph/neo4j/writer.go:728-731` | CFG 短名映射（`CFG_TRUE` / `CFG_FALSE`）| §2.4 方案 A 决议保留，迁移到 `edge_naming.go` |
| `pkg/graph/neo4j/edge_naming.go` | **新增** | 统一 enum → Neo4j 关系名映射入口，含 CFG 兼容表 |
| `pkg/graph/neo4j/vocab_validator.go` | **新增** | enum 白名单校验 + provenance 校验 + domain/range 校验（实现 ADR-0004） |
| `pkg/analyzer/golang/cfg.go:268-270` | 产 `EDGE_TYPE_CFG_*_BRANCH` 长名 | 不变；Worker 永远走 proto enum |
| `pkg/analyzer/golang/synthesizer/*.go` | 合成边产出入口 | 必须设置 `provenance="heuristic_<name>"` |
| `pkg/ir/converter.go` | IR → Neo4j 转换入口 | 经 vocab_validator 校验后才写入 |

## 8. 实施 Checklist（验收前自检）

对照本 ADR 验收前，工程师应跑过以下自检项：

- [ ] `proto/ir/v1/analysis.proto` 顶部带 `vocabulary_version` 注释
- [ ] `pkg/graph/neo4j/edge_naming.go` 存在且包含全部 32 条边的映射
- [ ] `pkg/graph/neo4j/vocab_validator.go` 存在并实现 enum 白名单 + provenance + domain/range 三道校验
- [ ] `pkg/graph/neo4j/writer.go` 内不再有 silent `"Unknown"` / `"RELATED"` 字符串字面量
- [ ] 任一 Worker（Go / Java / Treesitter）入口处全部 edge 已默认填 `provenance="static"`
- [ ] 至少一个合成器（例如 Go interface implements）已改用 `provenance="heuristic_<name>"` 命名
- [ ] CI 包含 `scripts/verify_vocab_coverage.sh`（详见 [ADR-0003](./0003-vocabulary-coverage-matrix.md) §2.6）
- [ ] 在标准 fixture 项目上跑通 `MATCH ()-[r]->() RETURN DISTINCT type(r)`，结果全在 30 项 Neo4j 关系名白名单内（30 = 32 EdgeType - 2 短名占位）
- [ ] 在标准 fixture 项目上跑通 NodeType label 验收 query，全部 ∈ 18 项 NodeType + {Entity, Deleted}
- [ ] 至少 1 个 Worker 改造完，跑标准 fixture 不再有 enum 校验失败

## 9. 参考资料

- `proto/ir/v1/analysis.proto`（canonical 真理源）：本仓库
- `pkg/graph/neo4j/writer.go:698-767`（现有 enum → Neo4j 关系名映射，本 ADR 决议保留 CFG 兼容映射）：本仓库
- CodeGraph 词表设计：`docs/research/reference-codegraph-research.md` §3
- Understand-Anything 词表设计：`docs/research/reference-understand-anything-research.md` §7
- v1.1 P0.1 详细需求：`docs/research/v1.1-rd-guidance.md` §2
- Ontology 调研建议（L1 代码本体）：`docs/research/ontology-in-kg-and-agent.md` §9.1
- v1.1 P0.1 工作流文档：`agentic/tasks/<task-id>-v1.1-p0.1-vocab/`（待立项时创建）
