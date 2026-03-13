# 现状分析：数据流分析

## 当前功能实现位置

### IR 层
- `proto/ir/v1/analysis.proto` — 已定义 EDGE_TYPE_READS(11), EDGE_TYPE_WRITES(12), EDGE_TYPE_REFERENCES(8)
- `proto/ir/v1/analysis.pb.go` — Go 常量已生成

### Neo4j 层
- `pkg/graph/neo4j/writer.go` — `edgeTypeToRelType()` 已映射 READS→"READS", WRITES→"WRITES", REFERENCES→"REFERENCES"

### 分析器层
- `pkg/analyzer/golang/collector.go` — 持有 `prog *ssa.Program` 但仅用于调用图
- `pkg/analyzer/golang/ir_converter.go` — 生成 CONTAINS/DEFINES/EMBEDS/CALLS 边，从未生成 READS/WRITES
- `pkg/analyzer/golang/cfg.go` — 已遍历 SSA 指令，识别 Store/Call/Return 等类型

### 前端
- `EDGE_TYPE_STYLES` 仅包含 6 种类型（CALLS/CONTAINS/DEFINES/CFG_NEXT/CFG_TRUE/CFG_FALSE）
- READS/WRITES/REFERENCES 使用默认灰色样式

## 关键代码路径
1. `analyzer.go:analyzeWithOpts()` → 构建 SSA → 构建调用图 → 收集信息 → 转换 IR
2. `collector.go:Collect()` → collectPackageInfo → collectTypeInfo → collectFunctionInfo → collectCallGraphInfo
3. `ir_converter.go:ToIR()` → 遍历包/类型/函数，生成 IR 节点和边

## 已知问题
- IR 定义了数据流边类型但从未填充 — 这是能力报告中标注的"最大差距"之一
- `cfg.go` 的 `instrSummary()` 已识别 ssa.Store 但仅输出文本摘要，未用于数据流

## 与本次需求相关的模块
- SSA 指令类型：Store（写入）、FieldAddr（字段访问）、IndexAddr（索引访问）、UnOp（解引用/读取）、Alloc（分配）
- SSA Value 接口：`Referrers()` 可获取值的所有使用点
- 已有节点 ID 方案：`func:{pkg}.{name}`, `method:{pkg}.{type}.{name}`, `field:{pkg}.{type}.{name}`
