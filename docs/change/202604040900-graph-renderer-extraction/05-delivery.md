# 交付总结与闭环

## 变更说明

### 图-表-文 三位一体 — 全量交付

本次实现围绕"图-表-文"核心理念，完成 P0-P2 全部 Phase。

## P0：GraphRenderer 组件抽取

1. **`KGGraphRenderer`** (`components/kg-graph/GraphRenderer.tsx`)
   - 可复用的 AntV G6 图谱渲染组件，forwardRef 暴露 focusElement/setElementState/getGraph
2. **`useGraphState`** (`components/kg-graph/useGraphState.ts`)
   - 封装 GraphState 管理 + stats 计算
3. **graph/page.tsx 重构** — 使用新组件，功能不退化

## P1a：以文查图（Text → Graph）

**后端**：
- `QAResponse` 增加 `Graph *QAGraphData` 字段（dto.go）
- `GetSubgraphByNames` 新方法，按实体名查询子图（neo4j/client.go）
- `enrichResponseWithGraph` 从 QA sources 提取实体构建子图（service.go）
- SSE handler 增加 `graph` 事件（handler.go）

**前端**：
- QA 页 ChatMessage 增加 graph 字段，处理 SSE graph 事件
- `QAGraphPanel` 组件，可折叠的 G6 图谱渲染
- 懒加载 KGGraphRenderer 避免 SSR 问题

## P1b：分析 API 前端化

- `GraphContextMenu` 增加分析菜单项（按节点类型：Callers/Callees/Impact/Implementations/InterfacesOf/FieldAccess）
- `AnalysisResultPanel` — 图+表双视图面板，支持"合并到主图"
- `analysisToGraph.ts` — 7 个转换函数（callers/callees/callPath/impact/implementations/interfacesOf/fieldAccess）

## P2a：图生文（Graph → Text）

**后端**：
- `POST /projects/{id}/graph/explain` 端点，支持 SSE streaming
- 构建子图结构化 prompt，LLM 分析：架构摘要、关键关系、风险点、设计模式

**前端**：
- `GraphExplainPanel` — 流式 Markdown 渲染面板
- 工具栏"解说/Explain"按钮（Sparkles 图标）
- API client: `explainStream` SSE async generator

## P2b：图-表联动

- `InlineCatalogPanel` — 底部可折叠目录表，展示可见节点
- 双向联动：图中选节点→表中高亮滚动；表中点行→图中聚焦
- 工具栏"目录/Catalog"切换按钮
- 表功能：类型过滤、搜索、列排序、行定位按钮

## 改动文件清单

### 新建文件
| 文件 | 用途 |
|------|------|
| `web/app/src/components/kg-graph/GraphRenderer.tsx` | 可复用 G6 图谱组件 |
| `web/app/src/components/kg-graph/useGraphState.ts` | 图状态管理 hook |
| `web/app/src/components/kg-graph/index.ts` | barrel export |
| `web/app/src/app/.../graph/_lib/analysisToGraph.ts` | 分析结果→图谱转换 |
| `web/app/src/app/.../graph/_components/AnalysisResultPanel.tsx` | 分析结果面板 |
| `web/app/src/app/.../graph/_components/GraphExplainPanel.tsx` | 图谱解说面板 |
| `web/app/src/app/.../graph/_components/InlineCatalogPanel.tsx` | 内联目录表 |

### 修改文件
| 文件 | 变更 |
|------|------|
| `web/app/src/app/.../graph/page.tsx` | P0 重构 + P1b/P2a/P2b 集成 |
| `web/app/src/app/.../graph/_components/GraphContextMenu.tsx` | 增加分析菜单 |
| `web/app/src/app/.../graph/_components/GraphToolbar.tsx` | 增加解说+目录按钮 |
| `web/app/src/app/.../qa/page.tsx` | 嵌入图谱渲染 |
| `web/app/src/lib/api.ts` | 增加 explainStream |
| `pkg/api/graph/dto.go` | QAGraphData + ExplainRequest |
| `pkg/api/graph/service.go` | enrichResponseWithGraph + ExplainGraph |
| `pkg/api/graph/handler.go` | ExplainGraph handler + graph SSE event |
| `pkg/graph/neo4j/client.go` | GetSubgraphByEntityIDs + GetSubgraphByNames |

## 闭环验收

- [x] TypeScript 编译通过（tsc --noEmit 零错误）
- [x] Next.js 构建通过（next build 成功）
- [x] Go 编译通过（go build ./... 零错误）
- [x] KGGraphRenderer 可独立导入和渲染
- [x] graph 页面全部现有功能保持不变
- [x] 6 个 commits，全部通过编译验证

## 遗留问题

无

## 后续待办（P3 — 按需实施）

- P3a: 多布局切换（Force/Circular/Radial）
- P3b: Minimap 导航
- P3c: 包级节点折叠/分组
- P3d: 图导出 SVG/PNG
- P3e: 多选 + 批量操作
- P3f: Undo/Redo
