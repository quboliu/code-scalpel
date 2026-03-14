# 现状分析

## 当前实现位置

### 前端

- **文件浏览器页面**: `web/app/src/app/(dashboard)/projects/[id]/files/page.tsx`
  - `ViewMode` 类型: `'code' | 'graph'`
  - `FileGraphView` 组件: 使用 G6 antv-dagre 布局渲染全部节点
  - 图谱数据查询: `useQuery(['file-graph', ...])`, 仅在 `viewMode === 'graph'` 时启用
  - 代码视图: 表格式行号渲染，支持行高亮和滚动定位

- **API 类型**: `web/app/src/lib/api.ts`
  - `FileGraphNode`: id, name, qualified_name, type, file, start_line, end_line, internal
  - `FileGraphEdge`: source, target, type
  - `FileGraphResponse`: nodes, edges, file_path, internal_count, external_count, truncated

- **UI 组件库**: `web/app/src/components/ui/`
  - 可复用: Tabs, ScrollArea, Badge, Button, Card, Separator, Skeleton

### 后端

- **图谱查询**: `pkg/graph/neo4j/client.go` — `GetFileGraph()`
  - 外部节点限制: `maxExternal = 50`（出边 50 + 入边 50）
  - 返回 `FileGraphResult` 含 `Truncated` 标记

## 当前数据流

```
用户选文件 → viewMode='graph' → useQuery 触发 → GET /api/v1/projects/{id}/graph/file?path=xxx
→ GetFileGraph(ctx, projectID, filePath, 50)
→ 4 段 Cypher 查询 → FileGraphResult
→ 前端 FileGraphView 渲染全部节点/边到 G6 图谱
```

## 已知问题

1. **无全量数据**: 外部节点被截断到 50 个，用户无法看到完整的外部依赖
2. **无表格视图**: 无法以列表形式浏览所有实体和关系
3. **无选择性渲染**: 图谱要么全渲染要么不渲染，没有中间状态
4. **大文件图谱拥挤**: 600+ 节点全部渲染导致视觉混乱

## 可能受影响的模块

- `FileGraphView` 组件需要重构为接受"可见节点集合"参数
- `GetFileGraph` 后端需提高外部节点限制
- 页面布局从简单的代码/图谱切换变为更复杂的分析面板

## 与本次需求相关的接口

- `GET /projects/{id}/graph/file?path=xxx` — 需要提高 maxExternal 参数
- `FileGraphResponse` 类型 — 可能需要扩展
