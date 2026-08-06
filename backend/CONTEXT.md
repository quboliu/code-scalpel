# Code Scalpel —— 领域词表（CONTEXT）

本仓库的领域术语表与上下文说明。**单上下文布局**（无 `CONTEXT-MAP.md`）。
词表按业务簇分组，**懒增量维护**——本文件从历史「Doc Workbench 改造」讨论起步；当前正式创作入口 canonical 为 **Studio**，`Workbench` 仅作历史路由/历史代码命名。其余簇（Codeset / Diagram Set / Graph / Worker / Agent 等）待后续会话按需补入。

产出内容（议题标题、设计、测试名、UI 文案）提到下列概念时，**必须使用此处的 canonical 词**，不要漂移到 _Avoid_ 列出的同义词。

---

## Language

### 文档创作（Studio / Document creation）

**Document**：
文档创作的持久实体，存于后端 `documents` 表；以 markdown 为内容真源（`markdown` TEXT 列），`content` JSONB 列保留但当前不写入。
_Avoid_: DocumentItem（仅前端类型名）、文章、doc

**Plan**：
一次创作的意图规格——目标（goal）、操作意图（operation_intent：create / rewrite_document / append_section / replace_section）、源项目、模板、输出语言、web 策略。AI 据此生成 Proposal。
_Avoid_: 任务、配置、prompt

**Doc Agent prompt draft（Doc Agent Prompt 草稿）**：
Doc Agent input 中 `goal` 与 `instructions` 的写入前草稿，按固定顺序叠加选区精修、写作范式指导与整篇文档包装规则。它只负责 prompt 字段，不承载 source project、diagram set、document template 等结构化上下文。
_Avoid_: 在 raw input map 的多个分支里反复改 `goal` / `instructions`、让选区和范式优先级散落

**Proposal**：
AI 针对某个 Document 生成的一次编辑建议，以 markdown patch 表达；在主栏以行内 diff 逐块评审，接受后产生新 Revision。
_Avoid_: 建议、补丁、patch（单指 patch_json 字段时除外）

**Proposal finalization（Proposal 终态化）**：
Proposal 离开 `pending` 后进入 `applied` / `rejected` / `conflicted` 的 lifecycle 结果。`applied` 必须同时记录它产生的 `applied_revision_id`，因为这是 Proposal 与新 Revision 的溯源连接；`rejected` / `conflicted` 只表达 Proposal 不再可应用，不产生 Revision。
_Avoid_: 把 Proposal finalization 当 Revision 创建本身、只写 status 而丢掉 applied revision 溯源

**Applied Proposal result（已应用 Proposal 结果）**：
Proposal 成功应用后的原子结果，包含已终态化的 Proposal、新产生的 Revision、以及已刷新 current revision / markdown / word count 的 Document。三者必须一起移动：调用方不应手动拆散搬运。
_Avoid_: 把 proposal / revision / doc 当三个无关返回值、只更新其中一个字段

**Pending Proposal application（待应用 Proposal）**：
一个已经通过 pending 校验、base revision 校验、markdown patch 应用和非空正文保护的 Proposal 应用准备结果。它不是最终 Revision；它是写入 Revision 前的可应用中间态。
_Avoid_: 把待应用结果当裸 `nextMarkdown` 字符串、绕过 base revision 校验直接写 Revision

**Proposal Revision seed（Proposal Revision 种子）**：
从 Pending Proposal application 派生出的 Revision 基础字段集合，负责把 Proposal 溯源信息写进新 Revision：DocumentID、PatchJSON、SessionID、ProposalID、Summary、CreatedBy。它还不是完整 Revision，必须继续叠加 Revision body、Revision context 与 Revision mode。
_Avoid_: 在 writer 里手动散拼 ProposalID / PatchJSON / SessionID 等溯源字段

**Applied Proposal revision draft（已应用 Proposal Revision 草稿）**：
写入 Revision 前的完整构造草稿，组合 Proposal Revision seed、Revision body、Revision mode 与 Revision context，并产出同源的 document updates。它仍未持久化，真正落库发生在 `createCurrentRevisionWithDB`。
_Avoid_: 在 writer 里手动嵌套 seed/body/mode/context、让 revision input 与 document updates 来自不同 body

**Current Revision draft（当前 Revision 草稿）**：
推进 Document 当前 Revision 前的完整写入草稿，绑定待创建 Revision input 与 Document updates；对于从 Revision body 派生的变更，snapshots 与 markdown/content/word_count updates 必须同源。
_Avoid_: 向 current Revision writer 分别传 revision input 和 document updates、让 caller 维护二者一致性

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

**文档视图 / 文档范式视图**（原称「文章视图 / 模板视图」，2026-06-01 按资产模型大改改名）：
`/doc-collections` 资产模块（**我的资产**，private/public）的两种视图。**文档视图（Article）**：浏览/筛选/管理我的 Document（汇聚 codeset Space 文档 ∪ Bucket 独立文档）、手工编辑、跑抽取、发起蒸馏（深链进范式视图）。**文档范式视图**：查看一份写作范式的内容 + 版本列表 + **绑定文档反向列表**，并承载对话式蒸馏/精修工作室。蒸馏工作室**不放进 Studio 的普通 Document Canvas**（创作侧消费 @范式，范式提炼由文档范式视图承载）。社区**公共**浏览见 **Market**，本页只管「我的」。
_Avoid_: 文章视图/模板视图（旧称）、文档库页、模板管理页、公共只读库

**Skill ≠ 模板（写作范式）**：
产品 `Skill`（`skills` 表）是「agent 怎么跑」的**可执行配方**（`steps` / `allowed_tools` / `execution_mode` / `prompt`）；模板是「这类文章好在哪」的**写作方法论知识**。二者正交：生成类 doc-skill（如 `doc_creation_agent`）在写/改文章时**读**一份模板作为指导。模板不塞进 `skills` 表（见下方 Flagged）。
_Avoid_: 把模板叫 doc skill；把模板和 Skill 混为一谈

**图范式（Diagram Paradigm / `DiagramTemplate`）**（2026-06-02 grill 定，详见 ADR 0014，待实现）：
教 Agent「**在某个引擎下，怎么画好某一类逻辑图**」的方法论——内容含「**画到什么程度**（本引擎能力下的抽象层级/取舍）+ 该引擎的**配色/结构风格**」。**engine-bound 硬维度**：没有引擎特化的图范式无意义、**跟随引擎走**；扁平结构（1 范式=1 引擎，跨引擎复用靠 fork）。自带**防漂移**声明（绑定引擎 + 不得逾越的能力边界，越界即失效）。新建并行实体 `DiagramTemplate`（**不复用 `DocumentTemplate` 表**），owner+visibility+版本化，body_markdown 五分节。蒸馏自**同引擎**的已有图（v1 源码输入，多模态看图后置）。
_Avoid_: 引擎无关的图范式（必 engine-bound）；与「引擎 skill」混淆（那是机械层）；复用 DocumentTemplate 表

**引擎 Skill（Engine Skill）**（2026-06-02 grill 定，详见 ADR 0014，待实现）：
教 Agent「**怎么机械地使用某个绘图引擎**」——连线拐弯/线条粗细/字体/行间距/分组语法 + 该引擎**完整能力 profile**（few-shot）。**复用 `Skill` 系统**（`skills` 表加 `target_type=draw`/engine），**per 引擎一份、平台 seed**（system 可见性）。Draw agent 按选定引擎**自动注入**，对「裸画图」也生效。与**图范式正交**：引擎 skill=「怎么用引擎」（平台机械知识）；图范式=「这类图画什么/什么风格」（用户资产、engine-bound 方法论）。**写作侧无此层**（图独有）。
_Avoid_: 把引擎 skill 当图范式；把引擎机械用法塞进图范式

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
_Avoid_: widget、modal、弹窗、把 Cody side panel 当另一个 agent

