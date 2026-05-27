# ADR-0003：跨语言能力矩阵（NodeType / EdgeType × Worker）

- **状态**：已接受（accepted）
- **日期**：2026-05-25
- **决策范围**：所有 Worker（Go / Java / Rust / 未来 Python 等）的词表产出能力声明
- **依赖**：[ADR-0001](./0001-vocabulary.md)、[ADR-0002](./0002-vocabulary-evolution.md)

---

## 1. 背景

ADR-0001 定义了 18 NodeType + 32 EdgeType 的封闭词表。但**词表是上限，不是下限**——不同 Worker 由于底层分析技术不同，能产出的 NodeType / EdgeType 子集不同。具体而言：

- **Go Worker**：基于 `go/ssa` + `go/types`，SSA-rich 分析，可产 CFG、goroutine、defer、channel、闭包捕获等深度信息
- **Java Worker**：基于 javac AST + tree-sitter，类型系统深但无 SSA，CFG / 并发原语暂不产出
- **Rust Worker**：基于 tree-sitter（shallow），类型系统不全
- **Future Python Worker**：基于 tree-sitter，动态类型，类型推导极弱
- **Treesitter Worker**（通用回退）：仅做语法级解析

如果没有显式能力矩阵：

1. Agent 会问"为什么 Java 项目查不到 CFG_TRUE_BRANCH"——这是 Worker 能力差异，不是数据缺失
2. 验收会出现"每种 EdgeType 必须在每种语言可见"这类不合理标准（参见 `docs/research/v1.1-rd-guidance.md` §2.5 codex r2 评审纪录）
3. 新接入 Worker 时无对照表，可能默认实现一堆无意义占位边
4. MCP retrieval 工具无法做语言感知降级（Java 项目查不到 goroutine 类边时应直接回答"该语言不支持"而非"查询失败"）

本 ADR 显式列出每种 Worker 对每种 NodeType / EdgeType 的产出能力，并规定能力矩阵的维护职责。

## 2. 决策

### 2.1 矩阵符号定义

| 符号 | 含义 |
|---|---|
| ✅ | 该 Worker 已实现产出，且为常规情形（每个相关源码结构都会产出） |
| ⚠️ | 该 Worker 部分产出（仅在某些代码模式下产出，或粒度不全） |
| ❌ | 该 Worker 暂未实现，但语言上可行（未来可补） |
| N/A | 该语言本身不存在此概念，永远不会产出 |

### 2.2 NodeType 能力矩阵（18 项）

