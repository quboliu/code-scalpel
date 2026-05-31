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
对话 composer 上统一的 @ 机制，把创作所需上下文挂进对话，分类区分角色——`@项目`（源代码库，供 agent 取证）、`@图集`（diagram set，取证）、`@模板`（写作范式，定方法论与可选骨架）。取代原右栏散落的 source / template / diagramset 选择器。
_Avoid_: 附件、引用、source（单指字段时除外）

**模板（写作范式 / Document Template）**：
一份**高层写作方法论**——由人与 AI 共同探讨、从已有文章中蒸馏出的「谋篇布局 + 思考角度 + 思维方式」，skill 形态的高度凝练指导，可选附带一份预定义章节骨架（大纲）。它是**共享的一等实体**（存于 `document_templates` / `document_template_versions`），一个模板绑定多篇 Document，并对外暴露**可供其他 agent 解析参考的结构化元信息**。
**它不是 markdown 大纲，也不是 Document 私有的 `framework` 字段。** 类比「某位作家/设计师的专属写作 skill」——不同文章风格 = 不同模板。
_Avoid_: 大纲、骨架、framework、markdown 模板、套版

**蒸馏（Distillation）**：
从 1..N 篇已有 Document 的抽取（structure / format / reasoning）出发，由人与 AI 共同提炼出一份模板（写作范式）的过程。蒸馏只**读**源文章，**产出一个候选模板版本**（新模板 v1 或目标模板 `version_no+1`），**绝不自动改动源文章的模板绑定**。绑定是独立的显式动作。
_Avoid_: 提取/抽取（那是 structure/format/reasoning 三个分析 skill 的动作，是蒸馏的原材料，不是蒸馏本身）、生成

**文档摘要（Document summary / AI 摘要）**：
一份 Document 的 **AI 生成 2-3 句概要**，存于 `documents.attachments["summary"]`，是继 structure / format / reasoning 之后的**第四项 AI 衍生物**。后台异步生成（保存时 markdown 哈希变化触发 / 预览未命中时懒触发），生成前 UI **优雅降级**为正文首段截断（`documentCatalogueSummary`），生成后替换。用于选源模态、卡片、列表里快速判断一篇文章"讲什么、值不值得作蒸馏样本"。
_Avoid_: 首段（那是降级兜底，不是 AI 摘要本身）、简介、description、abstract

**源文章选择器（选源模态 / Source picker）**：
模板视图蒸馏对话的 composer 上「浏览文档」唤出的**居中模态**，用于挑选蒸馏源 Document。左主从列表（搜索 + 标签筛选 + 排序）/ 右全文预览（懒取 `markdown` + 标签 + 字数 + 更新时间 + 已绑定范式 + AI 摘要）/ 底部「已选 N 篇 + 确认」显式提交。取代旧的钉在右栏里、被 overflow 夹住的下拉 popover。
_Avoid_: 浮窗、下拉、tray（旧实现标识符 `ParadigmDocumentTray` 除外）、文档托盘

**文章视图 / 模板视图**：
合并后的「Document 知识库」单页的两种视图。**文章视图**：浏览/筛选 Document、手工编辑、跑抽取、发起蒸馏（轻量入口，深链进模板视图）。**模板视图**：查看一份模板的范式四轴 + `agent_meta` + 版本列表 + **绑定文档反向列表**，并承载完整的对话式蒸馏/精修工作室。蒸馏工作室**不放进 `/workbench/doc`**（创作台保持纯消费端，只读 @模板），避免形成第三套模板入口。
_Avoid_: 文档库页（旧称）、模板管理页（旧称）

**Skill ≠ 模板（写作范式）**：
产品 `Skill`（`skills` 表）是「agent 怎么跑」的**可执行配方**（`steps` / `allowed_tools` / `execution_mode` / `prompt`）；模板是「这类文章好在哪」的**写作方法论知识**。二者正交：生成类 doc-skill（如 `doc_creation_agent`）在写/改文章时**读**一份模板作为指导。模板不塞进 `skills` 表（见下方 Flagged）。
_Avoid_: 把模板叫 doc skill；把模板和 Skill 混为一谈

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

## Relationships

- **Cody** 有三种**形态（Form）**，由常驻全局组件的状态机驱动、`motion` 动画切换：`inline`（栖在 **Perch** 栖木上待机）/ `floating`（**Companion panel** 悬浮对话框）/ `fullscreen`（全屏深度态）。形态切换不走真路由（见 `docs/adr/0009`）；窄屏（<768px）`floating` 退化为底部 sheet。
- 回收 Cody（叉掉 / `Ctrl+`` `）= **最小化**语义：飞回 **Perch**，会话与消息保留，下次唤出接着聊；「新会话」是显式动作。
- 一个 **Plan** 的创作上下文来自 composer 上的若干 **Context attachment**（@项目 / @图集 / @模板）
- 一个 **Plan** 驱动 AI 产出一个或多个 **Proposal**
- 一个 **Proposal** 应用到一个 **Document**，产生一个新 **Revision**
- 一个 **Document** 拥有一条 **Revision** 历史链
- 一个 **模板（写作范式）** 绑定多篇 **Document**；生成类 doc-**Skill** 在创作时读取模板作为方法论指导（模板被读，Skill 是执行者）
- Document 上的抽取（structure / format / reasoning，今天存于 `attachments`）是从单篇文章观测出的元信息，是**蒸馏成模板的原材料**；模板是蒸馏后的共享真值（蒸馏与回流的确切语义见 03 设计，未完全敲定）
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