**Cody side panel（Cody 侧边栏）**：
Cody 在 codeset 等密集工作面中的右侧栏形态，用页面感知上下文回答当前对象问题；它是 Cody 的呈现方式，不是独立 QA 页面。
_Avoid_: QA 页面、Ask 页面、第二个聊天系统、与 Cody Companion panel 并列的 agent、把 Code Annotation 批注混进 Cody 消息流

---

### 对话 Composer（@ 引用 / 命令）—— 2026-06-03 grill 立项，SiYuan 启发，待实现

**Composer（对话输入器）**：
全站**所有聊天对话框**共用的一等输入组件——Cody / draw `AIChat` / doc `DocAiRail` / code-agent 等统一采用。拥有 `@`/`/` 触发探测、候选浮层、键盘导航、token/chip 渲染、防抖搜索等通用机制。**单一实现 + 注入式能力注册表**：组件本身不写死菜单，每个表面注入自己的「`@` 可引用源 + `/` 可用命令」注册表。**Cody 例外**：作为全局总 agent 用**一套稳定全集 registry**（全部 owner @ kind + 通用 `/` 命令，不按路由增删），页面感知改由「自动预挂当前页主对象为默认 `@` 引用」体现（复用 `useCodyPageContextStore`）；详见 ADR 0015 §三-bis。取代现状散落的 `advisor/chat-input`、draw `MentionInput`、`DocAiRail` 三四份重复输入实现。**仅聊天 composer 适用，不含 Studio 的 Markdown / Canvas 编辑器内核**（那是另一项编辑器工程）。
_Avoid_: 输入框、textarea、MentionInput（旧实现标识符除外）、ChatInput（同）

**`@` 引用（Reference / 扩展版 Context attachment）**：
在 composer 上用 `@` **引用一个资源（名词）**，把已有一等实体挂进本轮对话上下文。是 [文档创作] 簇「Context attachment（@ 上下文）」机制的**跨 composer 泛化**——从只在 doc 创作台，推广到全站所有对话框。**负载契约 = 结构化附件**：composer 发出 `[{kind, id, label}]` 结构化列表，**与人读文本解耦**（用户看到的是漂亮 chip，agent 收到的是结构化引用），不再走 draw 现状的裸 `@diagram:UUID` 文本 token。后端**按 kind 分类水合**：小资源（图源/范式正文/单篇文档）限额 inline 进 prompt；大资源（codeset）暴露为**检索工具 / 句柄**供 agent 按需查询（绝不整库 inline）。
**候选恒为 owner-scoped（原则规则，非 v1 妥协）**：`@` **只能引用「你自己拥有的资产」**（private+public ∪ Bucket 草稿）。别人的 public 资产**必须先 `Fork` 成自己的才能 `@`**——`@` 这条路**不走** Market「Reference（借指针）」。"浏览全部…"模态后续加的 Market 页，作用是「Fork 到我的资产」（fork 完进候选池才可 @），而非直接 @ 借来的指针。如此彻底斩断 composer 内的跨 owner 读权限 + reference 指针生命周期，引用语义稳定（上游改/删/转私有不影响你已 fork 的副本）。Fork/Reference 双轨仍存在于 Market 浏览层，只是**不延伸进 `@`**。
_Avoid_: 裸 token（draw 旧实现，待迁移）、附件、提及、把 codeset 整库塞进 prompt、@ 别人 public 资产的借指针引用（必先 Fork）

**Composer 上下文解析（Composer Context Resolution）**：
后端把 composer 发出的结构化 `@` 引用与 `/` 命令，解析成某个 agent 表面本轮可消费上下文的过程。它拥有 **kind/id 解释、owner-scoped + Fork-first 校验、平台 system/builtin 资源例外、版本化范式引用、inline/handle 策略、预算截断、命令 skill prompt 读取** 等规则；各表面只把解析结果适配到自己的消费形态：Draw 注入绘图 prompt / user query，Cody 与 code-agent 注入 agent query，Studio 的 Document creation flow 折叠进 Plan 字段。版本化范式的 `@` 引用 canonical 使用**版本 id**（如 `document_template_versions.id`），旧 template id 仅作为兼容输入处理。平台 `system` skill / writing paradigm / diagram paradigm 与 builtin diagram 是 Fork-first 的例外，可直接引用；第三方 public 资产仍必须先 Fork。
_Avoid_: 各 surface 自己解释 `kind/id`、把候选菜单当上下文解析、把第三方 public 资产直接 `@` 成 Reference 指针、把 template id 当版本化范式的 canonical 引用 id

**`/` 命令（Command / 能力调用）**：
在 composer 上用 `/` **调用一个能力（动词）**——配置/触发本轮 agent 行为（蒸馏、重写、画图、联网搜……），与 `@`（挂名词资源）**正交**。**混合来源**：领域动词复用 **Skill** 系统（`skills` 表，按 `target_type`/engine/可见性上下文过滤——写一个 skill 即自动上 `/`），外加少量**纯 UI/转控内置命令**（`/clear` 清空、`/web` 联网开关、`/fullscreen` 等，非 skill）。**不另立与 Skill 并行的命令注册表。**
**执行语义 = arm-the-turn（同 Claude Code / Codex 的 slash command 家族）**：选中领域命令**不立即发送**，而是在 composer 落一个常驻**模式 chip** + 用户照常打正文 + 结构化 `@` 槽（命令可声明**必需的 `@` kind**，如 `/蒸馏` 必带 `@文档`），按 Enter 才发出一条**普通 agent 对话轮**——后台把该 skill 的 `prompt` 拌进这一轮，回复可继续追问。内置转控命令选中即执行。**不是**把 skill 当结构化 run 直接调起（走 `execution_mode`/`steps` 的 launch 式留作后续按需，非 v1）。
_Avoid_: 斜杠菜单当区块插入（那是 SiYuan 文档编辑器范畴，本项目不做）、第二套能力注册表、把 v1 的 `/` 理解为直接 launch skill run

---

### 统一 Agent Harness（对话执行内核）—— 2026-06-03 grill 立项，对标 Claude Code，核心已落地，详见 ADR 0016

**统一 Agent Harness**：
全站 agent 执行收敛成**一套流式原生 tool-use 循环 + 一切能力皆 tool**。Draw 画图、Graph QA 查图谱等不再是 bespoke 管线，而是循环里的 **tool**（`generate_diagram` / `query_graph` …）。各富 UI 表面**保留**，收敛的是其 AI 后端——都路由进同一循环，每表面按 **registry 注入「能用哪些 tool + 挂哪些上下文」**（ADR 0015 composer registry 的延伸）。`runPlannerBased` 仅作"模型不支持 tool_use"的 legacy 兜底，新能力不往其上建。
_Avoid_: 一个循环=一个界面（错，UI 保留）、把 Draw/QA 当独立管线长期维护、planner 当主路径

**Conversation（会话）**：
统一会话身份，**全盘照搬 Claude Code**——`sessionId`(UUID) 标识；消息成**树**（`parentUuid`）、`leafUuid` 为当前 tip、`forkSession` 分叉、子 agent 走 **sidechain**（`isSidechain`/`agentId`）。**唯一对 CC 的扩展**：CC 单 surface（scope 只有项目/cwd 一轴），本产品多 surface，故 scope = `{surface, entity_id?, user}`（Cody=global surface 无实体；draw=surface 'draw'+diagram 实体…）。各表面保留自己的会话历史列表；**跨表面上下文靠 `@` 引用 / 页面感知默认引用流过去，不并线程**。取代散落的 per-surface 持久化（`AdvisorMessage`／Draw 前端／Ask 无）。
_Avoid_: 跨表面单一线程（搅乱上下文）、per-surface 各存各的（真源分散）

