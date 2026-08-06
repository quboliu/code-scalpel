# 方案设计

## 变更点

### 1. 补全索引（client.go EnsureIndexes）
新增以下索引：
- `idx_method_project` — Method(project_id)
- `idx_file_project` — File(project_id)
- `idx_class_project` — Class(project_id)
- `idx_variable_project` — Variable(project_id)
- `idx_constant_project` — Constant(project_id)
- `idx_enum_project` — Enum(project_id)
- `idx_typealias_project` — TypeAlias(project_id)
- `idx_field_project` — Field(project_id)
- `idx_parameter_project` — Parameter(project_id)
- `idx_basicblock_project` — BasicBlock(project_id)

### 2. 优化 insights summary 查询（client.go readInsightsSummary）
将 4 个 `startNode(r).project_id` 改为 `MATCH (src:Entity)-[r:TYPE]->() WHERE src.project_id = $projectId`

### 3. 优化 count/delete 查询（writer.go）
- `countProjectNodes`: `MATCH (n)` → `MATCH (n:Entity)`
- `deleteProjectBatch`: `MATCH (n)` → `MATCH (n:Entity)`

### 4. 优化 schema 查询（client.go）
- `MATCH (n) WHERE n.project_id` → `MATCH (n:Entity) WHERE n.project_id`
- `MATCH (s)-[r]->(t) WHERE s.project_id` → `MATCH (s:Entity)-[r]->(t:Entity) WHERE s.project_id`

## 回滚方案
git revert，索引会保留但不影响功能（多余索引只占存储）
