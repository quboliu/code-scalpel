# 修改说明

## 改了什么

1. **后端多样化取样**：节点查询从单一 `MATCH (n) LIMIT N` 改为 UNION 分类型取样，按比例分配配额（Package 15%、Interface 10%、Struct 20%、Method 25%、Function 剩余）
2. **前端节点颜色修复**：G6 全局节点 `fill` 改为函数式 `(d) => d.style?.fill`，确保 per-node 颜色生效
3. **前端边样式区分**：CALLS 灰色实线、CONTAINS 紫色虚线、DEFINES 青色虚线
4. **前端图例增强**：在节点类型图例下方增加边类型图例

## 为什么这么改

- 原查询按 Neo4j 内部顺序返回，Function 有 31000+ 个占据所有配额
- G6 v5 全局 `fill` 硬编码值覆盖了 per-node 样式
- 所有边统一灰色无法区分关系类型

## 改动了哪些文件

| 文件 | 变更内容 |
|------|----------|
| `pkg/graph/neo4j/client.go` | `GetProjectGraph` 中节点查询改为 UNION ALL 分类型取样 |
| `web/app/.../graph/page.tsx` | 节点/边颜色函数式渲染；新增 `EDGE_TYPE_STYLES` 映射和 `getEdgeTypeStyle()`；边图例 |

## 接口变更

Graph API 响应内容变化（非接口签名变更）：
- `nodes[]` 现在包含多种类型
- `edges[]` 的 `type` 字段现在实际出现 CALLS、CONTAINS、DEFINES

## 回滚预案

风险低。还原两个文件即可恢复旧行为。