| NodeType | Go Worker | Java Worker | Rust Worker | Treesitter Worker | Future Python Worker |
|---|---|---|---|---|---|
| `MODULE` | ❌（go.mod 是构建概念，analyzer 暂未产 MODULE 节点）| ✅（JDT documentSymbol kind=Module + module-info.java）| ✅（W8 rust-analyzer kind=Module + mod 声明）| ❌ | ✅ Python top-level package |
| `PACKAGE` | ✅ | ✅（JDT package declaration + walkSymbols）| ❌（W8 改用 MODULE 表达 Rust mod；crate-level PACKAGE 暂未产）| ⚠️ | ✅ |
| `FILE` | ✅ | ✅（每 .java 文件产 FILE 节点）| ✅（W8 每 .rs 文件产 FILE 节点）| ✅ | ✅ |
| `CLASS` | N/A | ✅ | N/A | ⚠️ 看 grammar | ✅ |
| `STRUCT` | ✅ | N/A（用 CLASS） | ✅（W8 rust-analyzer kind=Struct）| ⚠️ | N/A |
| `INTERFACE` | ✅ | ✅ | ✅（W8 rust-analyzer trait kind=Interface）| ⚠️ | ❌（Python protocol 暂不识别） |
| `FUNCTION` | ✅ | ❌（Java 无顶层函数；treesitter 仅产 METHOD）| ✅（W8 rust-analyzer 自由 fn）| ✅ | ✅ |
| `METHOD` | ✅ | ✅ | ✅（W8 rust-analyzer impl 内 fn）| ✅ | ✅ |
| `VARIABLE` | ✅ package-level | ✅（JDT kind=13）| ✅（W8 rust-analyzer static + fn-local let）| ⚠️ | ✅ |
| `CONSTANT` | ✅ | ✅（JDT kind=14）| ✅（W8 rust-analyzer const + enum variant）| ⚠️ | ✅ |
| `ENUM` | ⚠️（Go 无原生 enum；const block 模式可识别但 analyzer 暂未产 ENUM 节点）| ✅ | ✅（W8 rust-analyzer kind=Enum）| ⚠️ | ❌（Python `enum.Enum` 暂不识别） |
| `TYPE_ALIAS` | ✅ `type X = Y` | ❌（Java 无 type alias） | ❌（treesitter 暂未产；Rust `type X = Y` 应可识别但未实现）| ❌ | ❌ |
| `FIELD` | ✅ | ✅（JDT kind=8）| ✅（W8 rust-analyzer kind=Field）| ✅ | ✅ |
| `PARAMETER` | ✅ | ✅（JDT kind=8 inside METHOD）| ❌（treesitter 暂未产 PARAMETER）| ✅ | ✅ |
| `BASIC_BLOCK` | ✅ go/ssa | ❌（无 SSA） | ❌（无 SSA） | ❌ | ❌ |
| `NAMED_TYPE` | ✅ `type X int` | N/A（Java 无 named type） | ❌（treesitter 暂未产；Rust newtype 应可识别但未实现）| ❌ | N/A |
| `RESULT` | ✅ named/anonymous return | ❌（treesitter 暂未产）| ❌（treesitter 暂未产）| ❌ | ❌ |
| `TYPE_PARAM` | ❌（Go generics 已支持但 analyzer 暂未产 TYPE_PARAM 节点）| ✅（JDT DocumentSymbol TypeParameter）| ✅（W8 rust-analyzer kind=TypeParameter）| ❌ | ⚠️（PEP 695） |

### 2.3 EdgeType 能力矩阵（32 项）

#### 容器关系（Structural · 4 项）

| EdgeType | Go Worker | Java Worker | Rust Worker | Treesitter Worker | Future Python Worker |
|---|---|---|---|---|---|
| `CONTAINS` | ✅ | ✅ | ✅（W8 symbols.go parent_id + W9 edges.go file→mod/struct→field/method/trait→method）| ✅ | ✅ |
| `DEFINES` | ✅ | ✅（W4 walkSymbols 推导）| ✅（W8 symbols.go 内嵌：struct→field/method, enum→variant, mod→const, trait→method, fn→var）| ✅ | ✅ |
| `DECLARES` | ✅ | ✅（W4 file → top-level type）| ✅（W9 edges.go file → top-level struct/enum/trait/fn）| ✅ | ✅ |
| `IMPORTS` | ✅ | ✅（W4 regex import 解析）| ⚠️（W9 imports.go heuristic_rust_use_regex；target_id=`use:<path>` 字符串）| ⚠️ | ✅ |

#### 类型层级（Type · 7 项）

