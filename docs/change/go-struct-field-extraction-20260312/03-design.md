# 方案设计

## 变更点清单

### 1. collector.go — 新增 FieldInfo 结构体和字段采集

```go
type FieldInfo struct {
    Name     string
    TypeName string
    Position string
    Embedded bool
    Exported bool
    Tag      string
}
```

- `TypeInfo` 新增 `Fields []FieldInfo`
- `collectTypeInfo()` 中，在方法采集之后，检查 underlying 是否为 `*types.Struct`，若是则遍历 `NumFields()` 提取每个字段

### 2. ir_converter.go — 生成 FIELD 节点和边

- 在 Struct 的 Method 循环之后，增加 Field 循环
- 每个 Field 生成 `NODE_TYPE_FIELD` 节点，ID 格式 `field:{pkg}.{struct}.{field}`
- 生成 Struct → Field 的 `EDGE_TYPE_CONTAINS` 边
- 如果 `Embedded == true`，额外生成 Struct → 被嵌入类型节点的 `EDGE_TYPE_EMBEDS` 边

### 3. treesitter/go.go — AST 层面提取字段

- `extractTypeDecl()` 中，创建 Struct 节点后：
  - 找 `type_spec` 下的 `struct_type` 子节点
  - 找 `struct_type` 下的 `field_declaration_list` 子节点
  - 遍历 `field_declaration` 子节点
  - 每个 field_declaration 中找 `field_identifier`（字段名）和类型节点
  - 创建 FIELD 节点 + CONTAINS 边

## 回滚方案

撤销三个文件的修改即可。不涉及 Proto 或 Neo4j writer 变更。
