# 方案设计：知识图谱可视化改造

## 文档信息

- Task ID: 202604021107-graph-visualization-overhaul
- 日期: 2026-04-02

## 候选方案对比

| 方案 | 描述 | 优点 | 缺点 |
|------|------|------|------|
| A: 纯 combo 分组 | 一张图展示所有层级，Package 为 combo 容器 | 全局一览 | 节点多时仍然杂乱 |
| B: 多视图分层导航 | L0/L1/L2 独立页面 | 每层清晰 | 失去全局感，用户需跳转 |
| **C: 混合方案 + 五维增强** | L0 包视图为默认 + 原地 combo 展开 + 语义缩放/视觉编码/路径追踪/上下文保持 | 兼具全局概览和细节深入 | 实现复杂度较高 |

**选择方案 C**，分阶段实施。

## 最终方案

### 整体架构

```
┌─────────────────────────────────────────────────────┐
│  GraphPage (重构后)                                  │
│                                                      │
│  ┌─ Toolbar ─────────────────────────────────────┐  │
│  │ 搜索 | 图层切换 | 缩放级别 | 面包屑导航       │  │
│  └───────────────────────────────────────────────┘  │
│                                                      │
│  ┌─ Canvas ────────────────────────┐ ┌─ Panel ──┐  │
│  │                                  │ │          │  │
│  │  [L0] 包级别拓扑                │ │ 详情     │  │
│  │    ↕ 双击展开/收起               │ │ 统计     │  │
│  │  [L1] 包内结构 (combo)          │ │ 洞察     │  │
│  │    ↕ 双击展开/收起               │ │          │  │
│  │  [L2] 方法调用链               │ │          │  │
│  │                                  │ │          │  │
│  │              ┌──────┐           │ │          │  │
│  │              │minimap│          │ │          │  │
│  │              └──────┘           │ │          │  │
│  └──────────────────────────────────┘ └──────────┘  │
└─────────────────────────────────────────────────────┘
```

### P1 阶段（本次实施）：L0 包视图 + 语义缩放 + 视觉编码

#### 1. 后端新增 API

**1.1 包级别视图 API**

```
GET /api/v1/projects/{id}/graph/packages
```

响应：

```json
{
  "packages": [
    {
      "id": "element-id-1",
      "name": "pkg/api/graph",
      "qualified_name": "github.com/user/repo/pkg/api/graph",
      "entity_count": 42,
      "struct_count": 5,
      "interface_count": 2,
      "function_count": 15,
      "method_count": 20
    }
  ],
  "edges": [
    {
      "source": "element-id-1",
      "target": "element-id-2",
      "call_count": 17,
      "edge_types": ["CALLS"]
    }
  ]
}
```

Cypher 查询思路：

```cypher
// 获取所有包节点
MATCH (p:Package) WHERE p.project_id = $projectId
RETURN p, elementId(p) AS eid

// 获取包间调用聚合
MATCH (a)-[:CALLS]->(b)
WHERE a.project_id = $projectId AND b.project_id = $projectId
WITH a.package AS src_pkg, b.package AS tgt_pkg, count(*) AS call_count
WHERE src_pkg <> tgt_pkg
RETURN src_pkg, tgt_pkg, call_count
```

**1.2 包内结构 API**

```
GET /api/v1/projects/{id}/graph/packages/{packageName}/structure
```

响应：

```json
{
  "package_name": "pkg/api/graph",
  "entities": [
    {
      "id": "element-id-10",
      "name": "Service",
      "type": "Struct",
      "method_count": 8,
      "in_calls": 12,
      "out_calls": 5
    }
  ],
  "internal_edges": [
    {
      "source": "element-id-10",
      "target": "element-id-11",
      "type": "CALLS",
      "count": 3
    }
  ]
}
```

#### 2. 前端重构

**2.1 视图状态机**

```typescript
type ViewLevel = 'packages' | 'package-detail' | 'call-chain'

type ViewState = {
  level: ViewLevel
  // L0: 无额外状态
  // L1: 展开的包名列表
  expandedPackages: Set<string>
  // L2: 聚焦的节点 ID
  focusedNode: string | null
  // 面包屑
  breadcrumb: { level: ViewLevel; label: string; state: any }[]
}
```

**2.2 L0 包视图渲染**

