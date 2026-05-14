# Go 程序图分析能力评估报告

> 项目：Code Scalpel Go Semantic
> 日期：2026-03-12
> 目的：对照 Go 程序"五类执行图"分析方案，评估本项目当前实现程度与后续路线

---

## 一、五类图分析方案总览

| # | 图类型 | 核心问题 | 典型工具/方案 | 静态/动态 |
|---|--------|---------|-------------|----------|
| 1 | **调用图（Call Graph）** | 函数/方法之间谁调用谁 | `golang.org/x/tools/go/callgraph`、`go-callvis` | 静态 |
| 2 | **控制流图（CFG）** | 单个函数内部 if/for/switch/return 分支 | `golang.org/x/tools/go/cfg` | 静态 |
| 3 | **代码属性图（CPG）** | AST + 控制流 + 数据流统一图 | Joern `gosrc2cpg` | 静态 |
| 4 | **运行时轨迹图（Trace）** | goroutine 调度、syscall、GC 等真实事件 | `runtime/trace` + `go tool trace` / `gotraceui` | 动态 |
| 5 | **性能热点图（Profile）** | 采样调用栈、CPU/内存瓶颈 | `pprof` + `go tool pprof` | 动态 |

---

## 二、当前项目已实现的能力

### 2.1 调用图（Call Graph）—— ✅ 已实现，成熟度较高

**实现位置：**
- `pkg/analyzer/golang/callgraph.go` — 调用图构建
- `pkg/analyzer/golang/collector.go` — 调用图数据采集
- `pkg/analyzer/golang/ir_converter.go` — 调用图转 IR 格式

**支持的算法：**
| 算法 | 精度 | 速度 | 说明 |
|------|------|------|------|
| CHA (Class Hierarchy Analysis) | 低（过度近似） | 快 | 基于类型层次结构 |
| RTA (Rapid Type Analysis) | 中 | 中 | 考虑实际可达类型 |
| Static | 高（仅直接调用） | 最快 | 只追踪静态可确定的调用 |

**数据流：**
1. `go/packages` 加载包 → `go/ssa` 构建 SSA → callgraph 算法生成调用图
2. `Collector` 将 `callgraph.Graph` 转换为 `CallGraphInfo`（节点 + 边）
3. `ToIR()` 转换为统一 IR 格式（`CALLS` 边类型）
4. 写入 Neo4j，前端 G6 可视化

**已有导出格式：**
- DOT (Graphviz)、Cytoscape.js、JSON、CSV、RDF/Turtle、Digraph、Text

**当前缺失：**
- 未集成 VTA (Variable Type Analysis) 算法（`golang.org/x/tools/go/callgraph/vta`），这是目前精度最高的静态调用图算法
- 未集成指针分析（`golang.org/x/tools/go/pointer`），可以提供更精确的间接调用解析
- 调用图缺少调用点位置的精确行列号（`parseLocation` 当前只保存文件名，未解析行号）

---

### 2.2 控制流图（CFG）—— ❌ 未实现

**当前状态：** 项目中没有任何 CFG 相关代码。IR 的 `NodeType` 和 `EdgeType` 枚举中也没有 CFG 相关的类型定义（如 BasicBlock、Branch、ConditionalJump 等）。

**影响：** 无法回答"某个函数内部有多少个分支路径""是否存在不可达代码""循环复杂度是多少"等问题。

---

### 2.3 代码属性图（CPG）—— ⚠️ 部分实现

**当前状态：** 项目在以下方面具备 CPG 的"雏形"：

| CPG 组成部分 | 当前实现 | 说明 |
|-------------|---------|------|
| AST 信息 | ✅ 部分 | 通过 tree-sitter 和 go/types 提取结构化实体（Package, Struct, Function, Method, Field, Interface 等） |
| 调用关系 | ✅ 已有 | CALLS 边 |
| 类型关系 | ✅ 已有 | IMPLEMENTS, EMBEDS, EXTENDS, CONTAINS, DEFINES |
| 数据流 | ⚠️ 极少 | IR 定义了 READS / WRITES / REFERENCES 边类型，但 Go 分析器 **几乎没有实际生成** 这些边 |
| 控制流 | ❌ 无 | 没有 CFG 信息 |
| 跨过程数据流 | ❌ 无 | 没有 taint analysis / 跨函数数据追踪 |

**结论：** 当前实现的是"代码知识图谱"（偏结构与依赖关系），距离真正的 CPG（含控制流 + 数据流）还有显著差距。

---

### 2.4 运行时轨迹图（Trace）—— ❌ 未实现

**当前状态：** 项目完全没有运行时分析相关功能。不具备：
- 采集 `runtime/trace` 数据的能力
- 解析 trace 文件的能力
- goroutine 时间线可视化

