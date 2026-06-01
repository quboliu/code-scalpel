# Code Scalpel —— 领域词表（CONTEXT）

本仓库的领域术语表与上下文说明。**单上下文布局**（无 `CONTEXT-MAP.md`）。
词表按业务簇分组，**懒增量维护**——本次由 `/grill-with-docs` 在「Doc Workbench 改造」讨论中首次落定「文档创作」一簇，其余簇（Codeset / Diagram Set / Graph / Worker / Agent 等）待后续会话按需补入。

产出内容（议题标题、设计、测试名、UI 文案）提到下列概念时，**必须使用此处的 canonical 词**，不要漂移到 _Avoid_ 列出的同义词。

---

## Language

### 文档创作（Doc Workbench）

**Document**：
文档创作的持久实体，存于后端 `documents` 表；以 markdown 为内容真源（`markdown` TEXT 列），`content` JSONB 列保留但当前不写入。
_Avoid_: DocumentItem（仅前端类型名）、文章、doc

**Plan**：
一次创作的意图规格——目标（goal）、操作意图（operation_intent：create / rewrite_document / append_section / replace_section）、源项目、模板、输出语言、web 策略。AI 据此生成 Proposal。
_Avoid_: 任务、配置、prompt

**Proposal**：
AI 针对某个 Document 生成的一次编辑建议，以 markdown patch 表达；在主栏以行内 diff 逐块评审，接受后产生新 Revision。
_Avoid_: 建议、补丁、patch（单指 patch_json 字段时除外）

**Revision**：
Document 的 markdown 内容在某时刻的不可变快照；Proposal 应用后产生新 Revision，可从中 recover（恢复）或 fork（分叉）。
_Avoid_: 版本历史、commit、快照（口语可，落文档用 Revision）

**Context attachment（@ 上下文）**：
对话 composer 上统一的 @ 机制，把创作所需上下文挂进对话，分类区分角色——`@项目`（源代码库，供 agent 取证）、`@图集`（diagram set，取证）、`@模板`（文档骨架，定结构）。取代原右栏散落的 source / template / diagramset 选择器。
_Avoid_: 附件、引用、source（单指字段时除外）

**View mode（视图模式）**：
主栏对同一份 markdown 的四档呈现，仿 Obsidian——
- **Live Preview**：边打边渲染，语法符号仅在光标所在元素上揭开（默认编辑态）
- **Source**：裸 markdown 源码
- **Reading**：只读完整渲染
- **Diff 评审**：有 Proposal 在途时自动进入的源码态红绿增删视图，逐块 Accept/Reject

---

### 全局智能体（Cody）

**Cody**：
全局 AI 智能体的 canonical 名与吉祥物——一只虎皮鹦鹉。它是贯穿全站、随时可唤出的对话式 agent（能取证、调工具），不是普通聊天框。名字由 `/grill-with-docs`「assistant 重设计」讨论敲定，取代散落的 Advisor / Assistant / AI 助手 / 全局 Agent 等漂移叫法。
_Avoid_: Advisor（仅旧代码标识符 `advisor-*` / `useAdvisorStore` / `/advisor/*` 的历史别名）、Assistant、AI 助手、全局 Agent

**Perch（栖木 / 仓）**：
Cody 的家——锚定在左上角 navbar 位置的悬浮停机点。Cody 平时栖在此处（带待机动画），点击「出仓」起飞，对话框关闭后「归仓」飞回。是飞出/飞回动画的原点。
_Avoid_: FAB、按钮、icon、停靠点

**Companion panel（伴随对话框）**：
Cody 出仓后呈现的非模态悬浮对话框——半透明、可随意拖动、相对页面常驻置顶但不锁页面（页面其余部分照常操作）。Cody 本体栖在对话框上当伴随角色兼拖动把手，承载 idle / thinking / has-response 状态动画。
_Avoid_: widget、drawer、modal、弹窗

---

### 创作工作室（Studio）

**Studio（工作室）**：
当前用户的**创作之家**——把用户本人通过 Draw（图）与 Doc（文档）创作的资产**跨类型集中**在一处归属、浏览、整理、搜索的用户级界面。它是**聚合视图 / 归属根**，**不是新的内容存储容器**：`DiagramSet` 与 `Document` 仍是各自的权威类型化存储，Studio 按 owner 跨两类聚合呈现（Document 经 `DocumentCollection.owner_id` 间接归属）。
_Avoid_: Space（已被项目文件树占用，见下）、创作库 / Creative Library（曾备选，未采用）、作品集 / Portfolio、Workbench（那是创作**入口/动作**，非归属之家）

