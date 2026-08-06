# Glean (Meta) / Kythe (Google) schema 设计 vs ADR-0004 词表

> W1 Track C — Claude foreground 调研。
> 目的：从 Glean / Kythe 的"代码即事实库"设计反哺 ADR-0004 词表完善。

## 1. 三种模型的本质对比

| 维度 | ADR-0004（当前） | Glean (Meta) | Kythe (Google) |
|---|---|---|---|
| 定位 | SHACL-style 图谱词表 | Datalog facts + Angle 查询 DSL | 图谱 schema (Node + Edge) |
| 节点定义 | NodeType enum (21 类) + properties | predicate P : KeyType → ValueType | VName (5 字段)：language / corpus / root / path / signature |
| 边定义 | EdgeType + source/target types + cardinality | predicate（key 含两端 ID） | NodeKind + EdgeKind（30+ 类）|
| 查询语言 | Cypher（Neo4j） | **Angle**（DSL 类 Datalog） | 自定义 graph store API |
| 完整性约束 | SHACL: domain/range + cardinality + 强边自环 | 隐含在 schema 类型系统 | 较弱，靠 indexer 自律 |
| 多语言 | yaml 同一份，各 worker 共享 | 部分原生 + SCIP/LSIF 适配 | 同一 schema，per-language extractor |
| 状态 | v1.1.2，21+ 边稳定 | No release（仅 Meta 内部 prod） | 维护偏冷淡，主推 C++/Java |