---

### 2.5 性能热点图（Profile）—— ❌ 未实现

**当前状态：** 项目不具备 pprof 集成。不具备：
- 采集或导入 pprof profile 的能力
- 将性能热点数据叠加到代码知识图谱上的能力
- 火焰图或调用栈采样可视化

---

## 三、能力矩阵总结

| 图类型 | 实现状态 | 完成度 | 优先级建议 |
|--------|---------|--------|-----------|
| 调用图（Call Graph） | ✅ 已实现 | 70% | 增加 VTA 算法、修复位置解析 |
| 控制流图（CFG） | ❌ 未实现 | 0% | **高** — 是 CPG 的必要基础 |
| 代码属性图（CPG） | ⚠️ 部分 | 25% | **高** — 需要 CFG + 数据流补齐 |
| 运行时轨迹图（Trace） | ❌ 未实现 | 0% | 中 — 与静态分析互补 |
| 性能热点图（Profile） | ❌ 未实现 | 0% | 低 — 可后期叠加 |

---

## 四、实现路线建议

### 阶段一：补齐调用图短板（工作量：小）

**目标：** 将调用图从 70% 提升到 90%

1. **集成 VTA 算法**
   - 引入 `golang.org/x/tools/go/callgraph/vta`
   - 在 `callgraph.go` 中新增 `AlgorithmVTA`
   - VTA 是目前精度最高且性能可接受的调用图算法

2. **修复位置解析**
   - `ir_converter.go:parseLocation()` 当前未解析行号列号
   - 需要将 `"file.go:10:5"` 格式正确拆分为 `start_line` / `start_column`

3. **调用图过滤**
   - 添加标准库过滤选项（当前调用图可能包含大量 `runtime.*`、`fmt.*` 等标准库调用）
   - 支持按包路径前缀过滤

### 阶段二：实现函数级 CFG（工作量：中）

**目标：** 为每个函数生成控制流图

1. **IR 扩展**
   - 新增节点类型：`NODE_TYPE_BASIC_BLOCK`
   - 新增边类型：`EDGE_TYPE_CFG_SUCCESSOR`、`EDGE_TYPE_CFG_BRANCH_TRUE`、`EDGE_TYPE_CFG_BRANCH_FALSE`

2. **Go 分析器实现**
   - 方案 A：使用 `golang.org/x/tools/go/cfg` 包（官方，基于 AST 级别的 CFG）
   - 方案 B：利用已有的 SSA 表示（SSA 的 `ssa.BasicBlock` 本身就是 CFG）—— **推荐此方案**，因为项目已经构建了 SSA
   - SSA 的每个 `BasicBlock` 有 `Succs`（后继块列表）、`Preds`（前驱块列表）和 `Instrs`（指令列表）

3. **可视化**
   - 前端新增函数内部 CFG 视图，展示基本块和分支关系
   - 可计算圈复杂度（cyclomatic complexity）= 边数 - 节点数 + 2

4. **实现细节（SSA 方案）：**
   ```go
   // 遍历 SSA 函数的基本块
   for _, block := range ssaFunc.Blocks {
       // block.Index — 块编号
       // block.Instrs — 指令列表
       // block.Succs — 后继块
       // block.Preds — 前驱块
       // 对于 *ssa.If 指令，Succs[0] 是 true 分支，Succs[1] 是 false 分支
   }
   ```

### 阶段三：补齐数据流分析，走向 CPG（工作量：大）

**目标：** 实现函数内和跨函数的数据流分析

1. **函数内数据流（基于 SSA）**
   - SSA 本身就是一种数据流表示：每个值只被定义一次，使用者直接引用定义
   - 遍历 SSA 指令，提取 READS / WRITES 边
   - 对于 `ssa.Store` 指令 → 生成 WRITES 边
   - 对于 `ssa.FieldAddr` / `ssa.IndexAddr` → 生成 READS 边
   - 对于 `ssa.UnOp`（解引用）→ 生成 READS 边

2. **跨函数数据流**
   - 基于调用图 + SSA，追踪参数和返回值的数据流动
   - 标记 ACCEPTS / RETURNS 边的实际数据来源

3. **Def-Use 链**
   - 利用 SSA 的 `Value.Referrers()` 获取每个定义的所有使用点
   - IR 新增 `EDGE_TYPE_DATA_FLOW` 或 `EDGE_TYPE_DEF_USE`

4. **替代方案：集成 Joern**
   - 如果自建 CPG 工作量过大，可考虑集成 Joern 的 `gosrc2cpg`
   - Joern 生成标准 CPG，然后导入到 Neo4j
   - 缺点：引入 JVM 依赖，架构复杂度增加

### 阶段四：运行时分析集成（工作量：中）

**目标：** 支持导入和可视化 Go 运行时数据

