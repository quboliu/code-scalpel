# 现状分析

## 文档信息

- Task ID: `202604021700-file-browser-refs-search-gotodef`
- 日期: 2026-04-02

## 后端现状

### 引用查询 API（已就绪）

- `GET /graph/analysis/callers?function_id=&max_depth=` → `[]CallerInfo{id,name,kind,file,start_line,depth}`
- `GET /graph/analysis/callees?function_id=&max_depth=` → 同上
- `GET /graph/analysis/impact?entity_id=&max_depth=` → `ImpactReport{direct_callers,transitive_callers,implementors,readers,writers}`
- `GET /graph/analysis/field-access?field_id=` → `{readers[], writers[]}`

### 搜索 API（已就绪）

- `GET /graph/catalog?type=Function&search=keyword` → 分页搜索实体
- Neo4j fulltext index `entity_fulltext` 已建立在 `name, qualified_name, signature` 上
- `CatalogEntitiesResponse{type, items[], total, page, page_size}`

### 位置精度（需改动）

- Proto `Location` 有 `start_column, end_column` 字段
- analyzer (ir_converter.go) 已提取列数据
- **writer.go 未写入 Neo4j**：只写了 `start_line, end_line`（第 120-123 行和第 392-395 行）
- analysis.go `EntitySummary` 无 column 字段
- 所有 Cypher 查询只返回 `start_line, end_line`

## 前端现状

- Search 面板是占位符（仅输入框+提示文字）
- Symbol Outline 已有，每个符号含 `id, name, kind, file, start_line`
- Go to Definition 基于名称匹配，不区分同名符号
- 前端 `AnalysisEntity` 类型有 `start_line?, end_line?`，无 column 字段
- `api.graph.catalogEntities()` 已封装好
- `api.graph.analysis.callers()` / `callees()` / `impact()` 已封装好
