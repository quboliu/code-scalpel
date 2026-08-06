# 现状分析

## 当前索引
```
idx_entity_project_id    — Entity(project_id, id)  ← 复合索引，写入 MATCH 使用
idx_package_project      — Package(project_id)
idx_function_project     — Function(project_id)
idx_struct_project       — Struct(project_id)
idx_interface_project    — Interface(project_id)
```

## 缺失索引
以下标签无 `project_id` 索引，查询时走全表扫描：
- Method、File、Class、Variable、Constant、Enum、TypeAlias、Field、Parameter、BasicBlock

## 低效查询模式

### 1. `startNode(r).project_id` 反模式（insights summary）
```cypher
MATCH ()-[r:CALLS]->()
WHERE startNode(r).project_id = $projectId
RETURN count(r) AS calls
```
`startNode(r)` 在 Neo4j 中无法使用节点索引，会扫描所有 CALLS 关系。
应改为：
```cypher
MATCH (src:Entity)-[r:CALLS]->()
WHERE src.project_id = $projectId
RETURN count(r) AS calls
```

### 2. 无标签的 MATCH（count/delete）
```cypher
MATCH (n) WHERE n.project_id = $projectId
```
无标签时 Neo4j 扫描所有节点。应使用 `MATCH (n:Entity)`。

### 3. schema 查询同样无标签
```cypher
MATCH (n) WHERE n.project_id = $projectId
RETURN labels(n) AS labels, count(*) AS cnt
```
