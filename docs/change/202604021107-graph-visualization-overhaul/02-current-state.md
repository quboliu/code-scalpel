# 现状分析：知识图谱可视化

## 文档信息

- Task ID: 202604021107-graph-visualization-overhaul
- 日期: 2026-04-02

## 当前功能实现位置

### 前端

| 文件 | 职责 |
|------|------|
| `web/app/src/app/(dashboard)/codesets/[id]/graph/page.tsx` | 主页面，包含 G6 初始化、数据处理、所有交互逻辑 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/_lib/types.ts` | 类型定义、节点/边样式映射、工具函数 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/_components/GraphToolbar.tsx` | 搜索、包过滤、深度控制、热力图开关 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/_components/GraphStatsSidebar.tsx` | 图统计面板 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/_components/NodeDetailPanel.tsx` | 节点详情面板 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/_components/EdgeDetailCard.tsx` | 边详情卡片 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/_components/GraphContextMenu.tsx` | 右键上下文菜单 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/_components/GraphLegend.tsx` | 图例 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/_components/CFGModal.tsx` | 控制流图模态框 |
| `web/app/src/lib/api.ts` | API 客户端（graph 相关接口） |

### 后端

| 文件 | 职责 |
|------|------|
| `pkg/api/graph/handler.go` | REST API handler（GetProjectGraph 等） |
| `pkg/api/graph/dto.go` | 请求/响应 DTO |
| `pkg/api/graph/service.go` | 业务逻辑层（缓存、权限控制） |
| `pkg/graph/neo4j/client.go` | Neo4j 查询（GetProjectGraph） |

## 关键代码路径

### 数据流

```
用户打开页面
  → useQuery('graph') → api.graph.get(projectId, 800)
  → GET /api/v1/projects/{id}/graph?max_nodes=800
  → handler.GetProjectGraph() → service.GetProjectGraph() → neo4j.Client.GetProjectGraph()
  → Neo4j 按类型比例采样（15% Package, 10% Interface, 20% Struct, 25% Method, 剩余 Function）
  → 返回 GraphData{nodes, edges}
  → 前端 applyGraphData() 构建 GraphState
  → showTopNodes(20) 取度数最高 20 个节点
  → renderVisibleGraph() 用 G6 force 布局渲染
```

### 当前布局配置

```javascript
layout: {
  type: 'force',
  preventOverlap: true,
  nodeSize: 40,
  linkDistance: 100,
  maxIteration: 300,
  minMovement: 0.5,
  damping: 0.9,
  gravity: 10
}
```

### 当前节点渲染

- 所有节点大小统一：circle 32px, rect 40x28, diamond 36px
- 按类型着色，但无重要性区分
- label 截断到 20 字符

### 当前边渲染

- 所有边 lineWidth: 1
- CONTAINS/DEFINES/CALLS/READS/WRITES 全部作为等价 edge 渲染
- 颜色/虚线区分类型，但布局上无差异处理

## 已知问题

1. **数据采样无结构**：后端按类型随机取节点，不保证采样到的节点之间有边相连
2. **初始视图杂乱**：showTopNodes(20) 取高度数节点，这些节点可能来自完全不同的包、互不关联
3. **布局算法不适配**：force 布局适合同质扁平图，不适合代码的层级结构
4. **边语义未分层**：归属关系（CONTAINS/DEFINES）和调用关系（CALLS）混为一体，布局引擎无法利用结构信息
5. **视觉层次缺失**：所有节点大小相近、所有边等宽，用户无法快速识别重点
6. **无分组容器**：没有使用 G6 combo 功能来体现包/类型的边界
7. **迷失方位**：无 minimap、无面包屑，展开/折叠后容易不知道自己在看什么

## 可复用的现有能力

- G6 v5.0.25 支持 combo、dagre 布局（files 页面已使用 antv-dagre）
- 完整的节点/边样式映射系统（types.ts）
- 搜索、过滤、右键菜单、详情面板等交互组件
- 后端已有丰富的分析 API（调用链、影响分析、循环依赖等）