**Creative Asset（创作资产）**：
Studio 视图里的跨类型列表项的统称——一个 Asset 要么是一个 `DiagramSet`，要么是一个 `Document`。仅为 Studio 聚合层的呈现概念，不是独立存储实体。
_Avoid_: 作品、item、条目

**可见性模型（私有 / 公共）**：
用户创作的 Asset **默认私有**，仅在本人 **Studio** 可见；用户**显式发布**后才进入公共库（Diagrams / Articles）对**全用户**可见。可见性由**已发布版本指针**承载，**不**用 `DiagramSet.Status`（Status 留作生命周期 draft/active/archived）：图=`diagram_sets.published_version_no`（NULL=未发布/私有），文=`documents.published_revision_id`。可见性须由**统一 access policy 层**贯穿 List / Get / Search / Thumbnail / Versions / @图集 / generation 等**全部读路径**，不能只在 List 过滤。
_Avoid_: 共享、shared（本系统只有 私有↔公共 两态，无「分享给指定人」）；勿用 Status 表达可见性

**Publish（发布）**：
把一个 Asset 的**当前版本冻结为「已发布版本」**推到公共库（Diagrams / Articles）对全用户可见的动作。采**快照/版本发布**语义：公共库始终显示「最后一次发布的那一版」；用户在 Studio 的后续编辑产生**私有草稿版本**，**未发布前只有本人可见**，再次 Publish 才更新公共版本（半成品不漏）。发布单位：图=整个 `DiagramSet`（标记某个 `DiagramSetVersion` 为 published）；文=**单篇 `Document`**（标记某个 `DocumentRevision` 为 published）。
_Avoid_: 分享、公开、上架；**尤其勿与 Export to Space 混淆**

**Unpublish（下架）**：
Publish 的逆操作——把已发布 Asset 撤回为纯私有，公共库不再显示（实现上清掉「published 版本指针」）。一期即提供。
_Avoid_: 删除、隐藏、撤回

**Label（标签）**：
Studio 内**跨类型**整理 Creative Asset 的轻量维度——一个 Asset 可挂多个 Label，按 Label 过滤聚合。是 **owner-scoped 新实体**（标签名唯一性带 `owner_id`），**不复用** `TagMetadata`（其 `Name` 为全局 PK，多用户会撞）。Studio 不做文件夹/层级树——整理靠 Label + 强搜索，不靠唯一父节点的路径。
_Avoid_: 文件夹、目录、Folder、Tag（与全局 `TagMetadata` 区分）

**Export to Space（导出到项目）**：
把一篇 `Document` 落到某个 **Codeset 的 Space 文件树**（`ProjectSpaceItem`）的跨模块集成动作——后端旧名 `PublishDraftToSpace` / `POST /doc-creation/drafts/:id/publish`。它**与可见性无关**，是「把文档沉淀进某个项目」。canonical 改称 **Export to Space**，与 **Publish（私有→公共）** 严格区分。
_Avoid_: Publish、发布（历史代码标识符 `PublishDraftToSpace` 可保留，产出文案与新代码用 Export to Space）

---

## Relationships

