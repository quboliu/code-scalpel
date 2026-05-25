# 修改说明

## 改了什么

### 后端

1. **文件图谱查询**（`pkg/graph/neo4j/client.go`）：
   - 新增 `GetFileGraph()` — 按文件路径查询文件内所有实体 + 内部关系 + 外部一阶关系
   - 新增 `FileGraphNode`、`FileGraphEdge`、`FileGraphResult` 数据结构
   - 四段式 Cypher 查询：内部节点 → 内部边 → 外部出边 → 外部入边
   - 自动处理文件路径中 `:` 分隔符（如 `/path/file.go:86:6`）
   - 外部节点限制 50 个，超出标记 truncated

2. **文件图谱服务**（`pkg/api/graph/service.go`）：
   - 新增 `GetFileGraph()` 服务方法，含权限校验

3. **API 端点**（`pkg/api/graph/handler.go`）：
   - `GET /projects/{id}/graph/file?path=xxx` — 文件图谱查询

4. **DTO**（`pkg/api/graph/dto.go`）：
   - 新增 `FileGraphResponse`（复用 neo4j 包的 Node/Edge 类型）

### 前端

5. **API 层**（`web/app/src/lib/api.ts`）：
   - 新增 `FileGraphNode`、`FileGraphEdge`、`FileGraphResponse` 接口
   - 新增 `graph.fileGraph()` 方法

6. **文件浏览器增强**（`web/app/src/app/(dashboard)/projects/[id]/files/page.tsx`）：
   - 新增"代码 / 图谱"视图切换按钮组（仅文件选中时显示）
   - 新增 `FileGraphView` 组件：
     - 使用 G6 v5 的 `combo-combined` 布局 + `antv-dagre` 内层布局
     - Combo 分组：文件内实体（蓝色边框）vs 外部引用（灰色虚线边框）
     - 文件内实体：实心填充、白色描边
     - 外部实体：半透明填充、虚线描边
     - 跨文件边使用虚线
     - 节点点击弹出详情面板（类型、名称、文件路径、行号）
     - 图例展示可见节点类型 + 内外部区分
     - 空状态提示
   - 新增 `ViewMode` 类型、节点/边样式映射常量

## 为什么这么改

- 用户需要在浏览文件时直观看到文件中的实体结构和依赖关系
- dagre 层级布局 + combo 分组避免了节点堆叠问题
- 文件内外实体的视觉区分让用户快速理解依赖方向

## 接口变更

新增一个 GET 端点，不影响现有 API。

## 回滚预案

风险低。全部为新增功能，不修改现有代码路径。

## 已知限制

- 超大文件（600+ 实体）的图谱渲染可能较慢，但 dagre 布局仍能正常工作
- 外部一阶关系限制 50 个出+50 个入，超出部分不展示
- 当前不支持目录级别的图谱视图