**Message（全轨迹）**：
统一存储的消息，**全轨迹保真**——`content` 存结构化 blocks（`text` / `tool_use` / `tool_result`），**保留 tool_use↔tool_result 配对**（Anthropic 顺序约束）。可精确 resume agent 循环 + 审计完整工具轨迹。**硬约束：windowing/压缩绝不可把 tool_use 与其 tool_result 切散。**
_Avoid_: 仅存 role+终态文本（非 CC 级，不可 resume）、把轮内工具过程当 ephemeral 丢弃

**contextmanager（上下文管理层）**：
`pkg/agent/contextmanager` 新包，移植 CC 上下文管理三阶段：① token 预算窗口（4:3 估算、阈值≈窗口−33k、保留最近/丢最旧）+ 历史回放（**修失忆**）；② 全量压缩（Haiku 9 段式摘要 + `compact boundary` marker 落库，resume 从 boundary 起）；③ prompt cache 断点（system/tools/历史前缀 `cache_control`，压缩后重置 lineage）。
**深化后的 Module（2026-07-12 已 cutover）**：每次 agent run 建立一个 conversation-scoped `ContextSession`，由它拥有历史加载、raw 全轨迹记录、完整 Prompt envelope 预算、whole-turn 投影、summary、boundary CAS、reactive recovery 与 per-run breaker。AgentLoop 只通过 `Open / Record / Prepare` Interface 使用该 Module；ConversationStore、summarizer 与 token counter Adapter 留在 Seam 后。旧的 Snip/Micro/Truncate/ContextWindowManager 与落库前 preview Implementation 已删除。
**轨迹恢复语义（2026-07-12 grilling 已确认）**：进程中断造成的**不完整尾 turn**保留 raw rows 与诊断，但从 provider 投影中整轮隔离，Conversation 可从最后完整 turn 继续；历史**中段**损坏则 fail-closed。绝不伪造 `tool_result`，也不自动重放可能有副作用的 tool。

**Prompt projection（Prompt 投影）**：
`ContextSession.Prepare` 从 **raw trajectory** 派生的、仅供**本次 provider call** 使用的预算内视图。它按当前 provider/model 组合 system prompt、tools、当前 query、完整 turn 历史、summary 与允许的 tool-result reduction；可隔离不完整尾 turn，但**绝不反写或覆盖 raw trajectory**。只有 Tool registry 明确标记 `refetchable` 的成功 result 可在投影中按年龄减量；unknown、write、error result 保持完整。
_Avoid_: 把 projection 叫“压缩后的历史”并写回权威 store、把 UI view 与 Prompt projection 混为一谈
_Avoid_: 把"窗口截断"当"压缩"（截断丢史，压缩留摘要）、在 planner 路径上重做一套

**Automatic compaction（自动压缩）**：
用户明确要求将它作为超窗的正常处理路径，而不是从安全投影直接跳到报错。已落地语义是：`Prepare` 对完整 Prompt envelope 预检，soft limit = `(provider context limit - max(output reserve, request max tokens)) * 90%`；达线后自动对完整 turn 做 summary compaction、以 CAS 落 compaction checkpoint、重新投影与计算。soft 只是触发线；候选必须 pairing-valid、严格缩小且不超 hard limit。provider 实际报 context-window 误差时，同一 run 内只允许一次强制自动压缩与重试；压缩失败、无进展或仍超 hard limit 才返回 typed budget error。
_Avoid_: 把 typed budget error 当第一步、发送已知超限的 regular Prompt、压缩无进展后重试原 Prompt

---

### 定时例程（Routine）—— 2026-06-10 grill 立项，参照 nousresearch/hermes-agent，待实现

**例程（Routine）**：
自包含、owner-scoped、可定时触发的**循环任务单元**——「和 Cody 对话添加自定义定时任务」落地的核心实体。**一条记录即全部**：跑什么（agentic `prompt`+`skills`，或纯规则 `script`）+ 何时跑（cron / interval / 一次性 + repeat 次数）+ 参数 + 属主 + 来源 + 状态（enabled/paused）。**扁平自包含**（决议：非「定义层+绑定层」两层；后续若出现「一能力被多人多套参数复用」强需求再升级）。「**预制**」例程 = 系统账户 seed 的几条记录（如 profile-card 持续进化），与用户建的同构，复用靠 **fork**（套 ADR 0013 资产模型）。**例程是「定时 + 归属」外壳，不是它内部跑的那个能力**——到点了它去跑一个 workflow-skill 或脚本，但它**自己不是 workflow**。
_Avoid_: workflow（本仓已被 `/tack/workflows` 流程式 skill 与 observability「Common Workflows」序列统计**双占**，均指「步骤序列」，语义层级也不对）、任务/Task（监控页对所有 run 的统称，非单元）、定时任务（口语可，落文档用例程/Routine）、cron job（hermes 实现名，本产品用 Routine）

**运行（Run）**：
一个例程被触发执行的**一次实例**（定时到点或手动触发皆是）。落 `agent_session`（agentic 例程）或 job（脚本例程），显示在 `/tasks` 运行时监控（新增 `TaskKind=routine`）。输出留存可查。
_Avoid_: 把例程本身当 run、把 run 当例程、把一次 Run 当成一个新例程

**来源（Origin）**：
一条例程**谁创建的**——三档：`system`（平台预制 / seed）/ `user`（用户在 UI 手动建）/ `cody`（用户与 Cody 对话生成）。即监控页要的「**任务来源**」筛选维度。
_Avoid_: 把 Origin 理解为「跑哪个 workflow-skill」（那是内核选择，非来源）；与「来源 codeset / 来源项目」等既有「source」语义混用

---

### 资产模型（Studio / Space / Bucket / 资产模块 / Market）—— 2026-07-08 语义冻结

> ⚠️ **语义冻结**：旧 **Studio = 资产归属聚合 / 公共库 / Creative Asset home** 的概念作废；当前 **Studio = `/studio` 正式全局创作工作台**。Studio 管创作能力、个人草稿树、项目 Space 切换和类型化 Canvas，不作为资产目录、公共库或 ownership 容器。`Workbench` 只作历史路由/历史代码命名，新增端点、DTO、seed、prompt、文档不得把它当正式领域名（见 ADR 0032）。

**Studio（创作工作台）**：
`/studio` 是正式全局创作工作台，承载个人草稿树、项目 Space 切换、Document / Diagram 等类型化 Canvas 与 AI 协作面板。Studio 的职责是**创作与编辑体验**，不是资产目录、公共浏览页或所有权容器；作品的 owner / visibility 仍落在具体 `Document`、`DiagramSet`、Codeset、范式或 Skill 上。编辑 Codeset Space 文件时，从 Space 页面跳入 `Studio?space=<project_id>&path=<path>` 的项目空间上下文。
_Avoid_: Workbench（历史命名）、创作之家（旧资产聚合语义）、资产目录、公共库、Creative Asset home

**Space（项目空间）**：
某个 Codeset 的文件目录树（`ProjectSpaceItem`），归属 **Project/Codeset**，用于查看、上传、删除项目文件，并提供该项目内的 Cody 上下文。Space 页面自身是项目文件面；编辑/新建内容跳入 Studio 的项目空间上下文完成。Space 不是 Bucket，也不是用户个人 Studio 草稿树。
_Avoid_: 用户级 Space、Bucket、Studio 个人空间、把 Space 文件默认提升成 Document 行

**Bucket（用户存储桶）**：
每用户**自动建一个**的存储桶（理念仿 HuggingFace `huggingface.co/storage`），存 **Studio 个人空间中尚未归位、尚未发布的草稿**——即「未绑定任何 codeset 且未发布」的独立 `Document`/`DiagramSet`。**作品一旦发布（或被归入某 codeset），自动移出 Bucket**。Bucket 是**草稿暂存区**，不是「我的创作总览之家」。
_Avoid_: 把 Studio 当存储桶或资产目录、创作之家、作品集；勿当成「我的全部资产」（那是资产模块 + codeset Space 的并集）

