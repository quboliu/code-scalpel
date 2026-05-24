# 需求分析：数据流分析

## 需求背景
项目当前实现了调用图和控制流图，但数据流分析几乎为零。IR 定义了 READS/WRITES/REFERENCES 边类型但分析器从未生成这些边。这是 CPG（代码属性图）的关键缺失部分。

## 目标
- 基于已有的 SSA 表示，提取函数内部的数据流信息
- 生成 READS/WRITES 边，记录变量/字段的读写关系
- 前端可视化数据流边，用户可在图中查看数据依赖

## 非目标
- 跨函数数据流追踪（taint analysis）— 留给后续阶段
- 指针分析集成 — 复杂度过高，暂不实施
- 完整的 def-use 链 — 本阶段聚焦 READS/WRITES 级别

## 输入输出
- 输入：Go SSA Program（已有）
- 输出：READS/WRITES IR 边，写入 Neo4j，前端可视化

## 影响范围
- `pkg/analyzer/golang/` — 新增数据流提取逻辑
- `pkg/analyzer/golang/ir_converter.go` — 将数据流信息转换为 IR 边
- `web/app/src/.../graph/page.tsx` — 新增 READS/WRITES 边样式
- 前端 Insights 面板可展示数据流统计

## 约束条件
- 不引入新的外部依赖
- 复用已有 SSA 构建结果
- 边数量可能很大，需要考虑过滤或限制

## 风险点
- 大型项目可能产生海量 READS/WRITES 边，影响 Neo4j 写入性能和前端渲染
- 需要合理粒度：函数级（函数读写了哪些字段/全局变量）而非指令级

## 验收标准
1. 分析 Go 项目后 Neo4j 中出现 READS/WRITES 关系
2. 前端图中可看到数据流边（不同颜色/样式区分）
3. 后端编译通过、单元测试通过
4. 前端编译通过
