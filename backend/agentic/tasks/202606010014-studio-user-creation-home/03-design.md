# 03 方案设计（Studio）

最终方案见 `docs/adr/0010-studio-user-creation-home.md`（决策 + 为什么 + 替代方案）。本文聚焦**变更点、数据结构、接口、实施切片、兼容/回滚/验证**。

## 一、最终方案要点（grill 已闭合）

1. **模型 A+**：Studio = 用户级聚合视图（不新建容器表，不复用 ProjectSpaceItem）。
2. **命名**：Studio（不复用 Space）；列表项统称 Creative Asset。
3. **可见性**：默认私有 + 显式 Publish；公共库只显示已发布。
4. **发布语义**：快照/版本发布（公共=最后发布版；私有编辑产生草稿版；再次发布才更新）；一期含 Unpublish。
5. **Publish 消歧**：旧 PublishDraftToSpace → Export to Space。
6. **组织**：Label（owner-scoped，多对多）+ 强搜索，无文件夹；**Label 二期**。
7. **入口**：Studio 当家 + 总入口；Draw/Doc 退化纯编辑器；Studio 顶级导航同级，非强制首页。
8. **Draw 持久化**：对齐服务端 owner-scoped DiagramSet(draft)。

## 一·补 codex 审核 must-fix（已逐条对代码核实，纳入设计）

> codex 第二轮审核 + Claude 复核确认：Studio **不是聚合页问题，而是全站访问控制 + 版本读模型重构**。下列为 must-fix，实施前必须吸收。

1. **统一可见性/访问策略层**：可见性须贯穿 `List / Get / Search(向量) / Thumbnail / Versions / Update / Delete / Reindex / @图集 / generation / workspace bind` 全部读写路径，**不能只改 `List`**。
2. **公共读返回已发布快照**：现 `CreateVersion` 把主表 `source` 刷成最新草稿（`versions_service.go:147`），DTO 直接返回主表 `Source`（`dto.go:138`）→ 即使按已发布行过滤仍吐草稿。公共读路径必须 **JOIN published version/revision 内容**，不取主表最新。
3. **既存 IDOR（pre-existing，须借本任务修）**：`Get`（`service.go:144`）无 owner 过滤、`Update`/`Delete`（`service.go:213+`）只挡 builtin不防跨用户——任意登录用户可读/改/删他人图集。私有化后变致命，S1 必修。
4. **发布并发（optimistic concurrency）**：publish 须事务锁父行 + 校验 owner + 校验客户端传入 `expected latest_version_no` / `expected_revision_id`，不一致返 409。否则 Doc 1.2s 自动保存（`workbench/doc/page.tsx:73`）会在点发布前后生成新 revision，发布到用户没看过的版本。
5. **编辑器深链模型**：从 Studio 进编辑器须带 asset id 且刷新可恢复；现 Draw `#load-diagram`（`DrawShell.tsx:82`）只灌源码不绑服务端资产，Doc 启动永远选第一篇（`workbench/doc/page.tsx:59`）无 URL 指定能力——都要补。
6. **Thumbnail 鉴权**：缩略图代理现无鉴权（`handler.go:44`，假设图库 shared）——私有图会泄漏预览图，须发布版缩略图或 owner-gated。

## 二、数据结构变更

### DiagramSet（图）
- **新增 `published_version_no`（NULL=未发布/私有）**，配 **复合 FK `(id, published_version_no) → (diagram_set_id, version_no)`**（防指向别的 DiagramSet 的版本）。`Status` **只作生命周期**（draft/active/archived），**不表达可见性**。`LatestVersionNo`=最新草稿，`published_version_no`=公共快照；`有未发布改动 = published_version_no IS NULL OR latest_version_no != published_version_no`。
- 公共读 JOIN published version 取内容（不取主表 `source`，见 must-fix #2）。

### Document（文）
- 新增**自身发布指针** `published_revision_id`（指向某 `DocumentRevision`）。发布单位=单篇 Document。
- Studio owner 定位：**走 `JOIN document_collections` + 索引**（codex 复核：**不**加 `documents.owner_id`——会与 `CreatedBy` + `collection.owner_id` 形成三套语义/双真源；先 JOIN，实测扛不住再加派生列 + 事务/触发器维护）。

### Label（二期）
- 新表 `studio_labels`(id, owner_id, name, color, ...)，唯一性 `(owner_id, name)`；成员关系**每类型一张 join 表**（`label_diagram_sets` / `label_documents`，保留外键完整性），**不上多态 FK**。join 时须校验 label.owner 与 asset.owner 一致（防跨用户挂载）。
- ⚠️ **不复用** `TagMetadata`（Name 全局 PK）。

### Creative Asset 读模型（可选/后置）
- 仅当跨类型搜索/分页实测延迟扛不住，再加去规范化 catalog 读模型（派生，非真源）。一期不做。