**资产模块（My Assets，GitHub 式）**：
顶层路由 `/codesets`、`/doc-collections`、`/diagram-sets`、`/skills` = **管理当前用户自己的资产**（**不再是公共只读库**）。每个资产可 `private`/`public` 切换、有编辑入口，像 GitHub 的「你的仓库」。
- `/doc-collections` = **双视图**：**文档视图（Article）** + **文档范式视图**（图范式/表范式同构后补）。
- **Article（文档视图）自动汇聚**：我所有 codeset 的 **Space 里的文档**（markdown 文件）∪ Studio 个人空间产出但不属任何 codeset 的独立 `Document`（即 Bucket 里的）。
- **Diagrams 自动汇聚**：我所有 codeset 里的图 ∪ 独立 `DiagramSet`。
_Avoid_: 公共库（旧称，公共浏览已移到 Market）、只读库

**Market（社区）**：
新增模块 `/market`，进去即**社区**——陈列**各用户已发布（public）** 的完整资产：codeset / 文档 / 图 / 表 / 文档范式 / 图范式 / 表范式 / skill。社区交互走 **Fork（拷贝）/ Reference（借用指针）** 双轨。
_Avoid_: 公共库、广场、应用商店（语义偏，但 UI 文案可酌）

**混合存储 + 按需提升（Hybrid storage / lazy promotion）**：
**codeset 内容 = Space 文件**（`ProjectSpaceItem`，CAS blob）——容器 fork 走 CAS 去重（便宜），可见性继承所属 codeset。**Studio/Bucket 内容 = `Document`/`DiagramSet` 行**——富版本 / 快照发布 / 范式绑定 / 叶子 fork。当且仅当某个 Space 文档需要**单独发布到 Market / 绑范式 / 单独 fork** 时，**按需提升**为一个背靠该 Space 文件的 `Document` 行；否则安静地当 codeset 内容。
_Avoid_: 预先给每个 Space 文件建 Document 行（应懒提升）

**Project Profile（项目画像）**：
一个 Codeset 的系统生成、只读讲解画像；它是 codeset 内部产物，不是普通 Space 文档，也不提升为 Document。与实例范式**并存分工**（2026-07-14 grill 定）：Profile 回答「这是个什么项目、做什么」（内容导向导读，不可迁移），实例范式回答「它按什么章法建成」（章法/风格/理念，可迁移、可升格库范式）；内容归 Profile，章法归范式，互不重叠。
_Avoid_: Article、用户笔记、普通 Space markdown、把 `profile-card` 当用户可见 canonical 词、**把 Profile 当 codeset 的灵魂/范式**

**Code Annotation（代码批注）**：
用户对某个 Codeset 文件行区间留下的 markdown 批注；它锚定源码快照位置，但不修改源码。
后端必须用独立表与 `/projects/:id/code-annotations` API 持久化；不是 Space hidden JSON 过渡方案。
_Avoid_: Space note、Document comment、源码编辑、普通评论、Cody message、local-only editor decoration

**Lexicon（术语册）**：
一个 Codeset 的源码事实蒸馏术语产物，用户入口归入该 Codeset 的 Space，机器形态仍可由 lexicon API 查询。与实例范式**各归其位**（2026-07-14 grill 定）：术语册就是字典形态的「册」，范式是更高一级抽象的兄弟产物，范式可引用术语层但不吞并术语册；术语册自身的质量重设计另行立项讨论。
_Avoid_: 独立 Lexicon 产品页、顶层导航、Visual 子视图、把符号清单当概念术语、**把 lexicon 当 codeset 的（实例）范式**

**可见性单位（Visibility unit）**：
`{owner + visibility}` 的承载单位 = **顶层可发布物**：`Codeset` / 独立 `Document` / 独立 `DiagramSet` / 范式 / `Skill`。**Space 内文件继承所属 codeset 的可见性**；独立物自管。codeset 用简单 `public/private` 开关（=现有 `Project.Visibility`）；版本化的独立物（doc/图/范式）用**快照发布**（published 指针，半成品不漏）。
_Avoid_: 逐 Space 文件单独设可见性（除非已按需提升为独立物）

**Publish（发布）/ Unpublish（下架）**：
**Publish** = 把一个资产置为 `public` → 出现在 **Market**（版本化物=冻结 published 快照；codeset=开关）；Studio 个人草稿发布后**移出 Bucket**。**Unpublish** = 撤回为 `private`、退出 Market（清 published 指针）。
_Avoid_: 分享、公开、上架；**勿与 Export to Space 混淆**

**Fork（复刻）/ Reference（借用）**：见 Relationships 段「社区交互双轨」。codeset fork=CAS 树克隆；叶子 fork=当前 public 快照拷贝 + 保留对上游范式的 reference + `forked_from`。

**Export to Space（归入 codeset）**：
把一个独立 `Document`（Bucket 里的）**归入某个 Codeset 的 Space**（`ProjectSpaceItem`）——后端旧名 `PublishDraftToSpace`。归入后该文成为 codeset 内容、**移出 Bucket**、可见性继承 codeset。它**与「发布到 Market」无关**，是「把草稿沉淀进某个项目」。
_Avoid_: Publish（那是私有→public 进 Market）；历史代码标识符 `PublishDraftToSpace` 可保留，新文案用 Export to Space

---

### 范式（Paradigm）双链模型 —— 2026-07-14 grill 定，范式体系推倒重做（详见 ADR 0033）

**范式（Paradigm）**：
资产的灵魂——对一个资产「按什么章法构成、是什么风格」的高一级抽象描述，是人与 LLM/Agent 确定性描述目标的**参照物**。**单一对象类型**：所有范式同权（owner + visibility、版本、Fork、Market 齐备），差别仅在**出身**（系统自动 / 用户手创 / 融合）。GOAL.md 设计原则七将「范式 + 基于范式的确定性生成」定为一等公民。
_Avoid_: 把 lexicon 词条清单当范式、把一段 prompt 当范式、实例范式/库范式二分与「升格」操作（2026-07-14 退役——范式生来即完整资产）

**范式双链（Paradigm Bi-link）**：
资产 ↔ 范式**多对多**关联，仿双链笔记语义。**硬不变量（资产侧）**：任何资产至少挂一个范式，读/用/参照任何资产时必能沿链找到其范式。**软约束（范式侧）**：一个范式挂 0..n 个资产，**孤立范式合法**（可只发布范式上 Market，或范式 + 配套实例同发）。一个资产的多个范式 = 不同人的理解 / 不同角度 / 版本迭代——完美唯一范式现实不可得，以多元互补逼近，可融合归一。范式详情页有**反链面板**，列出关联此范式的全部资产。
_Avoid_: 资产无范式裸奔、强制范式必须挂资产

**范式构建双入口**：
① **系统自动**：后台为每个资产生成第一份范式保底（出身=系统），随宿主资产演进跟随更新；抽取不直接从成品读，必经**逆向设计态**（见下条）。② **用户手创**：对单个资产、或圈选多个「思路/形式相像」的资产创作一套范式，每个被选资产即刻新增该范式链（出身=手创）。多个范式可**融合**为新范式（出身=融合）。
_Avoid_: 只有自动没有手创（或反之）、跳过设计态直接抽（读后感式范式）