| EdgeType | Go Worker | Java Worker | Rust Worker | Treesitter Worker | Future Python Worker |
|---|---|---|---|---|---|
| `IMPLEMENTS` | ✅（隐式 + 合成 provenance=`heuristic_go_interface_implements`） | ✅（W4 typeHierarchy interface supertypes）| ⚠️（W9 edges.go heuristic_rust_impl_regex `impl Trait for Type`）| ⚠️ | ❌ |
| `EXTENDS` | N/A（Go 不支持继承） | ✅（W4 typeHierarchy class supertypes）| ⚠️（W9 edges.go heuristic_rust_supertrait_regex `trait Foo: Bar + Baz`）| ⚠️ | ⚠️（Python 多继承） |
| `EMBEDS` | ✅ Go 嵌入 | N/A | N/A | ❌ | N/A |
| `ALIASES` | ✅ `type X = Y` | N/A | ❌（treesitter 暂未提取）| ❌ | ❌ |
| `UNDERLYING` | ❌（`type X int` 暂未产 UNDERLYING 边）| N/A | ❌（treesitter 暂未提取）| ❌ | N/A |
| `CONSTRAINS` | ❌（`[T comparable]` 约束暂未产 CONSTRAINS 边）| ⚠️（Java generic bound regex heuristic）| ⚠️（W10 heuristics.go `<T: Bound>` / `where T: Bound` regex）| ❌ | ❌ |
| `TYPE_PARAM_OF` | ❌（依赖 TYPE_PARAM 节点；该节点未产）| ✅（TYPE_PARAM → class/interface/method）| ✅（W8 symbols.go：TYPE_PARAM → struct/trait/fn 主体）| ❌ | ❌ |

#### 调用与引用（Behavioral · 4 项）

| EdgeType | Go Worker | Java Worker | Rust Worker | Treesitter Worker | Future Python Worker |
|---|---|---|---|---|---|
| `CALLS` | ✅ | ✅（JDT callHierarchy outgoingCalls）| ✅（W10 callhierarchy.go rust-analyzer prepareCallHierarchy + outgoingCalls；isolated 模式 silent skip）| ⚠️（仅语法级，缺方法解析） | ⚠️ |
| `REFERENCES` | ❌（设计为兜底，但 Go analyzer 已用专用边覆盖，未产 REFERENCES）| ⚠️（Java identifier fallback heuristic）| ❌（treesitter 暂未产）| ✅ 主要 | ✅ |
| `INSTANTIATES` | ❌（`Foo{}` 等 struct literal 暂未识别为 INSTANTIATES 边）| ⚠️（Java `new` regex heuristic）| ❌（treesitter 暂未提取 `Foo::new()`）| ⚠️ | ⚠️ |
| `TYPE_ASSERTS` | ✅ `x.(T)` | ⚠️（Java cast regex heuristic）| ⚠️（W10 heuristics.go `as TargetType` regex）| ❌ | ❌ |

#### 数据流（Data flow · 4 项）

| EdgeType | Go Worker | Java Worker | Rust Worker | Treesitter Worker | Future Python Worker |
|---|---|---|---|---|---|
| `READS` | ✅ | ⚠️（Java identifier regex heuristic）| ❌（treesitter 暂未做数据流分析）| ❌ | ❌ |
| `WRITES` | ✅ | ⚠️（Java assignment regex heuristic）| ❌（同上）| ❌ | ❌ |
| `ACCEPTS` | ✅ | ✅（JDT DocumentSymbol detail）| ✅（W10 signatures.go rust-analyzer fn detail；receiver self/&self/&mut self 不算 ACCEPTS）| ❌ | ❌ |
| `RETURNS` | ✅ | ✅（JDT DocumentSymbol detail）| ✅（W10 signatures.go rust-analyzer fn detail `-> T`）| ❌ | ❌ |

#### 类型成员（Type member · 2 项）

| EdgeType | Go Worker | Java Worker | Rust Worker | Treesitter Worker | Future Python Worker |
|---|---|---|---|---|---|
| `FIELD_OF_TYPE` | ✅ | ✅（JDT field detail）| ✅（W10 signatures.go rust-analyzer field detail）| ⚠️ | ⚠️ |
| `PROMOTES` | ❌（Go 嵌入仅产 EMBEDS 边；promotion 链未独立产 PROMOTES 边）| N/A | N/A | N/A | N/A |

#### 控制流（CFG · 3 项）

