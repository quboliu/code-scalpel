# 02 现状分析：Phase C1 — Article/Diagrams 自动汇聚 codeset Space 内容

## 现有实现

- **Space 数据模型**：`ProjectSpaceItem`（`project_space_items` 表），`owner_id` + `project_id` + `item_type` + `file_kind` 字段齐全；无跨项目列端点。
- **Space 端点**：`GET /projects/:id/space/tree`（单项目树）、`GET /projects/:id/space/content`（单文件内容）。均按项目 scoped，无跨项目聚合。
- **doc-collections 页**（`/doc-collections/page.tsx`，1126 行）：只从 `api.docCollections.listDocuments` 拉独立 Document，双视图（grid/list）+ 范式工作台。
- **diagram-sets 页**（`/diagram-sets/page.tsx`，209 行）：只从 `useDiagramSets({ scope: 'mine' })` 拉 DiagramSet，无 Space 文件。

## 关键路径

- Space service：`pkg/api/space/service.go` → `Service.ListTree` 已有项目内查询范式。
- 路由注册：`handler.go` `RegisterRoutes` → 只注册了 `/projects/:id/space` 下的路由。
- 前端 API：`web/app/src/lib/api.ts` → `api.space` 对象，无跨项目端点。

## 影响范围

- 新增只读端点和追加前端分组，不改现有任何逻辑，additive。
- 风险极低（A 级）。
