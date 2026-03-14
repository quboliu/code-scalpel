# 修改说明

## 改了什么

1. **后端节点类型提取**：从取 Neo4j 标签列表的第一个标签改为取第一个非 "Entity" 标签
2. **前端节点选中高亮**：新增 `highlightNode()` 函数管理选中状态，点击/搜索/双击节点时设置黄色光晕高亮
3. **前端选中状态样式**：`selected` 状态改为黄色边框 + 光晕（更醒目）

## 为什么这么改

- Neo4j 节点都有两个标签如 `["Entity", "Function"]`，旧代码取 `Labels[0]` 永远得到 "Entity"
- 图谱可视化无高亮反馈，用户无法确认选中了哪个节点

## 改动了哪些文件

| 文件 | 变更内容 |
|------|----------|
| `pkg/graph/neo4j/client.go` | `mapNeo4jNode()` 中标签选取逻辑：跳过 "Entity" 取具体类型 |
| `web/app/.../graph/page.tsx` | 新增 `highlightNode()`；`handleNodeClick`/`showNode`/`handleNodeDblClick`/`handleCanvasClick` 中集成高亮管理；`selected` 状态样式增强 |

## 接口变更

Graph API 响应中 `nodes[].type` 字段值从 `"Entity"` 变为具体类型（`"Function"`、`"Method"`、`"Struct"` 等）。这是一个 bug 修复，前端已有对应的类型样式映射。

## 是否需要回滚预案

风险低。后端改动仅影响一个工具函数的标签选取逻辑。回滚方式：还原 `client.go` 中的改动即可。

## 已知限制

- 当数据集中某类型实体数量远大于其他类型时，默认视图（取度数最高的 20 个节点）可能仍以单一类型为主