## 三、接口变更

- 新增 `GET /studio/assets`：按 owner 跨 DiagramSet + Document 聚合，支持 `type`(diagram/doc)、`status`(draft/published)、`q`(搜索)、游标分页。
- 新增 `POST /studio/assets/:type/:id/publish`、`POST .../unpublish`（或挂在各自模块下：`POST /diagrams/:id/publish`、`POST /documents/:id/publish`）。**倾向挂各自模块**，Studio 仅聚合读。
- 改 `diagramset.List` + doc 公共列表：加「仅已发布」过滤。
- `PublishDraftToSpace` 路由/DTO 文案改称 Export to Space（代码标识符可保留，产出文案/新代码用新名）。

## 四、实施切片（垂直切片 / 可独立验收）—— 按 codex 审核重切

> 每片都「后端可见性正确 + 前端能走通 + 真实端点验证」后再下一片。S1 由「只加 List 过滤」**扩为「可见性 + 访问控制地基」**。

- **S1a 统一 access policy + IDOR 修复（P 级硬核）**：抽一套 `public / owner / visible` 策略，贯穿 `List / Get / Search / Thumbnail / Versions / Update / Delete / Reindex / @图集 / generation`；修跨用户 Get/Update/Delete（owner 校验）。验收：用户 B 无法 Get/改/删用户 A 的图；各读路径均按 visible scope 返回。
- **S1b published 指针 + 公共读快照 + builtin backfill**：DiagramSet `published_version_no`（复合 FK）+ Document `published_revision_id`；公共 DTO **JOIN published 版本取内容**（不取主表草稿）；存量 builtin 回填为已发布。验收：真实端点查公共库不含任何私有草稿**内容**（不只是行）。
- **S2 发布/下架闭环（含并发保护）**：各模块 publish/unpublish 接口（事务 + owner 校验 + `expected_version_no/revision_id` optimistic concurrency，冲突 409）+ 编辑器内 Publish/Unpublish 按钮 + 「有未发布改动」状态。**S6 改名须在本片 UI 前完成**，否则两个 Publish 同屏。验收：v1→编辑v2未发布→公共仍 v1→再发布→公共 v2；下架→公共消失；发布瞬间并发自动保存不会误发未确认版本。
- **S3 Studio 聚合只读页**：`GET /studio/assets`（owner 过滤 + 类型/状态筛 + 搜索 + 游标分页）+ Studio 前端页 + 顶级导航项。验收：登录后进 Studio 看到本人图+文档，按 owner 隔离。
- **S4 Draw 持久化对齐服务端**（可与 S3 并行）：草图诞生即服务端 DiagramSet(draft) + 服务端自动存；IndexedDB 退为离线缓存。验收：换浏览器/设备后 Studio 仍见我的图。
- **S5 入口模型 + 深链收口**：Studio「+ 新建」(画图/写文档)→进编辑器；Studio 点 Asset→带 asset id 进编辑器且刷新可恢复（修 Draw `#load-diagram` 不绑资产、Doc 永远选第一篇）；`/workbench` 三卡重定向；未登录深链保留原目标 redirect；Doc 切换器降级为快速切换。验收：新建→编辑→发布全链路从 Studio 走通，刷新不丢。
- **S6 Export to Space 改名**（须在 S2 UI 前）：旧 Publish-to-Space 路由/组件（`DocPublishDialog` / `publishDraft` / `/doc-creation/drafts/:id/publish`）文案与**新代码/组件命名**改为 Export to Space，至少不再扩散旧名。
- **S7（二期）Label**：owner-scoped 标签 + 每类型 join 表（owner 一致校验）+ Studio 按标签筛选。

依赖关系：S1a → S1b → S2；S3、S4 可在 S1b 后并行；S6 必须先于 S2 的发布 UI；Studio「我的图完整可见」验收依赖 S4。

## 五、兼容性

- 存量数据：开发阶段，无迁移成本（用户确认）。新字段给默认值（DiagramSet 存量 user 图默认未发布私有；builtin 默认已发布；Document 存量按现状判定）。
- 旧 `/diagram-sets`、`/doc-collections` 路由保留，语义收敛为「公共库（仅已发布）」。

## 六、回滚

- 可见性过滤为 additive 查询条件，回滚即去掉过滤（但会重现泄漏，不建议）。
- 新接口/新页可独立下线；published 指针字段保留不破坏旧查询。

## 七、验证方案（详见 04）

- 必须打**真实 deployed endpoint**、走**用户实际路径**（puppeteer + curl 拿症状级证据），不接受「build 通过/单测通过」替代。
- 重点验「私有不外泄」：以用户 A 登录建私有草稿，用户 B（或匿名）查公共库**不可见**；A 发布后 B 可见；A 下架后 B 不可见。
