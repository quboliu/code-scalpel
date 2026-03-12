# 修改说明

## 改了什么

### 实体目录页面增强（`catalog/page.tsx`）

- 新增 `FieldsTable` 组件：当展开 Struct/Class 类型实体时，以专用表格形式展示所有 CONTAINS→Field 关系的字段
- 新增 `MethodsList` 组件：展示 Struct 的方法列表（DEFINES/CONTAINS→Method）
- 新增 Embeds 区块：展示嵌入类型（EMBEDS 边）
- 修改 `EntityRelationsPanel`：
  - 新增 `entityType` 和 `locale` 参数
  - Struct/Class 类型自动提取字段、方法、嵌入关系并以专用区块展示
  - 剩余关系保持原有分组展示
- Worker 镜像重建以包含字段提取代码
- 项目重新分析以生成 Field 节点数据

## 为什么这么改

- 用户在实体目录中点击结构体后看不到字段，原因：
  1. 项目未重新分析，Neo4j 中无 Field 节点
  2. 即使有数据，字段混在通用关系列表中不够直观
- 将字段提取为专用表格，结构更清晰

## 变更文件清单

| 文件 | 变更类型 | 说明 |
|------|----------|------|
| `web/app/.../graph/catalog/page.tsx` | 修改 | 新增 FieldsTable、MethodsList 组件，增强 EntityRelationsPanel |

## 配置变更

无。

## 接口变更

无。使用现有 API。

## 回滚预案

还原 `catalog/page.tsx` 中 EntityRelationsPanel 的变更即可。

## 已知限制

- 字段的 type（如 `string`、`int`）信息目前不在 entityRelations API 返回中（存储在 Field 节点的 properties 里，需通过独立查询获取）
- 跨包嵌入类型的 EMBEDS 边可能不完整（分析器限制）
