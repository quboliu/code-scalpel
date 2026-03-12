# 现状分析

## 当前图谱查询能力

### 已有 API 端点

| 端点 | 功能 | 返回数据 |
|------|------|----------|
| `GET /projects/{id}/graph` | 获取图谱节点和边 | nodes[], edges[]（最多 5000 节点） |
| `GET /projects/{id}/graph/insights` | 获取聚合洞察 | summary + top-5 热点排名 |
| `GET /projects/{id}/graph/insights/drilldown` | 获取单项下钻详情 | incoming/outgoing 关系列表 |

### 已有 Neo4j 索引

```
idx_entity_project_id  → (n:Entity) ON (n.project_id, n.id)
idx_package_project    → (p:Package) ON (p.project_id)
idx_function_project   → (f:Function) ON (f.project_id)
idx_struct_project     → (s:Struct) ON (s.project_id)
idx_interface_project  → (i:Interface) ON (i.project_id)
```

### 已有缓存基础设施

- 内存缓存：`map[string]cacheEntry`，TTL 过期自动清理
- 版本化 key：`{prefix}:{projectId}:{version}`，分析完成后版本变更
- 数据库持久化：`GraphInsightSnapshot` 模型，跨重启保留
- Singleflight：防止并发请求穿透到 Neo4j
- 后台预热：定期为最近活跃项目构建快照

### 已有实体类型（13 种）

Package, File, Class, Struct, Interface, Function, Method, Variable, Constant, Enum, TypeAlias, Field, Parameter

所有节点同时带有 `Entity` 标签。

### 已有关系类型（13 种）

CONTAINS, DEFINES, CALLS, IMPORTS, IMPLEMENTS, EXTENDS, EMBEDS, REFERENCES, RETURNS, ACCEPTS, READS, WRITES, INSTANTIATES

### 节点属性

| 属性 | 说明 |
|------|------|
| `id` | 业务唯一标识 |
| `name` | 简称 |
| `qualified_name` | 全限定名（格式：`package@name` 或 `package.name`） |
| `project_id` | 所属项目 UUID |
| `file` | 源文件路径 |
| `start_line` | 起始行号 |
| `end_line` | 结束行号 |

### 当前不足

1. **无完整实体清单**：洞察面板仅展示 top-5，无法查看全量数据
2. **无按类型浏览能力**：无法列出所有 Struct、所有 Interface 等
3. **无分页查询接口**：现有 graph 端点一次性返回所有节点（最多 5000）
4. **无实体级别的关系全览**：drilldown 仅针对特定洞察类型，不支持通用实体关系查询