1. **Trace 集成**
   - 支持上传 `runtime/trace` 文件
   - 使用 `internal/trace` 包解析 trace 数据（注意：该包在 Go 1.22+ 有公开的 `trace` 包）
   - 提取 goroutine 创建/销毁、调度事件、syscall、GC 事件
   - 将 trace 中的函数调用与静态调用图关联

2. **前端可视化**
   - goroutine 时间线（类似 `go tool trace` 的时间线视图）
   - 标注实际执行路径到调用图上（高亮"真正走过的边"）

3. **Trace 与静态图的关联**
   - 通过函数签名匹配，将 trace 中的函数映射到知识图谱节点
   - 在 Neo4j 中为实际调用的边添加 `runtime_hit_count` 属性

### 阶段五：性能分析叠加（工作量：小）

**目标：** 将 pprof 数据与代码知识图谱融合

1. **Profile 导入**
   - 支持上传 `pprof` profile 文件（CPU、内存、goroutine、mutex）
   - 使用 `github.com/google/pprof/profile` 包解析

2. **热点叠加**
   - 将 profile 中的函数采样数映射到知识图谱节点
   - 在 Neo4j 节点上添加 `cpu_samples`、`alloc_bytes` 等属性
   - 前端通过节点颜色/大小表达热度

3. **瓶颈路径分析**
   - 在调用图中标注"热路径"（从 main 到热点函数的关键路径）
   - 结合调用图边的权重（采样次数）进行关键路径分析

---

## 五、技术栈与依赖评估

### 已有依赖（直接可复用）

| 依赖 | 当前用途 | 可扩展用途 |
|------|---------|-----------|
| `golang.org/x/tools/go/ssa` | SSA 构建 | CFG 提取（`ssa.BasicBlock`）、数据流分析 |
| `golang.org/x/tools/go/callgraph` | CHA/RTA/Static 算法 | 新增 VTA 算法 |
| `golang.org/x/tools/go/packages` | 包加载 | 无需扩展 |
| `github.com/neo4j/neo4j-go-driver/v5` | 图存储 | 存储 CFG、数据流边 |
| `github.com/tree-sitter/go-tree-sitter` | 多语言 AST | 可用于非 Go 语言的 CFG 近似提取 |

### 需要新增的依赖

| 依赖 | 用途 | 阶段 |
|------|------|------|
| `golang.org/x/tools/go/callgraph/vta` | VTA 调用图算法 | 阶段一 |
| `github.com/google/pprof/profile` | pprof 文件解析 | 阶段五 |
| Go 1.22+ `runtime/trace` 解析包 | trace 文件解析 | 阶段四 |

---

## 六、IR 扩展方案

当前 IR（`proto/ir/v1/analysis.proto`）需要为新图类型扩展：

```protobuf
// 新增节点类型
enum NodeType {
    // ... 现有类型 ...
    NODE_TYPE_BASIC_BLOCK = 14;    // CFG 基本块
}

// 新增边类型
enum EdgeType {
    // ... 现有类型 ...
    EDGE_TYPE_CFG_NEXT = 14;       // CFG 后继
    EDGE_TYPE_CFG_TRUE = 15;       // 条件分支 true
    EDGE_TYPE_CFG_FALSE = 16;      // 条件分支 false
    EDGE_TYPE_DATA_FLOW = 17;      // 数据流（def → use）
}
```

---

## 七、总结与建议

### 当前定位
本项目定位为**语义代码知识图谱平台**，已在调用图和结构化实体提取方面建立了较完整的基础。统一 IR + Neo4j + G6 可视化 + RAG 检索的架构设计为后续扩展提供了良好的基础。

### 最大差距
1. **CFG 缺失**是当前最大的短板——项目已经有 SSA，但没有利用 SSA 的 `BasicBlock` 提取控制流信息
2. **数据流分析几乎为零**——IR 定义了 READS/WRITES 边类型但从未真正生成
3. **没有任何动态分析能力**——纯静态分析无法回答"程序实际怎么跑的"

### 推荐优先级
1. **立即可做**：VTA 算法集成 + 位置解析修复（1-2 天）
2. **短期重点**：基于 SSA BasicBlock 的 CFG 提取（3-5 天）
3. **中期目标**：SSA 级数据流分析，补齐 READS/WRITES/DATA_FLOW 边（1-2 周）
4. **长期方向**：Trace/Profile 集成，实现"静态图 + 动态数据"的融合视图

### 核心原则
> **不存在一种方案能完美翻译任意 Go 程序为单一完整的执行图。** 静态分析给出"可能发生的图"，运行时分析给出"某次实际运行的图"。本项目的价值在于：将多种图分析结果统一到同一个知识图谱中，提供多维度、可交互的代码理解能力。
