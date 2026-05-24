# 修改说明

## 改了什么

### 1. SSA 分析器 — 字段采集（`pkg/analyzer/golang/collector.go`）

- 新增 `FieldInfo` 结构体：Name, TypeName, Position, Embedded, Exported, Tag
- `TypeInfo` 新增 `Fields []FieldInfo` 字段
- `collectTypeInfo()` 新增字段采集逻辑：
  - 检查 `named.Underlying()` 是否为 `*types.Struct`
  - 遍历 `st.NumFields()`，对每个字段提取名称、类型、位置、嵌入/导出标记、struct tag

### 2. IR 转换层 — FIELD 节点生成（`pkg/analyzer/golang/ir_converter.go`）

- 在 Struct 的 Method 循环之后，新增 Field 循环
- 每个字段生成 `NODE_TYPE_FIELD` 节点：
  - ID 格式：`field:{pkg}.{struct}.{field}`
  - Properties：type（字段类型）、exported、tag（如有）、embedded（如嵌入）
- Struct → Field 生成 `EDGE_TYPE_CONTAINS` 边
- 嵌入字段额外生成 Struct → 被嵌入类型的 `EDGE_TYPE_EMBEDS` 边（仅在同包内类型已知时）

### 3. Tree-sitter 分析器 — AST 字段提取（`pkg/analyzer/treesitter/go.go`）

- `extractTypeDecl()` 新增 struct 字段提取逻辑：
  - 查找 `struct_type` → `field_declaration_list` → `field_declaration`
  - 对每个 field_declaration 调用新方法 `extractFieldDecl()`
- 新增 `extractFieldDecl()` 方法：
  - 命名字段：查找 `field_identifier` 子节点
  - 嵌入字段：查找 `type_identifier` / `qualified_type` / `pointer_type` 子节点
  - 生成 FIELD 节点 + CONTAINS 边

## 为什么这么改

- 用户需要在文件图谱中看到结构体内的字段级别实体
- Proto 和 Neo4j 层已支持 Field，只需在分析器和转换层补齐

## 接口变更

无。仅后端分析逻辑变更，不影响 API 签名。

## 回滚预案

撤销三个文件的修改即可。已有的 Neo4j 数据中的 Field 节点不影响功能。

## 已知限制

- 嵌入字段的 EMBEDS 边仅在被嵌入类型位于同一包内时才能建立（跨包类型在当前两轮扫描中无法匹配 node ID）
- Tree-sitter 分析器提取的字段缺少类型信息（AST 层面的类型名需要更复杂的提取逻辑）