**逆向设计态（Reverse-engineered Design State）/ 逆向工程资产族**（2026-07-14 grill 定）：
范式抽取的统一管道公理：**成品 → 逆向设计态 → 范式**。正向工程先有设计再有成品；CodeScalpel 从成品逆向还原「本应先于成品存在」的设计资产，再从设计态抽掉项目专名提取可迁移章法。codeset 的逆向工程资产族按 SDLC 铺开八件：需求定位 / 架构设计 / 数据设计 / 接口设计 / 测试策略 / 部署运维 / 工程过程 / **UI·UX 设计**（前端类项目的头号成员：设计令牌、组件惯例、信息架构、交互模式、响应式策略）——**八件一步做到位，不分批**。每份还原文档是归入该 codeset Space 的**一等「文」产物**（用户可读、可改、可导出），同时是范式抽取的证据中间层，断言挂图谱/配置证据。其他类型的设计态（草案，待逐类碰）：文章 = 立意说明 + 大纲；图 = 绘图意图说明；表格 = schema 设计说明。
_Avoid_: 把还原文档当内部中间品不给用户、还原断言不挂证据

**参照解析（Reference Resolution）/ 双选用器**：
创作时给两个选用器：**选资产**（默认路径、低心智负担——用户直觉是「我想参照这张图 / 这篇文章 / 这个项目」）与**选范式**（进阶路径，直接挑方法论）。选资产时系统沿双链取该资产背后的**全部范式，由 LLM 在使用时自动融合**为有效参照（临时合参，不落成新范式对象），资产本体可一并作为样例上下文。现有写作范式（ADR 0011）/ 图范式（ADR 0014）重做后统一收口进本模型。
_Avoid_: 只给「选范式」一条路（心智负担）、资产挂多范式时强迫用户先手选其一、与引擎 Skill（机械层）混淆

**范式契约（Paradigm Contract）—— 统一壳、放开核**（2026-07-14 grill 定）：
范式框架是**统一的契约框架，不是统一的内容分类法**。统一的「壳」有三件：① 双链生命周期（构建〔系统自动 / 用户手创〕→ 关联 → 融合 → 引用 / 发布）+ 资产身位（owner + visibility、版本、Fork、Market）；② 五问行为契约——从哪类资产抽取 / 人读 + 机读双形态各是什么 / 生成时如何注入参照 / 适用边界与防漂移声明（图范式 engine-bound 为其特例）/ 宿主资产演进时系统生成范式如何跟随；③ 统一 UI 骨架——各资产详情页同一「灵魂」入口、同一抽取流程、创作时同一双选用器（选资产 / 选范式），内容渲染器按类型分发。放开的「核」：各资产类型（codeset / 文章 / 图 / 表格〔未来类型〕）的范式内容 schema 按各自领域独立设计——软件工程 / 思维修辞 / 审美呈现 / 数据建模，不强求跨域同构。
_Avoid_: 用「理念/章法/风格」式通用内容分类法硬套四域；加新资产类型时重开内容分类法诉讼

**范式落地形态：表行身份 + 分节 Markdown 本体（两层）**（2026-07-14 grill 定）：
`paradigms` 单表承载全部 target_kind（codeset / 文章 / 图 / 表格）——owner、visibility、出身、版本指针、engine 绑定等结构化元数据走表列，配 `paradigm_versions` 与 `paradigm_asset_links`（多态双链表）。正文是**分节 markdown**（front-matter + 分节，形态类比 SKILL.md，分节骨架按 target_kind 约定），为**唯一事实源**：人读与 LLM 消费同一形态，证据以链接内嵌正文（指向图谱节点/文件），可整份导出 `.md`（git / Market / MCP 皆友好）。筛选检索走表列；**不建派生 JSON 索引**——LLM 时代 markdown 即机读形态，真出现子文档级结构化查询需求再补派生索引（派生物可随时重建，零迁移成本）。
_Avoid_: 用关系表行装正文（lexicon 覆辙）、纯 JSON 正文、无表行身份的裸 markdown 文件、未证需求先建 JSON 索引

**范式 = 指导性参照，非强制门禁**（2026-07-14 grill 定）：
范式对生成的作用是**风格参照**——注入提示层给 LLM 与人一个共同参照系，带来**确定性预期**；不编译为强制校验、不做符合度门禁、不阻塞交付。「基于范式的确定性生成」中的确定性 = 有参照带来的稳定预期，非强制一致性。Agent 保留自主发挥空间（GOAL.md 基座六）。
_Avoid_: 范式符合度门禁、把范式断言编译成 lint/图检来卡生成、把「确定性」读成「强制一致」

---

### 语义分析产物（IR / 图谱）

**IR（中间表示）**：多语言分析引擎产出的统一图谱中间表示（`proto/ir/v1` 的 `AnalysisResult` = nodes + edges，节点/边类型走 proto enum 词表，ADR-0001 为唯一真理源）。

**IR 良构契约（IR well-formedness contract）**：判定一个 `AnalysisResult` 是否「良构」的单一规则集——词表合法性（NodeType/EdgeType 白名单 + domain/range + 出度基数）+ 结构不变量（node-id 非空/唯一、边无悬空、强边无自环）。实现在 `pkg/ircontract`（`CheckIRInvariants` 组合 + 原子校验 + `DuplicateNodeIDs` 单一检测），由**写入门**（`pkg/graph/neo4j` validateIR，按规则分 fatal/warn 策略 + 对 orphan 边做 normalize 而非拒绝，Go SSA 合成边必需）与**测试契约**（`tests/graphtest`，全部 fatal）共用同一检测——**检测单一来源，策略留在各消费者**。
_Avoid_: 把「检测」逻辑在写入门与测试里各抄一份（历史曾分叉：dup-id warn-vs-fatal、dangling 查-vs-normalize）。

---

### 图谱地图化可视化（2026-06-13 grill 中）

**世界坐标（World Coordinates）**：
知识图谱所有可见实体（社区/文件/符号）共享的同一张固化坐标系，由后端布局管线预计算写盘；前端零现场布局。「展开一个包」= 相机 zoom 进该地块，不存在第二张画布。
_Avoid_: 钻入视图、子图布局、前端布局

**图谱视图变体（Graph View Variant）**：
同一个 codeset graph 在同一语义世界坐标、同一实体索引和同一关系事实源上的不同表现形态。`graph`、`map`、`cards` 是前端 **Visual view** 的子视图，统一挂在 `/codesets/[id]?tab=visual&visual=graph|map|cards`，旧 `/codesets/[id]/graph` 不再作为用户入口或兼容入口。
_Avoid_: 为 cards 新开一套互不连通的图谱路由、保留 `/codesets/[id]/graph` 并行入口、让用户以为 graph/map/cards 是三份数据、把 `engine=rf/g6` 这类调试逃生口当正式视图切换、让不同视图各自重算关系布局

**文件地块（FileRegion / File Region）**：
一个 file 在最终图谱地图上被用户看到的不规则地块，是文件内符号布局、文件标签锚点、文件级道路锚点、边界出入口、点击命中和文件内路由的唯一几何事实源。文件地块来自最终可视的 file province；`buildingRects` 只能作为生成 province 的种子和 province 缺失时的兜底，不能再作为符号布局或道路路由的主空间。文件地块应提供视觉中心、边界、内部采样与边界出入口等几何能力，供符号和路网共用。
_Avoid_: 把 `buildingRects` / `box` 当文件真实几何、`box + province` 双事实源、先矩形布局再投影回 province、把 `sl.seed` 当文件内路由事实源

**视图投影（View Projection）**：
某个 Graph View Variant 为了阅读性和交互性，对同一语义世界坐标做的展示层转换。`cards` 视图可以有自己的卡片投影，用于矩形卡片防重叠、尺寸与文字排版、局部留白、边线避让、选中态展开和缩放层级；这些调整属于 UI 投影，不是重新计算关系布局。投影不得改变 Relationship Neighborhood、Package Island 归属、主导关系解释、实体身份或 RelationshipPath 事实。
_Avoid_: 把 cards 投影当第二套 canonical layout、为了卡片好看改变文件邻近语义、让同一文件在 map/cards 中拥有相互矛盾的结构解释