| EdgeType | Go Worker | Java Worker | Rust Worker | Treesitter Worker | Future Python Worker |
|---|---|---|---|---|---|
| `CFG_NEXT` | ✅ go/ssa | ❌（无 SSA） | ❌ | ❌ | ❌ |
| `CFG_TRUE_BRANCH`（Neo4j 短名 `CFG_TRUE`，详见 ADR-0001 §2.4） | ✅ | ❌ | ❌ | ❌ | ❌ |
| `CFG_FALSE_BRANCH`（Neo4j 短名 `CFG_FALSE`） | ✅ | ❌ | ❌ | ❌ | ❌ |

#### 并发原语（Concurrency · 4 项）

| EdgeType | Go Worker | Java Worker | Rust Worker | Treesitter Worker | Future Python Worker |
|---|---|---|---|---|---|
| `SENDS_TO` | ✅ Go channel | N/A | ❌（mpsc / crossbeam channel 暂不识别） | ❌ | ❌ |
| `RECEIVES_FROM` | ✅ | N/A | ❌（同上）| ❌ | ❌ |
| `LAUNCHES` | ✅ goroutine | ⚠️（Java thread/executor regex heuristic）| ❌（treesitter 暂未识别 std::thread::spawn）| ❌ | ❌（treesitter 暂未识别 asyncio.create_task）|
| `SELECTS` | ✅ Go select | N/A | N/A | N/A | N/A |

#### 控制流副作用（Side effect · 3 项）

| EdgeType | Go Worker | Java Worker | Rust Worker | Treesitter Worker | Future Python Worker |
|---|---|---|---|---|---|
| `CAPTURES` | ✅ Go func literal | ⚠️（Java lambda regex heuristic + scope walk）| ❌（treesitter 暂未提取 Rust closure）| ❌ | ❌（treesitter 暂未提取 Python lambda）|
| `DEFERS` | ✅ defer | N/A | N/A（Drop trait 是另一回事） | N/A | N/A |
| `PANICS_WITH` | ❌（panic() 暂未产 PANICS_WITH 边）| ⚠️（JDT method detail throws 子句，partial）| ❌（treesitter 暂未映射 panic!()）| N/A | ❌（treesitter 暂未映射 raise）|

#### 类型转换（Conversion · 1 项）

| EdgeType | Go Worker | Java Worker | Rust Worker | Treesitter Worker | Future Python Worker |
|---|---|---|---|---|---|
| `CONVERTS_TO` | ❌（`T(x)` 等转换暂未产 CONVERTS_TO 边）| ⚠️（Java cast regex heuristic）| ⚠️（W10 heuristics.go `.into()` / `Type::from()` regex）| ❌ | N/A |

### 2.4 为什么不强求"每种类型每种语言都有"

承接 [`docs/research/v1.1-rd-guidance.md`](../research/v1.1-rd-guidance.md) §2.5 codex r2 评审结论：

1. **语言特性差异是事实**：Go 有 goroutine，Java/Rust/Python 没有等价物（thread/spawn/asyncio 各有不同语义，不能简单映射成 `LAUNCHES`）。强行让 Java Worker 产 `LAUNCHES` 边只会让数据噪音化。
2. **Worker 技术栈差异是事实**：Go Worker 用 `go/ssa` 才有 CFG；Java/Rust 没有 SSA-rich 静态分析就是不能产 CFG_*。补 SSA 是 Worker 维度的 RFP 决策，不是词表问题。
3. **partial coverage 比 no coverage 更糟**（CodeGraph 反复强调，见 `docs/research/reference-codegraph-research.md` §3.3）：让 Java Worker 强行产 50% 不完整的 CFG 边，会让 Agent 误以为 CFG 数据可信，比直接 N/A 还差。

**验收原则**：每种 Worker 产出的类型**必须**全部在 ADR-0001 白名单内（fail-fast 由 [`pkg/graph/neo4j/vocab_validator.go`](../../pkg/graph/neo4j/vocab_validator.go) 保证）；**不强求**每种类型在每种语言都有产出。

### 2.5 维护职责

