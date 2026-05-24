# 方案设计：数据流分析

## 候选方案

### 方案 A：指令级数据流（粒度最细）
为每条 SSA 指令生成 READS/WRITES 边。
- 优点：最完整的数据流信息
- 缺点：边数量爆炸（一个中型函数可能产生数百条数据流边），Neo4j 和前端性能不可接受

### 方案 B：函数-字段/变量级数据流（推荐）
分析每个函数/方法读写了哪些结构体字段和全局变量，生成函数→字段/变量的 READS/WRITES 边。
- 优点：粒度适中，边数可控，语义价值高（"这个函数修改了哪些字段"）
- 缺点：丢失函数内部的精确数据流顺序

### 方案 C：Def-Use 链
追踪每个值的定义和使用，生成 DEF_USE 边。
- 优点：精确的数据依赖
- 缺点：需要新增 IR 边类型，需要新节点类型表示 SSA 值

## 最终方案：方案 B — 函数-字段/变量级数据流

### 选择理由
1. 复用已有的 READS/WRITES IR 边类型，无需扩展 proto
2. 复用已有的 Function/Method/Field/Variable 节点，无需新节点类型
3. 边数可控：每个函数最多产生"读写的字段数"条边
4. 语义清晰：用户可直接看到"函数 A 写入了字段 X"

### 提取逻辑
遍历每个函数的 SSA BasicBlock 和指令：
1. `ssa.FieldAddr` → 获取字段名，结合后续 `ssa.Store`/`ssa.UnOp` 判断读写
2. `ssa.Store` → 检查目标是否是 FieldAddr，是则为 WRITES
3. 对于全局变量的读写，通过 `ssa.Global` 引用追踪
4. 去重：同一函数对同一字段的多次读/写只生成一条边

### 变更点清单
| 文件 | 变更 |
|------|------|
| `pkg/analyzer/golang/dataflow.go` | 新增：数据流提取核心逻辑 |
| `pkg/analyzer/golang/analyzer.go` | 调用数据流提取，将结果追加到 IR |
| `pkg/analyzer/golang/collector.go` | 新增 DataFlowInfo 收集 |
| `web/app/.../graph/page.tsx` | 新增 READS/WRITES 边样式 |
| `pkg/api/graph/dto.go` | Insights summary 新增 reads/writes 计数 |

### 接口/数据结构变更
- 无 API 接口变更
- Neo4j 新增 READS/WRITES 关系（映射已存在）
- 前端新增两种边样式

### 兼容性影响
- 纯增量变更，不影响已有功能
- 老项目重新分析后会新增数据流边

### 回滚方案
- 回退代码，Neo4j 中 READS/WRITES 关系可用 Cypher 清理

### 验证方案
- 单元测试：验证 SSA 指令→数据流边的提取逻辑
- 后端编译检查
- 前端编译检查
- 分析示例项目验证 Neo4j 中产生 READS/WRITES 关系
