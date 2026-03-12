# 需求分析

## 需求背景

当前 Go 代码分析器（SSA 分析器和 Tree-sitter 分析器）能解析到 Struct 级别，但不提取 Struct 内部的字段（Field）。Proto 定义和 Neo4j 写入层已支持 `NODE_TYPE_FIELD`，但从未被实例化。

## 目标

在两个 Go 分析器中补齐 Struct Field 提取能力：
1. SSA 分析器：通过 `go/types` API 提取字段名、类型、位置、是否嵌入、是否导出
2. Tree-sitter 分析器：通过 AST 节点 `field_declaration` 提取字段
3. IR 转换层：生成 FIELD 节点 + Struct→Field 的 CONTAINS 边
4. 嵌入字段（embedded field）生成 EMBEDS 边

## 非目标

- 不改变 Proto 定义（`NODE_TYPE_FIELD` 和 `EDGE_TYPE_EMBEDS` 已存在）
- 不改变 Neo4j writer（已支持 Field 标签和 EMBEDS 关系类型）
- 不改变前端（已有 Field 样式定义）

## 影响范围

- `pkg/analyzer/golang/collector.go` — TypeInfo 增加 Fields，collectTypeInfo 增加字段采集
- `pkg/analyzer/golang/ir_converter.go` — ToIR 增加 FIELD 节点和边
- `pkg/analyzer/treesitter/go.go` — extractTypeDecl 增加字段提取

## 验收标准

| 编号 | 标准 |
|------|------|
| 1 | SSA 分析器能从 Go struct 中提取所有字段 |
| 2 | Tree-sitter 分析器能从 Go struct 中提取所有字段 |
| 3 | 字段以 NODE_TYPE_FIELD 节点写入 Neo4j |
| 4 | Struct → Field 生成 CONTAINS 边 |
| 5 | 嵌入字段额外生成 EMBEDS 边（从 Struct 到被嵌入的类型） |
| 6 | 字段节点包含 properties: type（字段类型）、exported、tag（如有） |
| 7 | Go 编译通过 |
