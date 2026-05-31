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

## Relationships

- 一个 **Plan** 的创作上下文来自 composer 上的若干 **Context attachment**（@项目 / @图集 / @模板）
- 一个 **Plan** 驱动 AI 产出一个或多个 **Proposal**
- 一个 **Proposal** 应用到一个 **Document**，产生一个新 **Revision**
- 一个 **Document** 拥有一条 **Revision** 历史链
- `/workbench/doc`（AI 辅助创作台）与 `/doc-collections`（文档库浏览 / 手工编辑）是**同一 `documents` 表上的两个界面**：前者偏 AI 创作，后者偏手工管理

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
- **`content` JSONB 字段与 Plate 编辑器孤岛**：`documents.content`（JSONB，原为 Plate JSON 预留）与 `components/doc-collection/PlateEditor.tsx` 均存在但从未接线。Doc Workbench 改造决定**弃用 Plate、保留 markdown 为真源**（见 `docs/adr/0008-doc-workbench-obsidian-cursor.md`）；`content` 列暂保留不写入。