| 时机 | 责任人 | 必做事项 |
|---|---|---|
| 新增 NodeType / EdgeType（ADR-0002 §2.2） | 提案 PR 作者 | 在本 ADR 矩阵追加一列单元格（每个 Worker 一项） |
| 新增 Worker（如未来 Python Worker） | Worker owner | 在本 ADR 矩阵追加一列（18 + 32 = 50 个单元格） |
| Worker 提升能力（例如 Java Worker 接入 SSA） | Worker owner | 把对应单元格从 ❌ 改为 ✅ / ⚠️，PR 必须更新本 ADR |
| 每个 MINOR 版本 ship 前 | 项目 lead | 跑一次 dead vocab 扫描（ADR-0002 §2.7）核对矩阵与实际产出 |

### 2.6 矩阵与 Worker 验证的关系

为防止矩阵与实际产出脱节，CI 流水线必须包含：

1. **存在性测试**：对每个 Worker，跑一个标准 fixture 项目，把实际产出的 (NodeType, count) 与 (EdgeType, count) dump 出来
2. **矩阵一致性校验**：把 dump 与本 ADR 矩阵 cross-check：
   - 矩阵标 ✅ 但实际产 0 条 → CI fail，要么改矩阵要么修 Worker
   - 矩阵标 ❌ 但实际产 > 0 条 → CI fail，矩阵滞后于实际
   - 矩阵标 ⚠️ 暂不校验数量，但要 ≥ 1 条

校验脚本：`scripts/verify_vocab_coverage.sh`（待 v1.1 P0.1 实施阶段创建）。

### 2.7 MCP 工具的语言感知降级

承接矩阵，MCP retrieval 工具应在查询前做语言检查：

- `get_cfg_path(...)`：若项目主语言不是 Go，直接返回"本语言 Worker 暂不产 CFG 数据"提示，不发起 Cypher 查询
- `get_channel_ops(...)`：仅 Go 项目可用
- `get_call_path(...)`：所有项目可用，但 Java/Rust 的覆盖率会显著低于 Go

该降级逻辑在 `pkg/mcp/tools.go` 实现，本 ADR 提供数据依据。

## 3. 影响范围

| 模块 | 影响 |
|---|---|
| 本 ADR 文档 | 每次词表 / Worker 变更必须更新 |
| `scripts/verify_vocab_coverage.sh` | CI 必须跑 |
| MCP retrieval | 接入语言感知降级 |
| 前端 schema 页面 | 可基于本矩阵渲染"本项目支持哪些查询"提示 |
| 第三方 Worker 接入文档 | 必须包含"声明本 Worker 能力矩阵"步骤 |

## 4. 验收

1. 本 ADR 落盘，18 NodeType + 32 EdgeType × 5 Worker = 250 个单元格全部有值
2. CI 流水线包含 `verify_vocab_coverage.sh`
3. MCP `tools.go` 的语言感知降级逻辑实现
4. 至少跑一次 dead vocab 扫描，确认矩阵与实际产出一致

## 5. 风险与降级

| 风险 | 概率 | 缓解 |
|---|---|---|
| 矩阵滞后于 Worker 实际产出 | 高 | CI 强制 verify_vocab_coverage 一致性 |
| 第三方 Worker 接入时不更新矩阵 | 中 | Worker 接入 checklist 强制；PR template 拦截 |
| 用户看到 ❌ 误解为"产品 bug" | 中 | 前端在显示 ❌ 时附文案"该语言/Worker 暂不支持此类型，详见 ADR-0003" |
| ⚠️ 语义模糊（"部分产出"到底是多少？）| 中 | v1.2 时可考虑改为 (✅/⚠️ + 覆盖率百分比) 二段式 |

## 6. 与 ADR-0001 / 0002 的关系

- **ADR-0001 是上限**：定义"哪些类型存在"
- **ADR-0003 是覆盖**：定义"哪些 Worker 真的产出哪些类型"
- **ADR-0002 是流程**：定义"如何演进上限"