**卡片内显现（In-Card Reveal）**：
`cards` 视图中 symbol 等细粒度内容在同一大地图、同一文件卡片内部随 zoom 或选中状态显现的 LOD 行为。cards 首版默认常显 package island / file card；放大或选中文件后，文件卡片内部显示函数、类、方法、变量等 symbols；选中 symbol 后侧边信息框展示 symbol 详情和一跳关系。卡片内显现不是跳转、不是 drill-in、不是新画布，也不隐藏外部地图上下文。
_Avoid_: 把文件卡片点击做成路由跳转、进入子图布局、用 drill-in 隐藏外部上下文、把 symbol 只放在独立详情页而不在大地图上显现

**文件卡片（File Card）**：
`cards` 视图中一个 file 在大地图上的默认可读实体，承担地图阅读而非深度阅读。首版默认 file card 只展示文件名、Scope/package、主导关系摘要，以及 1-3 个关键指标徽章；选中或高 zoom 后可通过 In-Card Reveal 显示 symbol 摘要或关键 symbols。完整文件内容、完整 symbol 列表、详细 RelationshipPath、LLM 解说和长文本解释属于侧边 Relationship Info Panel，不直接塞进地图卡片。
_Avoid_: 默认卡片显示完整代码、把 file card 做成迷你 IDE、在地图卡片里堆满 symbol 列表、让卡片信息密度压过地图结构阅读

**文件归属域（Scope）**：
一个 file 在地图布局、筛选、导航和指标聚合中的归属桶。Scope 可以来自真实 `package`、真实 module、目录结构、外部依赖，或无法判定归属时的 fallback；它是布局/聚合概念，不等同于 package。package 只是 `scope.kind = package` 的一种情况。所有文件都必须有可渲染的 FileRegion，但不是所有文件都必须有真实 package。
_Avoid_: 假设每个文件都有 package、把 scope 与 package 混用、为了布局把非 package 文件硬塞进 `unknown package`

**游离文件（Loose File / Standalone File）**：
没有可判定 package/module 归属但仍属于项目图谱的真实文件。游离文件是物理地图上的一等 file：拥有自己的 FileRegion/卡片、文件内符号布局、文件级/符号级道路和信息面板；它可被放入 `Loose Files` / `未归属文件` 这类 fallback Scope 以支持布局和导航，但该 Scope 不是真实 package。package 级内聚性、包岛屿数、包扩散度等指标对游离文件应显示为不适用或降级说明，不能硬算成 package 指标。
_Avoid_: `unknown package`、把单文件项目伪装成一个包、因为没有 package 就丢弃文件或符号、让游离文件脱离路网

**关系邻域（Relationship Neighborhood）**：
决定文件在世界坐标中靠近谁的语义环境，由符号级调用/引用、文件导入、实现/继承/接口、数据流、共同变更、语义相似和同 package / 同目录归属等证据综合形成。默认优先级是：符号级调用/引用关系 > 文件导入关系 > 实现/继承/接口关系 > 共同变更 > 语义相似 > 同 package / 同目录归属；这是可按语言和项目类型校准的默认权重策略，不是不可调整的硬编码常量。文件坐标必须可由关系邻域解释：一个文件靠近另一个文件，是因为它们有足够强的结构或语义关系；如果没有强关系理由，同 package / 同目录等归属约束应自然把它留在主簇附近。
_Avoid_: 随机打散文件、只按 package 归属硬聚合、把视觉均匀性当成坐标语义、把权重策略藏成不可解释黑箱

**布局锚点（Layout Anchor）**：
由系统或用户提供的布局约束输入，用来表达入口文件、核心包、架构层中心、用户收藏实体或人工确认的参考位置。布局锚点可以影响世界坐标的初值、软约束和导航重点，但不能成为覆盖关系邻域的坐标事实源；如果锚点与强关系证据冲突，布局解释必须披露冲突并以关系证据为主，或把锚点降级为弱约束。锚点不是 package 坐标，也不能强制同 package 文件聚集。
_Avoid_: 人工拖拽后把坐标当真理、用锚点绕过关系解释、把入口文件或核心包固定成吸走所有文件的中心点

**Package Island（包岛）**：
同一个真实 package 在世界坐标中形成的一个连续或近邻文件簇。包岛边界由坐标近邻和关系证据共同定义：同 package 文件在文件坐标近邻图中形成候选连通簇，且簇内关系强于簇外背景关系时，才构成一个包岛；不能只按视觉距离切，也不能只按 package 身份合并。一个 package 可以有一个主岛，也可以因为部分文件的关系邻域更接近其他 package、业务流或架构层而形成多个包岛；每个包岛都必须能被主要关系、外部依赖或语义职责解释。package 的颜色、标签、筛选和信息框应横跨这些包岛；package 坐标只能从包内文件/包岛派生，不能作为强制所有文件聚到一起的物理事实。包岛解释面至少应展示包岛数量、每个包岛的文件列表、主导关系类型、主要外部邻居、离开主岛的原因，以及内聚性/耦合性解释。
_Avoid_: 要么强行把同 package 全部塞成一个团、要么无解释地散点化、把包岛当成新的 package、让 package 指标忽略多岛分布、点击 package 时只给平铺文件清单而不解释包岛、只按视觉距离把路过的近点误判成同岛

**LOD 档位（z0–z3）**：
地图缩放的语义细节分级：z0 城市轮廓（社区色块+干道）、z1 城区（包）、z2 街区（文件）、z3 建筑内部（符号）。首期范围 **z0–z2**（2026-06-13 定：z3 先不算坐标不渲染，schema 预留 level 字段，效果验证后二期加）。
_Avoid_: 层级钻取、drill-down

**道路（Road）/ 道路分级**：
边的固化正交路由产物（8 方向折线+固定圆角档）。分级：高速（跨社区聚合干道）→ 街道（文件间）→ 小巷（符号间，z3 期）。上层只画高速，放大才显细路。
_Avoid_: 连线、edge 直连、贝塞尔

**路网（Road Network）**：
图谱地图上所有道路的统一可视化系统，是边在地图模型中的唯一表达载体。路网不是背景装饰：点击节点后的关系展示必须复用并高亮既有路网，不能另起一套与路网脱节的临时连线系统。若路网路径难看、折返或方向表达混乱，应修正路网本身的路径与分级表达。
_Avoid_: 把路网当纯背景、把点击态另画 focus 线、临时 overlay 连线

**道路高亮（Road Highlight）**：
用户选择一个图谱实体后，对既有路网中与该实体相关道路的强调状态。点击符号时，高亮其一跳符号级道路；若相关符号分属不同文件，同时高亮承载这条关系的文件级道路路径。点击文件时，聚合该文件内符号的一跳 RelationshipPath，并高亮这些路径对应的文件级或符号级 RoadSegment。点击 package 时，聚合包内文件与符号的一跳 RelationshipPath，并在同一套路网上高亮；包内关系用较弱高亮表达内部结构，包外关系用较强高亮表达依赖边界。道路高亮必须与路网几何重合。
_Avoid_: 独立 focus line、单独的聚焦连线层、与底层道路不重合的高亮

**关系路径的 LOD 表达（Relationship Path LOD）**：
同一条图谱关系在不同缩放层级上的道路表达。符号级道路与文件级道路不是两套互不相干的线，而是同一条关系路径在不同 LOD 下的表达：拉远时以文件级道路（文件 A → 文件 B 的街道/干道）承载，拉近时展开为符号级道路（符号 A → 符号 B 的具体接入路径）。文件级道路是文件内符号 RelationshipPath 的聚合视图，不是独立的第二套关系。点击符号或文件时，道路高亮应覆盖当前可见 LOD，并在存在上下级承载关系时一并高亮。
_Avoid_: 把符号级道路和文件级道路当两套独立解释、点击态只高亮其中一层

