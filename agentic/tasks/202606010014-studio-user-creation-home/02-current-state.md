# 02 现状分析（Studio）

本次 grill 已对照代码核实下列现状（一手证据，非推演）。

## 1. 「Space」已被占用

- `internal/models/project_space.go`：`ProjectSpaceItem` / `ProjectSpaceRevision` / `ProjectSpaceBlob`（CAS）/ `ProjectSpaceCollabDoc`（Yjs）。
- 入口 `/codesets/[id]/space`，归属 **Project**，已建 M1 存储工业化 + M2 协同（约 18 个 task）。
- 结论：用户级创作之家**不能复用 Space 一词**。

## 2. 创作物存储现状

- **Draw → `DiagramSet`**（`internal/models/diagram_set.go`）：富类型，有 `OwnerID`（builtin 为 null）、`SourceKind`(builtin/user/ai_generated)、`Status`(builtin='active' / 用户创建='draft')、`DiagramSetVersion` + `LatestVersionNo`、`DiagramSetCategory`、`DiagramTag`、`DiagramEmbedding`。**无独立 visibility 字段**——`Status` draft/active 可承载私有/公共。
- **Doc → `Document`**（`internal/models/document.go`）：**无直接 `owner_id`**，仅 `CollectionID`(13) + `CreatedBy`(35)；归属经 `DocumentCollection.OwnerID` 间接成立。有 `DocumentRevision` 历史。

## 3. 列表/可见性现状（关键）

- **`/diagram-sets`**：`diagramset.Service.List`（`pkg/api/diagramset/service.go:94`）**不按 owner / status 过滤**（只按 engine/source_kind/搜索/tag）→ 当前把**所有用户的 draft（私有）图集暴露给全用户**。⚠️ **方案 1 下确认是 bug**，发布模型落地时必须补 `status='active'` 过滤。
- **`/doc-collections`**：`doccollection.Service.ListCollections(userID)`（`pkg/api/doccollection/service.go:72-84`）**按 `owner_id=当前用户` 过滤**，默认集「我的文档」`visibility:"private"` → 当前是**每用户私有**。
- 用户已澄清：这两页定位为**面向全用户的公共库**。故二者现状与目标定位的差异需在改造中抹平（公共库只显示已发布）。

## 4. 「Publish」一词撞车

- Doc 已有 `POST /doc-creation/drafts/:id/publish` → `PublishDraftToSpace`（`pkg/api/doccreation/service.go:477`）= 把草稿落到某 Codeset 的 **Space 文件树**（返回 `ProjectSpaceItem`），**与可见性无关**。
- 另有 `DiagramAssetPublisher`（`service.go:112`）。
- 结论：新「私有→公共」动作不能直接叫 Publish 而不消歧。canonical：旧动作改称 **Export to Space**。

## 5. Draw vs Doc workbench 的「我的创作」管理（不对称）

| | Draw（`/workbench/draw`） | Doc（`/workbench/doc`） |
| --- | --- | --- |
| 真源 | **浏览器 IndexedDB 本地**（`draw-v2`，1s 自动存）；点「另存为」才落服务端 `DiagramSet` | **服务端** `Document`，1.2s 自动存 |
| 列表 | 无内部切换器，去 `/diagram-sets` | 内部草稿切换器 + `listDrafts` |
| 新建 | 空白画布（隐式） | 显式「新建文档」按钮 |
| 引擎 | `EngineSelector`（mermaid/plantuml/d2/graphviz/markmap/excalidraw/drawio） | 无（纯 markdown） |
| 「发布」 | 无 | 有 `DocPublishDialog`（实为 Export to Space） |

- ⚠️ **Studio 硬阻塞**：Draw 创作默认只在浏览器本地，不点「另存为」根本不到服务端 → Studio 看不到、跨设备丢失。**Draw 持久化必须对齐服务端**。

## 6. 导航与入口现状

- 顶级导航：Code Sets / Doc Collections / Doc Templates / Graph Templates(=`/diagram-sets`) / Skills / Tack / Tasks / Workbench。
- `/workbench` 三卡：Draw（Ready）/ Doc / Code。
- 登录落地：`/`（保持不变）。