三者关系：上限变（ADR-0002 流程触发的 ADR-0001 修订）→ 必须同步更新覆盖（ADR-0003）；覆盖提升（Worker 能力进化）→ 仅 ADR-0003 更新，不动 ADR-0001。

## 7. 参考资料

- [ADR-0001](./0001-vocabulary.md)：v1.1 canonical 词表
- [ADR-0002](./0002-vocabulary-evolution.md)：词表演进规范
- [ADR-0004](./0004-vocabulary-domain-range.yaml)：domain/range 约束
- `docs/research/v1.1-rd-guidance.md` §2.5（codex r2 评审：跨语言验收标准修订）
- `docs/research/reference-codegraph-research.md` §3.3（partial coverage 反直觉案例）
- `pkg/analyzer/golang/cfg.go:268-270`（Go Worker CFG 边产出实例）
- `pkg/graph/neo4j/writer.go:692-693`（NodeType fail-fast 入口）

---

## 8. Changelog

| 版本 | 日期 | 摘要 | 来源 |
|---|---|---|---|
| 0.6.2 | 2026-05-26 | **Rust rust-analyzer Worker W10 EdgeType batch 2**：Rust 列 EdgeType 从 W9 7 unique 跃迁至 **14 unique** ≥12 验收。新增 ✅（Tier 1 LSP/detail）：`CALLS`（callhierarchy.go callHierarchy outgoing）/ `ACCEPTS` / `RETURNS` / `FIELD_OF_TYPE`（signatures.go detail 解析）。新增 ⚠️（Tier 2 regex）：`CONSTRAINS`（`<T: Bound>` / `where`）/ `TYPE_ASSERTS`（`as T`）/ `CONVERTS_TO`（`.into()` / `Type::from()`）。Rust analyzer 累计：11 NodeType + 14 EdgeType ≥12 ✅。 | task `202605262146-v1.2-W10-rust-edgetype-batch2` |
| 0.6.1 | 2026-05-26 | **Rust rust-analyzer Worker W9 EdgeType batch 1 + W11 e2e harness**：Rust 列 EdgeType **7 unique** ≥5 验收：W8 symbols.go silent emit `CONTAINS` / `DEFINES` / `TYPE_PARAM_OF` ✅；W9 edges.go + imports.go 新增 `DECLARES` ✅ / `IMPORTS` ⚠️ / `IMPLEMENTS` ⚠️ / `EXTENDS` ⚠️（后 3 Tier 2 regex heuristic）。W11 ship Rust analyzer docker e2e harness (cmd/spike-rust + scripts/spike-rust-e2e.sh)，与 Java W6 模式对齐。 | task `202605262130-v1.2-W9-rust-edgetype-batch1` + `202605262134-v1.2-W11-rust-e2e-docker` |
| 0.6.0 | 2026-05-26 | **Rust rust-analyzer Worker W8 NodeType 产出**：Rust 列从 W7 framework 阶段（0 NodeType 实测）跃迁至 W8 实测 **11 NodeType** ✅。新增 / 升级 ✅：`MODULE` / `FILE` / `STRUCT` / `INTERFACE`(trait) / `FUNCTION` / `METHOD` / `FIELD` / `VARIABLE` / `CONSTANT` / `ENUM` / `TYPE_PARAM`。`PACKAGE` 修正为 ❌（W8 用 MODULE 表达 mod，crate-level PACKAGE 暂不产）。EdgeType 留 W9-W10 batch。 | task `202605262113-v1.2-W8-rust-nodetype` |
| 0.5.0 | 2026-05-26 | **Java JDT Worker W6 收口**：Java 列新增 +1 NodeType (`MODULE`)；+6 EdgeType 升 ⚠️ (`INSTANTIATES` / `READS` / `WRITES` / `CAPTURES` / `LAUNCHES` / `REFERENCES`，全 Tier 2 heuristic)。同时审计修正 W3/W4 stale 单元格：+6 NodeType (`PACKAGE` / `FILE` / `VARIABLE` / `CONSTANT` / `FIELD` / `PARAMETER`) + +5 EdgeType (`DEFINES` / `DECLARES` / `IMPORTS` / `IMPLEMENTS` / `EXTENDS`) 从 ❌（treesitter）升 ✅（JDT）。Java 累计：**12 NodeType + 21 EdgeType ✅/⚠️**（kickoff §5 EdgeType 22+ 差 1，作 W7 follow-up；不强加 partial CFG 以遵循 §2.4）。 | task `202605260957-v1.2-W6-java-e2e-docker` |
| 0.4.0 | 2026-05-26 | **Java JDT Worker W5 能力升级**：Java 列新增 +1 NodeType (`TYPE_PARAM`)；+5 EdgeType 升 ✅（`TYPE_PARAM_OF` / `ACCEPTS` / `RETURNS` / `FIELD_OF_TYPE` / `CALLS`）；+4 EdgeType 升 ⚠️（`PANICS_WITH` detail partial；`CONSTRAINS` / `TYPE_ASSERTS` / `CONVERTS_TO` heuristic）。 | task `202605260525-v1.2-W5-java-edgetype-batch2` |
| 0.3.0 | 2026-05-26 | **Java / Rust 列实测校对**：基于 `pkg/analyzer/treesitter/{java,rust}.go` grep 实测，修正大量"过乐观"标记。实测产出：Treesitter Java = 4 NodeType (CLASS, INTERFACE, METHOD, ENUM) + 1 EdgeType (CONTAINS)；Treesitter Rust = 6 NodeType (PACKAGE, STRUCT, INTERFACE, ENUM, FUNCTION, METHOD) + 0 EdgeType。其余设计期标 ✅/⚠️ 的几乎全部降为 ❌（"语言可行但 treesitter Worker 暂未实现"）。N/A 标记保留。CFG / 并发 / 数据流等深度边类型仍 ❌（需 SSA 级分析，不是 treesitter 能产）。 | v1.1 sprint W9 P2.1 sub-task |
| 0.2.0 | 2026-05-26 | **Go 列实测校对**：基于 `pkg/analyzer/golang/` grep 实测，修正 11 项与设计期推断不符的标记。修后 Go 列产出实测：14/18 NodeType + 22/32 EdgeType 真产出（不算 N/A）；其余 11 项标 ❌（"语言可行但 analyzer 未实现"）。改动列表：MODULE / ENUM / TYPE_PARAM 三个 NodeType；UNDERLYING / CONSTRAINS / TYPE_PARAM_OF / REFERENCES / INSTANTIATES / PROMOTES / PANICS_WITH / CONVERTS_TO 八个 EdgeType。 | v1.1 sprint W1 P0.1 sub-task |
| 0.1.0 | 2026-05-25 | 初版（task `202605251153-v1.1-p0-foundation` 设计阶段）| — |

### 实测方法论（Go 列）

- 数据来源：跑 `grep -rE "irv1\.(Node\|Edge)Type_(NODE\|EDGE)_TYPE_[A-Z_]+" pkg/analyzer/golang/ --include='*.go' -h | grep -v "_test"` 实测 Go analyzer 真实引用的 NodeType / EdgeType
- 实测时间：本次 P0.1 sub-task W1（2026-05-26）
- 覆盖判定标准：
  - ✅ = analyzer 主动产出且语义正确（grep 确认）
  - ⚠️ = 部分场景产出 / 粒度不全 / 语言概念存在但实现部分
  - ❌ = 语言上可行但 analyzer 暂未实现（grep 未见，但语言不阻塞未来实现）
  - N/A = 语言本身不存在此概念，永远不会产出
- 后续 Java / Rust / Treesitter / Python 列采用同方法（按 P2.1 W9-W12 落实）