**一跳语义道路（One-hop Semantic Roads）**：
选中符号直接相连的所有语义关系道路集合。默认包含该符号的一跳语义边，而不只限 `CALLS`：`CALLS` 作为最强执行流道路展示，`RETURNS` / `IMPLEMENTS` / `EMBEDS` 等类型关系默认也纳入道路高亮，但用较弱视觉权重表达。界面可提供关系类型开关过滤一跳集合。
_Avoid_: 左键只看 CALLS、把非调用关系排除在一跳路网之外

**RoadSegment（道路段）**：
路网的最小高亮单位。一条视觉上的公共路由多个 RoadSegment 拼接而成；每段保存稳定 `segmentId`、几何、流量、主导关系类型、道路分级等道路属性。公共路不是不可切分的大 LineString，而是多条 RelationshipPath 共享经过的一组 RoadSegment。点击节点后，公共路只高亮当前一跳 RelationshipPath 实际经过的道路段；同一段被当前路径集合经过得越多，视觉强度越高。
RoadSegment 的切分边界至少包括道路交叉/汇合/分叉点、RelationshipPath 起止接入点、文件级与符号级 LOD 的接入/展开点、package/file 边界穿越点，以及道路等级或主导关系类型变化点。切分目标是让每个连续段都能被独立高亮，同时保持 RelationshipPath 由连续 `segmentIds` 拼接成完整路径。
_Avoid_: 把整条公共主路当最小高亮单位、只存 flow 丢失可追踪性、把共享道路段固定成单一方向

**RelationshipPath（关系路径）**：
一条具体图谱关系在路网中的路径索引，记录 source/target 符号、source/target 文件、关系类型、方向，以及它经过的 `segmentIds`。点击符号时，先找该符号的一跳 RelationshipPath，再合并这些路径的 segmentIds，高亮对应 RoadSegment。RelationshipPath 是道路高亮的语义归属来源，避免在每个公共道路段里重复塞完整成员列表。常显路网可随地图数据下发 RoadSegment 几何；点击态按选中实体懒查询或索引查找 RelationshipPath，再回填要高亮的 `segmentIds` 与路径说明。方向提示绑定到 RelationshipPath：常显路网默认不画强方向箭头；点击态在被高亮的 RoadSegment 上贴合显示流向，若同一段在当前高亮集合中同时承载正反方向路径，则显示双向或弱化方向。
_Avoid_: 只在 RoadSegment 上存总 flow、点击时另画临时关系线、把箭头画成脱离道路的独立连线

**地图路网产物（Map Road Artifact）**：
绑定到某个 codeset 分析版本的稳定地图路由产物，包含 `RoadSegment[]`、`RelationshipPath[]` 与实体索引。它随分析版本生成和持久化，前端刷新、缩放或点击时复用同一批稳定 `segmentId` 与路径归属；当分析版本变化时再重新计算。点击高亮、信息框路径说明、文件级与符号级 LOD 都应读取该产物，而不是在前端交互时临时重算路由。
_Avoid_: 点击时临时算路、刷新后 segmentId 抖动、把路由归属只存在前端内存

**关系信息框（Relationship Info Panel）**：
用户点击 symbol、file 或 package 后出现的侧边信息框，是地图路网产物的阅读面。它展示当前实体基本信息、内聚性/耦合性等指标、命中的一跳 RelationshipPath 列表，以及每条路径的关系类型、source/target、经过的文件/package 与关键 RoadSegment 摘要。点击 package 时，信息框还必须展示 Package Island 分解：包岛数量、每个包岛的文件列表、主导关系类型、主要外部邻居、远离主岛原因，以及这些事实如何影响内聚性/耦合性判断。LLM 解说只能解释已有 RelationshipPath、包岛与指标事实，不创造路径、不补画道路。
_Avoid_: 信息框自己推断路径、LLM 生成事实、解释内容与道路高亮不一致、package 信息框只列文件而不解释多岛分布

## Relationships

- **Cody** 有四种**形态（Form）**，由常驻全局组件的状态机驱动、`motion` 动画切换：`inline`（栖在 **Perch** 栖木上待机）/ `floating`（**Companion panel** 悬浮对话框）/ `side_panel`（**Cody side panel**，嵌入密集工作面右栏）/ `fullscreen`（全屏深度态）。形态切换不走真路由（见 `docs/adr/0009`）；窄屏（<768px）`floating` / `side_panel` 退化为底部 sheet。
- **Cody side panel** 可以和 **Code Annotation** 共用同一个右栏外壳，但只是 sibling tabs；Cody 消息、Code Annotation 批注、权限、持久化和操作流彼此独立。
- **Code Annotation** 是一等后端对象，归属于一个 **Project/Codeset**，锚定 `file_path + start_line + end_line`，由 owner-scoped project 权限保护。
- 回收 Cody（叉掉 / `Ctrl+`` `）= **最小化**语义：飞回 **Perch**，会话与消息保留，下次唤出接着聊；「新会话」是显式动作。
- 一个 **Plan** 的创作上下文来自 composer 上的若干 **Context attachment**（@项目 / @图集 / @模板）
- 一个 **Plan** 驱动 AI 产出一个或多个 **Proposal**
- 一个 **Proposal** 应用到一个 **Document**，产生一个新 **Revision**
- 一个 **Document** 拥有一条 **Revision** 历史链
- **Studio**（`/studio`，正式全局创作工作台）是创作**入口/动作**；`/doc-collections`（文档 + 文档范式双视图）是**我的资产管理**——同一 `documents` 表上的两个界面，前者偏 AI 创作/编辑，后者偏管理/组织
- **Space ≠ Bucket**：`Space` 专指**某个 Codeset 的文件目录树**（`ProjectSpaceItem`，CAS/MinIO/Yjs，前端入口 `/codesets/[id]/space`），归属 **Project**，存 codeset 内容；`Bucket` 是**用户级草稿暂存桶**（仿 HF storage，每用户一个、自动建），存未归位的 Studio 个人草稿，归属 **User**。两者都不是「公共库」。
- **三处家、各管一摊**：**Bucket**（我的草稿）/ **资产模块**（`/codesets`·`/doc-collections`·`/diagram-sets`·`/skills`，我的资产，private/public）/ **Market**（社区已发布资产）。Studio 个人草稿默认在 Bucket，发布或归入 codeset 后移出。
- **Draw / Doc 持久化对齐**：草图/文档从诞生即为**服务端 owner-scoped 行**（`DiagramSet`/`Document`，未绑 codeset 未发布 = 在 Bucket）、服务端自动存（IndexedDB 退化为离线缓存，非真源）——这样资产模块/Bucket 才能跨设备显示我的草稿
- **作品 ⇄ 写作范式（创作 ↔ 提炼的循环；本质不同、绝不混淆）**（2026-06-01 定）：用户在 **Studio / 资产模块** 创造或管理**作品**（图 + 文，private/public）；**写作范式是对作品的提炼**——提炼过程与产物**基于完整作品**；反过来创作时又**借用各种范式**作指导。循环：作品 → 蒸馏 → 范式 → 指导 → 新作品。但二者**本质不同、绝不并入同一界面/同一归属**：作品归资产模块，范式归**文档范式视图 / 范式资产**（自己的版本 + 可见性 + 蒸馏工作室）。范式**不是**作品的一种。
- **统一资产模型（owner + visibility，GitHub 式）**（2026-06-01 定，北极星）：**所有资产一律挂 `{属主 owner + 可见性 visibility}`**——素材层 `Codeset`，作品层 `DiagramSet`/`Document`，方法论层各类**范式**（写作范式，及未来的图范式/表范式），以及 `Skill`、未来的 `表(table)`。可见性最少含「私有 ↔ 公共(社区)」，平台内置(builtin/system)=「公共 + 平台账户持有」。**三层流水线**：`Codeset(源) → 分析 → 作品(图/文) → 蒸馏 → 范式 → 指导 → 新作品 → 发布`，每层各有自己的私有/公共。⚠️ 现状代码 owner/可见性**三套各表**（图用 `source_kind`+`published_version_no` 指针；文用 collection.owner+`published_revision_id`；范式/codeset/skill 用 `visibility` 枚举）——收敛为一把统一梯子是 **P 级数据模型重构**，远大于「合并两分支」。图范式/表范式/表 目前**净新增**，套同一模型作后续切片，非已建成。
- **社区交互双轨：Fork（拷贝） + Reference（借用指针）**（2026-06-01 定）：对一个 **public** 资产——
  - **Fork/复刻**：在 fork 者名下生成**新副本**（新 id、**属主=fork 者**），**上游原件属主不变**（≠ transfer 转让），记血缘 `forked_from`；fork 后**断开与上游联动**，独立演化。用于「拿来魔改、自立门户」。
  - **Reference/借用**：不拷贝，按**指针**使用（doc 绑定社区某版范式、`@项目` 引用 public codeset 取证）；**跟随上游**，上游更新可感知（漂移/可升级提示）。用于「跟随社区更新」。
  - 两者**并存、语义不同**，不可互相替代。