来源：[Glean Angle 介绍](https://glean.software/docs/angle/intro/)、[Glean Schema 基础](https://glean.software/docs/schema/basic/)、[Kythe schema](https://kythe.io/docs/schema/)、[Kythe EdgeKinds](https://kythe.io/docs/schema/#_edge_kinds)

---

## 2. Kythe EdgeKind 详解（重点对照学习）

Kythe 的 EdgeKind 经过 Google 10+ 年沉淀，taxonomy 远比 ADR-0004 细。逐项对照：

### 2.1 ADR-0004 已覆盖的

| Kythe EdgeKind | 含义 | ADR-0004 对应 | 备注 |
|---|---|---|---|
| `defines/binding` | anchor → semantic object 绑定 | DEFINES | ADR 直达 |
| `ref/call` | anchor → 被调用 function | CALLS | ADR 直达 |
| `ref` | anchor → 通用引用 | （缺）我们叫 REFERENCES 但未在 ADR-0004 | ⚠️ 需补 |
| `extends` | 显式继承 | EXTENDS | ✅ |
| `typed` | semantic → type | FIELD_OF_TYPE / ACCEPTS / RETURNS | ADR 拆得更细（按位置） |
| `childof` | 容器关系 | CONTAINS / DECLARES | ADR 拆得更细 |
| `param.N` | 函数参数（带序号） | properties["index"] + DEFINES + ACCEPTS | ADR 用 properties 而非边名 |
| `tparam.N` | 模板参数 | TYPE_PARAM_OF + properties["index"] | 类似 |

### 2.2 Kythe 有但 ADR-0004 没的（**建议补**）

| Kythe EdgeKind | 含义 | 建议 ADR-0004 处置 |
|---|---|---|
| **`satisfies`** | **隐式接口实现**（Go duck typing） | ⚠️ 当前 IMPLEMENTS 边 properties.provenance="heuristic_go_interface_implements" 区分，**可考虑独立成 SATISFIES 边类**让查询语义更清晰 |
| **`overrides`** | 方法 override（含 transitive / root 变体） | 当前 ADR 没有；Java/C++/Rust 都需要。**建议补 OVERRIDES 边** |
| **`completedby`** | 前向声明 → 完整定义（C/C++ 特有） | C++ pipeline 立项时需要 |
| **`generates`** | 代码生成关系（如 protobuf → 生成的 .pb.go） | Code Scalpel 跨"源 + 生成代码"图谱时有用 |
| **`documents` / `ref/doc`** | docstring / Javadoc 引用 | 与 Code Scalpel L3 文档增强相关 |
| **`named`** | external name binding（如 JVM binary name） | LSP 引擎不太需要，自建 worker 时可考虑 |
| **`ref/expands`** | macro/template 展开 | C/C++ 必要；Rust macro 也用得上 |
| **`instantiates` / `specializes`** | template instantiation / specialization | C++ 模板分析必要 |

### 2.3 ADR-0004 有但 Kythe 没的

| ADR-0004 EdgeType | 我们独有 | 价值 |
|---|---|---|
| **CFG_NEXT / CFG_TRUE_BRANCH / CFG_FALSE_BRANCH** | basic block 控制流 | Kythe 不暴露 CFG，因为它定位是"代码索引"不是"程序分析"。Go SSA pipeline 是这块的关键差异 |
| **READS / WRITES** | field-level dataflow | 同上 |
| **LAUNCHES / DEFERS / CAPTURES / SENDS_TO / RECEIVES_FROM / SELECTS** | Go 协程/channel 语义 | 完全 Go 专属，Kythe 不涉及 |
| **EMBEDS** | Go 嵌入字段 | Go 专属 |
| **ALIASES / UNDERLYING** | Go type alias 与 named type 底层 | 适用范围广，但 Kythe 用 `aliases/root` 表达相似 |

---

## 3. Glean Angle 的设计 take-away

### 3.1 facts 模型核心

```
predicate P : KeyType            # 仅 key，相当于"X 存在"
predicate P : KeyType -> ValueType  # key→value，相当于"X 属性 Y"

# 例：
predicate src.File : string      # 一个 File 由 path 唯一标识
predicate flow.Decl : 
  { file : src.File, name : string, line : nat } 
  -> { kind : DeclKind, span : src.Range }
```

每个 fact 有 unique 64-bit Fact ID + Key term（unique constraint）+ optional Value term。

### 3.2 Angle 查询样例

```
D.declaration.memberDecl?.name where 
  D : flow.FileDeclaration; 
  D.file = src.File "project/myfile.js"
```

查询语义：找 `project/myfile.js` 文件里所有声明的 memberDecl 名。

### 3.3 对我们的启发

| Glean 设计 | 我们能借鉴 |
|---|---|
| 预 declared schema + Datalog 查询 | Cypher 已能做类似查询；本身不缺，**但 Angle 的 schema-first 思路值得我们 ADR-0004 写得更严格** |
| `predicate : Key → Value` 的 key/value 二元组 | 我们 Edge 就是 (source_id, target_id, properties)，已经类似 |
| Fact ID 全局唯一 + key uniqueness | Neo4j 已 dedup by node_id，无需新增 |
| **Schema 是真理源，所有数据归一** | ✅ 这是我们 ADR-0004 已经在做的方向 |

**重大判断**：Glean 的 facts 模型在抽象层 1:1 对应我们已有的 ADR-0004 + Neo4j 图谱设计。Glean 的优势在 schema-first DSL 和 Angle 查询语言；但 Cypher 已经够用，**不必引入 Angle 作为额外查询层**。

---

## 4. Kythe VName 设计的可学习点

Kythe 用 5 元组唯一标识节点：

```
VName = (language, corpus, root, path, signature)
```

- `language`: cpp / java / go / proto / ...
- `corpus`: 项目 / 仓库标识
- `root`: build root（多 root 项目用）
- `path`: 文件路径
- `signature`: 节点内 unique 名（含 mangling）

对照 ADR-0004 + 我们当前 `node.id` 字段：

```
当前格式: "<prefix>:<qualified-name>"
  - "class:org.springframework.core.ResolvableType"
  - "method:com.foo.Bar.baz"
  - "func:github.com/prometheus/prometheus/discovery.NewManager"
```

我们的 id 隐含了 language（前缀差异：class/struct/trait 等）+ corpus（前缀 `github.com/...`）+ signature（qualifiedName）。**没显式拆分 5 元组**。

**借鉴价值**：当多 worker 并行写图（Java / Rust / C++ 同 project 但不同 source root）时，ID 冲突风险变大。建议 v1.3 ADR-0005 时考虑显式 `(language, corpus, root, path, signature)` 五元组或更紧凑的 mapping 规范。

---

## 5. v1.3 ADR-0004 演进建议

基于本调研，ADR-0004 v1.2 / v1.3 演进可考虑：

### Phase 1（v1.2，小步增）

| 项 | 修改 |
|---|---|
| 新增 EdgeType: **OVERRIDES** | 方法 override（Java/C++/Rust 都需），cardinality many-to-many |
| 新增 EdgeType: **REFERENCES** | 通用 ref（Kythe `ref`），区别于 CALLS（专指函数调用） |
| 新增 EdgeType: **SATISFIES**（可选） | 隐式接口实现（Go duck typing），从 IMPLEMENTS 拆出 |

### Phase 2（v1.3，跨语言扩展）

| 项 | 修改 |
|---|---|
| C++ pipeline 上线时增 **COMPLETED_BY**（前向声明 → 定义） | 含 RANGE 类 location 节点 |
| C++ 模板分析增 **INSTANTIATES** + **SPECIALIZES** | template 关系 |
| 代码生成增 **GENERATES**（如 protoc / Bazel rule） | 跨"源 + 生成"图谱 |

### Phase 3（v1.4+，可选）

| 项 | 修改 |
|---|---|
| 节点 ID 五元组化（language, corpus, root, path, signature） | 减小跨 worker 冲突风险 |
| 引入 ADR-0008（查询 DSL 抽象层） | 可选 Angle-style 包装 Cypher，让 agent 写查询更声明式 |

---

## 6. W1 Track C 一行结论

**Glean Angle 不直接采用**（Cypher 已够用 + Glean 无 release），但 Kythe 的 EdgeKind taxonomy（特别是 `satisfies` / `overrides` / `completedby`）应增量补进 ADR-0004 v1.2-v1.3。**调研主要价值**：ADR-0004 的设计与业界主流（Kythe / Glean）同形，方向正确；增量补 3-5 个边类型可以让多语言覆盖更精确。

---

## 来源

- [Glean Angle Intro](https://glean.software/docs/angle/intro/)
- [Glean Schema Basics](https://glean.software/docs/schema/basic/)
- [Kythe Schema](https://kythe.io/docs/schema/)
- [Kythe EdgeKinds Reference](https://kythe.io/docs/schema/#_edge_kinds)
- 项目 ADR-0004: `docs/adr/0004-vocabulary-domain-range.yaml`