- **Cody** 有三种**形态（Form）**，由常驻全局组件的状态机驱动、`motion` 动画切换：`inline`（栖在 **Perch** 栖木上待机）/ `floating`（**Companion panel** 悬浮对话框）/ `fullscreen`（全屏深度态）。形态切换不走真路由（见 `docs/adr/0009`）；窄屏（<768px）`floating` 退化为底部 sheet。
- 回收 Cody（叉掉 / `Ctrl+`` `）= **最小化**语义：飞回 **Perch**，会话与消息保留，下次唤出接着聊；「新会话」是显式动作。
- 一个 **Plan** 的创作上下文来自 composer 上的若干 **Context attachment**（@项目 / @图集 / @模板）
- 一个 **Plan** 驱动 AI 产出一个或多个 **Proposal**
- 一个 **Proposal** 应用到一个 **Document**，产生一个新 **Revision**
- 一个 **Document** 拥有一条 **Revision** 历史链
- `/workbench/doc`（AI 辅助创作台）与 `/doc-collections`（文档库浏览 / 手工编辑）是**同一 `documents` 表上的两个界面**：前者偏 AI 创作，后者偏手工管理
- **Space ≠ Studio**：`Space` 专指**某个 Codeset 的文件目录树**（`ProjectSpaceItem`，CAS/MinIO/Yjs，入口 `/codesets/[id]/space`），归属 **Project**；`Studio` 是**用户级**的跨类型创作之家，归属 **User**。两者同形不同义，命名讨论已定：用户级创作之家**不复用 Space 一词**，canonical 为 **Studio**
- 一个 **Studio** 跨类型聚合该用户的 **Creative Asset**（= 其 `DiagramSet` + `Document`）；Studio 不持有内容所有权，仅做归属视图
- **入口模型**：**Studio** 是「我的创作」的总入口与归属之家——浏览全部 / 「+ 新建」（选 画图 / 写文档）/ 点进去改；**Draw / Doc workbench 退化为纯编辑器**（从 Studio 进入，服务端自动存，编辑器内放 **Publish** 按钮），不再各自维护「我的列表」。Studio 是**顶级导航同级项**，**非**强制登录落地页——登录后落地 `/`，由用户自主选路由
- **Draw 持久化对齐**：草图从诞生即为**服务端 owner-scoped 的 `DiagramSet`（status=draft 私有）**、服务端自动存（IndexedDB 退化为离线/性能缓存，非真源），与 Doc 的服务端 `Document` 一致——这样 Studio 才能跨设备显示「我的图」

---

## Example dialogue

> **Dev：** 我在 `/workbench/doc` 里手敲改了几个字，会立刻产生一个 **Revision** 吗？
> **领域专家：** 不会。手敲编辑只是更新 Document 的 markdown 真源；**Revision 是在 Proposal 被接受、或显式保存版本时才落一帧**。Proposal 走的是"AI 提改 → Diff 评审 → 接受"这条链，跟手敲是两条路。
>
> **Dev：** 那 **Plan** 和 **Proposal** 区别是？
> **领域专家：** Plan 是"你想要什么"的意图规格，Proposal 是 AI 据此产出的"具体怎么改"。一个 Plan 可以反复生成多个 Proposal。

---

## Flagged ambiguities

- **五处命名漂移**：路由 `doc` / API `doc-creation` / 组件目录 `doc-collection` / 前端类型 `DocumentItem` / 后端模型 `Document` —— 指向同一概念，canonical 统一为 **Document**；代码标识符可保留各自历史名，但产出文案与新代码命名以 Document 为准。
- **「Draft」≡「Document」（已由代码定论）**：`doccreation/handler.go` 中 `ListDrafts` 调 `listDocuments(c, "drafts")`，与 legacy 别名 `ListDocuments`（`listDocuments(c, "documents")`）是**同一查询、仅响应 key 不同**；后端无独立 Draft 表，`document_revisions` / `document_change_proposals` / `document_collaborators` 均挂在 Document 上。故 **"draft" 是 doc-creation API 的历史别名，非独立实体，canonical 一律用 Document**；新代码与文案不再用 Draft 指代实体（口语可，落文档不可）。
- **「Publish」一词撞车（已定）**：旧 `PublishDraftToSpace`（文档→Codeset 文件树，与可见性无关）与新 **Publish（私有→公共）** 是两个动作。canonical：新动作=**Publish**，旧动作改称 **Export to Space**。
- **`/diagram-sets` 可见性泄漏（待修 bug）**：`diagramset.Service.List`（`service.go:94`）不按 owner / status 过滤，当前把所有用户的 `draft`（私有）图集暴露给全用户。可见性模型（私有默认）落地时必须补 `status='active'` 过滤，公共库只显示已发布。
- **`content` JSONB 字段与 Plate 编辑器孤岛**：`documents.content`（JSONB，原为 Plate JSON 预留）与 `components/doc-collection/PlateEditor.tsx` 均存在但从未接线。Doc Workbench 改造决定**弃用 Plate、保留 markdown 为真源**（见 `docs/adr/0008-doc-workbench-obsidian-cursor.md`）；`content` 列暂保留不写入。