- **可见性脊椎：二元 `private / public` + 快照发布**（2026-06-01 定）：统一可见性枚举只有 **`private`（私有）/ `public`（社区公共）** 两档；**builtin/system = `public` 且由平台账户持有**（不单列一档）；**团队/项目内共享走协作 ACL 层**（`DocumentCollaborator`、Project 成员），**不进可见性枚举**（避免可见性与权限纠缠）。**版本化资产（图/文/各类范式）的「公共」统一用快照发布（Model Y）**：`published 版本指针`指向冻结的某一版，最新态可为领先的私有草稿，再次 Publish 才更新公共版（**半成品不漏**）；`visibility=public` 即「存在 published 指针」的伴生表达。非版本快照资产（如 codeset）用简单 `public/private` 开关。**Fork 取当前 public 版本快照**；**Reference 跟随 published 指针**。
- 一个 **写作范式** 绑定多篇 **Document**（reference，跟随上游版本）；生成类 doc-**Skill** 在创作时读取范式作为方法论指导（范式被读，Skill 是执行者）
- Document 上的抽取（structure / format / reasoning，存于 `attachments`）是从单篇文章观测出的元信息，是**蒸馏成范式的原材料**；范式是蒸馏后的方法论真值

---

## Example dialogue

> **Dev：** 我在 `/studio` 里手敲改了几个字，会立刻产生一个 **Revision** 吗？
> **领域专家：** 不会。手敲编辑只是更新 Document 的 markdown 真源；**Revision 是在 Proposal 被接受、或显式保存版本时才落一帧**。Proposal 走的是"AI 提改 → Diff 评审 → 接受"这条链，跟手敲是两条路。
>
> **Dev：** 那 **Plan** 和 **Proposal** 区别是？
> **领域专家：** Plan 是"你想要什么"的意图规格，Proposal 是 AI 据此产出的"具体怎么改"。一个 Plan 可以反复生成多个 Proposal。

---

## Flagged ambiguities

- **五处命名漂移**：路由 `doc` / API `doc-creation` / 组件目录 `doc-collection` / 前端类型 `DocumentItem` / 后端模型 `Document` —— 指向同一概念，canonical 统一为 **Document**；代码标识符可保留各自历史名，但产出文案与新代码命名以 Document 为准。
- **「Draft」≡「Document」（已由代码定论）**：`doccreation/handler.go` 中 `ListDrafts` 调 `listDocuments(c, "drafts")`，与 legacy 别名 `ListDocuments`（`listDocuments(c, "documents")`）是**同一查询、仅响应 key 不同**；后端无独立 Draft 表，`document_revisions` / `document_change_proposals` / `document_collaborators` 均挂在 Document 上。故 **"draft" 是 doc-creation API 的历史别名，非独立实体，canonical 一律用 Document**；新代码与文案不再用 Draft 指代实体（口语可，落文档不可）。
- **「Publish」一词撞车（已定）**：旧 `PublishDraftToSpace`（文档→Codeset 文件树，与可见性无关）与新 **Publish（私有→公共）** 是两个动作。canonical：新动作=**Publish**，旧动作改称 **Export to Space**。
- **`/diagram-sets`、`/doc-collections` 语义反转（2026-06-01）**：Studio 期曾把它们改成「公共只读库」并上线（commit 494df21）；**新模型下它们退回「我的资产管理」（private/public），公共浏览移到 Market**。落地时 `scope=public` 只读那套要相应调整（仍可保留 publicScopeWhere 供 Market 复用）。
- **Studio / Workbench 语义冻结（2026-07-08）**：**Studio = `/studio` 正式全局创作工作台**；**Workbench = legacy alias / 历史代码命名**。旧文档里“Studio 作废”只指旧的资产归属聚合/公共库语义，不表示 `/studio` 退役。新增后端端点、DTO、seed、prompt、文档不得使用 `workbench` 作为正式领域名；兼容路由必须标注为 legacy alias。
- **`Tack` 是旧 UI 分组，不是新前端产品词（2026-06-26 定）**：旧 `/tack/*` 承载的能力应按 canonical 概念拆回 **Skill**、Agent runtime configuration、Memory、Hook、Tool / Provider routing 等，不再作为一级导航、页面标题或用户可见模块名出现。
- ~~新前端 v1 无图谱可视化（2026-06-26 定）~~ **SUPERSEDED（2026-06-28）**：Codeset 模块改造恢复 **Visual view** 为顶层视图；Graph Intelligence 仍是文本/表格能力词，但 graph/map/cards 作为 Visual 子视图进入 `/codesets/[id]` 详情壳。
- **Market v1 是只读画廊（2026-06-26 定）**：`/market` 首版只浏览 public 资产和详情预览，不提供 Market 内完整 Fork / Reference 借用 workflow，也不把 public 资产直接送入 Composer `@` 候选；Document / Diagram / Diagram Paradigm 虽已有各自资源命名空间内的 fork，Codeset 与 Skill 仍无 fork 端点，且 Market 只有 `GET /assets`。
- **Codeset Git URL 导入不进新前端 v1 主链路（2026-06-26 定）**：虽然后端 `Project` 可存 `source_url`，当前分析 worker 只从 S3 `source.zip` 下载源码；新前端 v1 创建 Codeset 只暴露 ZIP 上传可分析链路，Git URL 导入延期。
- **统一资产模型为大重构（P 级，分期）**：现状 owner/可见性三套各表（见 Relationships「统一资产模型」条），收敛到一把 `{owner,visibility}` 梯子是 Phase 3+ 工程，远大于「合并两分支」。Bucket / Market / 资产模块双视图 / 混合存储 / 按需提升 / fork-reference 均见本文件相应词条与 ADR 0013。
- **`content` JSONB 字段与 Plate 编辑器孤岛**：`documents.content`（JSONB，原为 Plate JSON 预留）与 `components/doc-collection/PlateEditor.tsx` 均存在但从未接线。历史 Doc Workbench / 当前 Studio Markdown 创作链路决定**弃用 Plate、保留 markdown 为真源**（见 `docs/adr/0008-doc-workbench-obsidian-cursor.md`）；`content` 列暂保留不写入。
- **「workflow」一词三重含义（2026-06-10 grill 厘清）**：① `/tack/workflows` 页 = **流程式 skill 展示**（带 `steps[]` 的技能视图，task 202605200632）；② observability `WorkflowPattern`（「Common Workflows」）= **被动挖掘的 top-N 工具调用序列**（`collectWorkflowPatterns`）；③ 口语里指**新做的定时任务**。前两者均指「步骤序列」，故新单元 canonical 改叫 **例程 / Routine**，绝不沿用 workflow，避免三撞车。skill 的 `ExecutionMode` 实际枚举是 `strategy`/`freeform`，并无名为 `workflow` 的模式（`/tack/workflows` 是给「有 steps 的 skill」贴的展示标签）。