- 使用 `antv-dagre` 布局（TB 方向），包节点从上到下按调用方向排列
- 节点大小 = `Math.max(30, Math.min(80, Math.sqrt(entity_count) * 8))` 按实体数量缩放
- 边粗细 = `Math.max(1, Math.min(6, Math.log2(call_count + 1)))` 按调用频次缩放
- 边带箭头指示调用方向
- 节点 label 显示短包名（最后一段路径）

**2.3 Combo 展开机制**

双击包节点时：
1. 调用包内结构 API 获取数据
2. 将该包节点替换为 G6 combo 容器
3. combo 内部填充 Struct/Interface/Function 节点
4. combo 内部使用 grid 或 force 局部布局
5. 其余包节点保持不变
6. 重新运行 dagre 布局以适应 combo 尺寸变化

**2.4 视觉编码**

节点大小映射：

| 视图层级 | 节点类型 | 大小依据 |
|---------|---------|---------|
| L0 | Package | entity_count（实体总数） |
| L1 | Struct/Interface | method_count（方法数） |
| L1 | Function | in_calls + out_calls（调用频次） |

边粗细映射：

| 视图层级 | 边含义 | 粗细依据 |
|---------|-------|---------|
| L0 | 包间调用 | call_count（聚合调用次数） |
| L1 | 实体间调用 | count（调用次数） |

**2.5 焦点衰减**

点击/选中某节点时：
- 焦点节点：opacity 1.0, stroke 高亮
- 一度邻居：opacity 0.8
- 二度邻居：opacity 0.5
- 其余：opacity 0.15

**2.6 Minimap**

- 使用 G6 v5 内置 minimap 插件
- 固定在画布右下角，尺寸约 160x120
- 显示当前视口矩形

**2.7 面包屑导航**

- 位于 toolbar 下方
- 格式：`项目全局 > pkg/api/graph > Struct: Service`
- 每一级可点击回退

#### 3. 路径追踪（P1 包含基础版）

**调用链高亮**：
- 右键菜单新增"追踪调用链"选项
- 选中后，从该节点出发的所有 CALLS 路径以高亮色渲染
- 非路径上的节点/边 opacity 降至 0.15

**影响扩散**：
- 右键菜单新增"影响分析"选项
- 调用已有的 impact analysis API
- 返回的受影响节点以波纹动画逐层高亮

## 变更点清单

### 后端新增

| 文件 | 变更 |
|------|------|
| `pkg/api/graph/handler.go` | 新增 GetPackageGraph、GetPackageStructure handler |
| `pkg/api/graph/dto.go` | 新增 PackageGraphResponse、PackageStructureResponse DTO |
| `pkg/graph/neo4j/client.go` | 新增 GetPackageGraph、GetPackageStructure 查询方法 |
| `pkg/api/graph/service.go` | 新增对应 service 方法 |

### 前端重构

| 文件 | 变更 |
|------|------|
| `page.tsx` | 重构为多层级视图架构 |
| `_lib/types.ts` | 新增 ViewState、PackageNode 等类型 |
| `_components/GraphToolbar.tsx` | 新增面包屑、图层切换 |
| `_components/GraphContextMenu.tsx` | 新增调用链追踪、影响分析菜单项 |
| `web/app/src/lib/api.ts` | 新增 packages、packageStructure API 方法 |
| 新增 `_components/GraphMinimap.tsx` | Minimap 组件 |
| 新增 `_components/GraphBreadcrumb.tsx` | 面包屑组件 |

### 前端保留不变

- `NodeDetailPanel.tsx` — 保留现有节点详情功能
- `EdgeDetailCard.tsx` — 保留现有边详情功能
- `GraphStatsSidebar.tsx` — 保留现有统计面板
- `GraphLegend.tsx` — 保留图例（可能需微调）
- `CFGModal.tsx` — 保留 CFG 查看功能

## 兼容性影响

- 现有 `GET /api/v1/projects/{id}/graph` API 保留不变，不影响其他消费方
- 前端页面路由不变：`/codesets/[id]/graph`
- 所有现有交互功能保留

## 回滚方案

- 后端为纯新增 API，删除即可回滚
- 前端改动在独立分支 `feat/graph-visualization`，不合并即可回滚

## 验证方案

1. 后端新增 API 通过 curl 手动测试，确认返回数据结构正确
2. 前端在开发服务器上验证 L0 包视图渲染、combo 展开、minimap、面包屑
3. 在实际项目数据上验证可读性改善效果
