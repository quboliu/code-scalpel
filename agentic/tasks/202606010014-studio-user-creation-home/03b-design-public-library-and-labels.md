# 03b 方案设计补遗：公共库前端 + S7 Label

承接 `03-design.md`。本片落两块工作的**最终方案、数据结构、接口、切片、验证**：

1. **公共库前端**（P-public）——`/diagram-sets`、`/doc-collections` 收敛为「纯只读公共库」。
2. **S7 Label**（二期，P 级因动 DB schema）——owner-scoped 标签 + 每类型 join 表 + Studio 按标签筛选。

用户决策（2026-06-01）：公共库程度 = **纯只读公共库**（去掉私有草稿与新建/删除/置顶/归档等管理动作，管理统一回 Studio + 编辑器）。

---

## 一、公共库前端（P-public）

### 现状

- `/diagram-sets`：调 `useDiagramSets` → `GET /diagrams`（List 用 `visibleScopeWhere` = builtin OR published OR 自己 owner）。即**混显**「我的草稿 + 公共」。detail drawer 可改名/删/重索引。
- `/doc-collections`：是**个人管理页**——拉用户默认 collection 全量文档，带新建/置顶/归档/删除/标签管理。与「公共」无关。
- `GET /public/documents` 已存在（仅已发布），但无前端页。
- doc 详情页 `[documentId]`：`api.documents.get` → `GetDocument` 已对非 owner 回退 `findPublishedDocumentForPublic`（serve 已发布快照）；但页面是带 autosave 的完整编辑器，**无 owner gating**，非 owner 切「编辑」会触发 update→403。

### 方案

**A1 Diagram 公共库 `/diagram-sets`**
- 后端：`ListFilter` 新增 `Scope string`；handler 读 `c.Query("scope")`；service 当 `scope=="public"` 用 `publicScopeWhere`（builtin OR published），否则维持 `visibleScopeWhere`（draw library modal 等其他调用方默认不变）。
- 前端：`/diagram-sets` 传 `scope=public`；文案改「公共图库 / 浏览全部已发布与内置图表」；去掉「+ 新建空白图」（创建回 Studio）；detail drawer 进**只读模式**（隐藏改名/删除/重索引，仅看名称/描述/引擎/预览）。

**A2 Doc 公共库 `/doc-collections`**
- 前端：重写为拉 `GET /public/documents`（新 api 方法 `documents.listPublic`），只读画廊；去掉新建/置顶/归档/删除/标签管理。卡片点开 → 复用 `[documentId]` viewer。
- viewer owner gating：前端用 `useAuthStore.user?.id` 与 `doc.created_by` 比对；非 owner 隐藏「编辑」切换、标题输入只读、隐藏 AI 建议/Agent 运行，纯阅读。不改后端（后端本就 403 拦截写，前端只是不再呈现入口）。

**接口变更**：仅 `GET /diagrams` 增 `scope` query（additive，向后兼容）。无 DB 变更。本块为 **A 级**。

**验证**：B 用户登录看 `/diagram-sets` 只见 published+builtin、无任何私有草稿；`/doc-collections` 只见已发布；点开非自己文档为只读、不触发 403；A 自己的草稿不在公共库出现（仍在 Studio）。

---

## 二、S7 Label（P 级 —— 动 DB schema）

### 数据结构

新增三表（迁移 `migrate_studio_labels.go`，幂等 `CREATE TABLE IF NOT EXISTS` + 唯一索引 + FK）：

- `studio_labels`(id uuid pk, owner_id uuid not null, name text not null, color text, created_at, updated_at)，唯一 `(owner_id, name)`。
- `label_diagram_sets`(label_id uuid, diagram_set_id uuid, created_at)，复合 pk `(label_id, diagram_set_id)`，FK→studio_labels(id) ON DELETE CASCADE、FK→diagram_sets(id) ON DELETE CASCADE。
- `label_documents`(label_id uuid, document_id uuid, created_at)，复合 pk，FK→studio_labels、FK→documents ON DELETE CASCADE。

> 不复用 `TagMetadata`（Name 全局 PK，非 owner-scoped）。不上多态 FK——每类型独立 join 表保留 FK 完整性。

### 接口（挂 `/studio/labels`）

- `GET /studio/labels` → owner 的标签列表（含每标签 asset 计数）。
- `POST /studio/labels` `{name, color?}` → 创建（唯一冲突 409）。
- `PATCH /studio/labels/:id` `{name?, color?}` → 改名/改色（owner 校验 + 唯一冲突 409）。
- `DELETE /studio/labels/:id` → 删除（CASCADE 清成员）。
- `POST /studio/labels/:id/attach` `{asset_type, asset_id}` → 挂载。**owner 一致校验**：label.owner == caller，且 asset 归 caller（diagram=owner_id；doc=collection.owner_id / created_by）。不一致 404/403。
- `POST /studio/labels/:id/detach` `{asset_type, asset_id}` → 卸载。
- `GET /studio/assets?label=<id>` → 按标签过滤聚合。

### Studio 聚合按标签过滤

`ListAssetsFilter` 增 `LabelID`。service 当 LabelID 非空：先经 label 包查 `(owner,label)` 命中的 `diagramIDs/docIDs`，作为 ID 集合传入 `StudioListFilter.IDs / StudioDocumentListFilter.IDs`（两 filter 各增 `IDs []uuid.UUID`，命中 `WHERE id IN (?)`，空集合直接返回空）。

### 包结构

新增 `pkg/api/label/`（service/handler/dto/model glue）。Studio service 注入 `*label.Service` 以做 LabelID→ID 集合解析与 owner 一致校验复用。路由在 server 装配处注册到同一 `/studio` 前缀下（与 studio handler 并列）。

### 前端

- Studio 页：顶部标签筛选条（单选 `label=<id>`，「全部」复位）+ 「管理标签」入口（创建/改名/删色/删）；asset 卡片菜单可挂载/卸载标签。
- api.ts：`studio.labels.list/create/update/delete/attach/detach`；`studio.listAssets` 增 `label` 参数。
- i18n：`studio.labels.*`。

### 兼容/回滚/灰度（P 级附加）

- 兼容：纯新增表 + 新增路由 + Studio filter 可选参数，存量零影响。
- 回滚：下线 `/studio/labels` 路由 + 前端入口；表保留不破坏旧查询；必要时 `DROP TABLE label_documents, label_diagram_sets, studio_labels`。
- 灰度：开发阶段单栈，先隔离栈验，再合 main。
- 监控点：attach owner 一致校验拒绝率（异常高=前端传错 asset）、label 唯一冲突 409 频次。

### 验证

- 真实端点：A 建标签→挂自己的 diagram+doc→Studio `?label=` 只回这两个→改名/删色生效→删标签后成员消失。
- owner 隔离：B 不能挂载到 A 的 asset（owner 一致校验拒绝）；B 的 `GET /studio/labels` 看不到 A 的标签；A 的 `?label=<id>` 不串到 B。

---

## 三、切片与依赖

- **P-public**（A 级，先行）：A1 diagram 公共库 + A2 doc 公共库 + viewer owner gating。独立可验收、可合。
- **S7**（P 级，后行）：S7a 后端（schema+迁移+label 包+Studio filter）→ S7b 前端（标签筛选+管理+挂卸 UI）。

P-public 与 S7 无强耦合，按上序推进；各片真实端点症状级验证后再 commit。
