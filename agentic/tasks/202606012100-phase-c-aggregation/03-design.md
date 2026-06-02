# 03 方案设计：Phase C —— Article/Diagrams 自动汇聚（codeset Space ∪ Bucket）

承接 ADR 0013（混合存储 + 按需提升）。北极星：**Article 视图自动汇聚我所有 codeset 的 Space 文档 ∪ Workbench 独立文档；Diagrams 同理汇聚 Space 图 ∪ 独立 DiagramSet**。

## 现状

- **两套内容存储**：codeset 内容 = `ProjectSpaceItem`（Space 文件树，owner+project scoped，`file_kind`=markdown/graphviz/drawio/excalidraw/d2/svg/...，内容 CAS blob，读经 `space.Service.GetContent`，路由 `/projects/:id/space/*` 按项目）；独立内容 = `Document`（doccollection）/`DiagramSet`（owner-scoped）行。
- 当前 `/doc-collections` 只列独立 Document；`/diagram-sets` 只列我的 DiagramSet（scope=mine）。**均未汇聚 codeset Space 内容**。
- 无「跨所有项目列我的 Space 文件」端点（Space 列表 `ListTree` 是单项目）。

## 切片

### C1（本片，只读汇聚，低风险，不动数据模型）
- **后端**：新增 `GET /space/my-files?kinds=markdown[,graphviz,...]`：列当前用户（owner_id=me）**跨所有项目**的 `ProjectSpaceItem`（`item_type=file` 且 `file_kind ∈ kinds`），返回 `{id, project_id, project_name, path, name, file_kind, updated_at}`，按 updated_at 倒序，分页。owner-scoped（只列我的）。
- **前端**：
  - **Article（/doc-collections 文档视图）**：在「我的独立 Document」之外，**追加**「来自我的 codeset」分组——列我的 Space markdown 文件；每个 Space-file 卡片标注所属 codeset，点击跳 `/codesets/[project_id]/space`（深链 path），Document 卡片仍跳 `/doc-collections/[id]`。
  - **Diagrams（/diagram-sets）**：在 scope=mine 的 DiagramSet 之外，追加我的 Space 图文件（graphviz/drawio/excalidraw/d2/svg），点击跳 codeset space。
  - 清晰标注「独立 / 来自 codeset X」，避免点击落到不同编辑器造成困惑。
- **不做**：lazy promotion、codeset↔Document 绑定、Space 文件单独发布/绑范式（留 C2）。

### C2（后续）
- **按需提升**：Space 文档需「单独发布到 Market / 绑范式 / 单独 fork」时，建一个背靠该 Space 文件（记 project_id + path）的 `Document` 行。需 Document 加 `source_space_item_id`（可空）+ 提升端点。
- **codeset↔Document 绑定**：反向（独立 Document「Export to Space」归入 codeset，已有 PublishDraftToSpace 雏形）。

## 验证

- 真实端点（隔离栈）：用户 A 在某 codeset Space 建 .md + 建独立 Document → `GET /space/my-files?kinds=markdown` 只回 A 的 Space .md（owner 隔离，B 看不到）；Article 前端两源都显示、链接正确。
- build + test + tsc 全绿。

## 兼容/回滚

- 纯 additive（新只读端点 + 前端追加分组）；回滚即去掉。不动 DB schema、不动 Space 存储。A 级。
