# 现状分析

## SSA 分析器

- `TypeInfo` 结构体（collector.go:29-35）：仅有 Name, PkgPath, Position, Methods
- `collectTypeInfo()`（collector.go:163-187）：仅遍历 `named.NumMethods()`，未调用 `Underlying().(*types.Struct).NumFields()`
- `collectPackageInfo()`（collector.go:145-147）：检测到 `*types.Struct` 后直接调用 collectTypeInfo，未对字段做任何处理

## Tree-sitter 分析器

- `extractTypeDecl()`（go.go:166-195）：找到 type_spec 后只创建 Struct/Interface 节点，未遍历 `struct_type` → `field_declaration_list` → `field_declaration`

## IR 转换层

- `ToIR()`（ir_converter.go:60-95）：为每个 Struct 创建节点，遍历 Methods 创建 METHOD 节点，无 Field 处理

## Proto / Neo4j

- `NODE_TYPE_FIELD = 12` 已定义（analysis.proto:60）
- `EDGE_TYPE_EMBEDS = 7` 已定义（analysis.proto:99）
- `nodeTypeToLabel()` 已映射 Field → "Field"（writer.go:324）
- `edgeTypeToRelType()` 已映射 EMBEDS → "EMBEDS"（writer.go:349）
