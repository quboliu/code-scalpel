# 方案设计

## 候选方案对比

| 方案 | 说明 | 优点 | 缺点 |
|------|------|------|------|
| A. 复用通用 Cypher 查询 | 前端通过 Q&A 控制台的 `/graph/query` 接口发 Cypher | 零后端改动 | 前端需拼 Cypher，不安全，无法控制结果格式 |
| B. 新增专用 API | 后端新增 `/graph/file-graph` 端点，一次返回文件内实体+内部关系+外部一阶关系 | 安全、高效、结果格式可控 | 需后端改动 |
| C. 组合现有 API | 先调 catalog 查实体，再逐个调 relations 查关系 | 不需新端点 | N+1 查询，性能差，代码复杂 |

**选择方案 B**：新增专用 API，一次查询返回完整的文件级图谱数据。

## 最终方案

### 后端

#### 新增 Neo4j 查询：`GetFileGraph(ctx, projectID, filePath) → FileGraphResult`

单次 Cypher 查询完成：
1. 查询文件内所有实体节点（`WHERE n.file = $filePath`）
2. 查询文件内实体之间的所有关系
3. 查询文件内实体与外部实体的一阶关系（出+入，限制外部节点最多 50 个）
4. 返回时标记每个节点是 `internal`（文件内）还是 `external`（外部）

```go
type FileGraphNode struct {
    ID            string         `json:"id"`
    Name          string         `json:"name"`
    QualifiedName string         `json:"qualified_name"`
    Type          string         `json:"type"`
    File          string         `json:"file"`
    StartLine     int            `json:"start_line"`
    EndLine       int            `json:"end_line"`
    Internal      bool           `json:"internal"` // true=文件内, false=外部
}

type FileGraphEdge struct {
    Source string `json:"source"`
    Target string `json:"target"`
    Type   string `json:"type"` // CALLS, DEFINES, CONTAINS, etc.
}

type FileGraphResult struct {
    Nodes         []FileGraphNode `json:"nodes"`
    Edges         []FileGraphEdge `json:"edges"`
    FilePath      string          `json:"file_path"`
    InternalCount int             `json:"internal_count"`
    ExternalCount int             `json:"external_count"`
    Truncated     bool            `json:"truncated"` // 外部节点是否被截断
}
```

#### Cypher 查询策略

使用两段式查询：

**第一段**：获取文件内所有实体 + 内部关系
```cypher
MATCH (n:Entity)
WHERE n.project_id = $projectId AND normalizedFile(n.file) = $filePath
WITH collect(n) AS internals
UNWIND internals AS a
OPTIONAL MATCH (a)-[r]->(b)
WHERE b IN internals
RETURN ...
```

**第二段**：获取外部一阶关系（限制 50 个外部节点）
```cypher
MATCH (n:Entity)-[r]-(ext:Entity)
WHERE n.project_id = $projectId
  AND normalizedFile(n.file) = $filePath
  AND normalizedFile(ext.file) <> $filePath
  AND ext.project_id = $projectId
WITH DISTINCT ext, r, n
LIMIT 50
RETURN ...
```

#### 新增 API 端点

- `GET /api/v1/projects/{id}/graph/file?path=xxx`

#### 路由注入
- 在 `handler.go` 的 `RegisterRoutes` 中注册新路由

### 前端

#### 视图切换
- 在文件内容面板顶部工具栏，新增"代码 / 图谱"切换按钮组
- 使用 `viewMode` 状态：`'code' | 'graph'`
- 仅在选中文件（非目录）时显示切换按钮
- 切换为图谱时，调用 `api.graph.fileGraph(projectId, filePath)` 获取数据

#### 图谱渲染组件：`FileGraphView`

独立组件，接收 `FileGraphResult` 数据：

**布局**：
- 使用 **dagre 布局**（层级有向图），`rankdir: 'TB'`（从上到下）
- `nodesep: 40`、`ranksep: 60`（间距充足）
- 天然避免堆叠

**节点样式**：
- 复用 `NODE_TYPE_STYLES` 颜色/形状映射
- **文件内实体**：实心填充，白色描边，正常透明度
- **文件外实体**：半透明填充（opacity 0.5），虚线描边，标签中显示所属文件名

**Combo 分组**：
- `internal` combo：标题为当前文件名，浅色背景
- `external` combo：标题为"外部引用"，灰色虚线边框

**边样式**：
- 复用 `EDGE_TYPE_STYLES`
- 跨文件的边使用虚线

**交互**：
- 点击节点 → 右侧弹出详情面板（类型、完整名称、文件位置、行号）
- 点击文件内实体的行号 → 可切回代码视图并定位到该行
- 点击外部实体 → 提供"在文件浏览器中打开"链接
- 鼠标悬停 → 高亮关联边

## 变更点清单

| 文件 | 变更类型 | 说明 |
|------|---------|------|
| `pkg/graph/neo4j/client.go` | 新增 | `GetFileGraph()` 方法 |
| `pkg/api/graph/dto.go` | 新增 | `FileGraphRequest/Response` DTO |
| `pkg/api/graph/service.go` | 新增 | `GetFileGraph()` 服务方法 |
| `pkg/api/graph/handler.go` | 新增 | `GetFileGraph` handler + 路由 |
| `web/app/src/lib/api.ts` | 新增 | `graph.fileGraph()` API 方法 |
| `web/app/src/app/(dashboard)/projects/[id]/files/page.tsx` | 修改 | 视图切换 + 图谱渲染 |

## 兼容性影响

- 纯新增功能，不修改现有接口
- 文件浏览器默认仍为代码视图，无破坏性变更

## 回滚方案

风险低。全部为新增代码，删除新增文件和还原 `files/page.tsx` 即可回滚。

## 验证方案

1. 选中含有实体的文件 → 切换图谱视图 → 验证节点和边正确
2. 验证文件内实体 vs 外部实体的视觉区分
3. 选中无实体的文件 → 验证空状态提示
4. 验证 dagre 布局无堆叠
5. Go 编译 + TypeScript 编译通过
6. Docker 部署验证
