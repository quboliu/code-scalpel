# Code Scalpel 共享领域上下文

本文件是跨前后端共享产品语言的唯一真源。它回答“东西叫什么、边界在哪里”，不用来声称某项能力已经落地。当前实现状态必须回到源码、OpenAPI、测试与运行产物核对。

任务开始前先读 [`CONTEXT-MAP.md`](CONTEXT-MAP.md)，再读相关子 context 和 ADR。

## 核心资产与工作面

**Codeset（代码集）**
一个代码仓库在 Code Scalpel 内的产品边界，统一承载源码、分析任务、文件、图谱、Project Profile、Space 与相关产物。后端模型和 API 中的 `Project` 是历史实现名，与 Codeset 指向同一业务对象。
_Avoid_: 把 Codeset 与 Project 说成两种产品实体。

**Document（文档）**
可编辑、可版本化的文档资产；Markdown 是正文真源。`Article` 可作为文档资产模块的用户界面名称，不是另一种持久化实体。
_Avoid_: 把 `DocumentItem`、Article 或 API 路径名当成与 Document 并列的领域实体。

**Diagram（图）**
由 Mermaid、D2、Graphviz、PlantUML、Markmap、Draw.io 或 Excalidraw 等引擎驱动的图资产。当前持久化模型名为 `DiagramSet`；产品文案可用 Diagram，代码讨论涉及表或 API 时使用 `DiagramSet`。

**Revision（修订版）**
Document、Diagram 或其他版本化资产在某一时点的不可变内容快照。
_Avoid_: 把 Revision 与 Git commit 或用户每次键入等同。

**草稿态（draft state）**
资产当前可编辑、尚未发布的工作状态。对 Document 而言，`/doc-creation/drafts` 是历史 API 语汇；后端没有独立 Draft 实体或独立 Draft 表。新领域文档应写“草稿态的 Document/Diagram”，而不是把 Draft 写成第三种资产。

**Studio（创作工作台）**
`/studio` 是全局创作工作台，承载个人工作区、Codeset Space 切换、类型化 Canvas 与 AI 协作。Studio 管理创作体验，不是资产归属容器、资产目录或社区公共库。`Workbench` 只能作历史路由或历史代码名，不得扩散为新产品词。
_ADR_: [`0032-studio-product-language.md`](backend/docs/adr/0032-studio-product-language.md)。

**Space（项目空间）**
某一 Codeset 范围内的文件树与创作上下文。Space 内容归属 Codeset，并继承 Codeset 的边界；它不是用户级个人草稿树。

**Bucket（用户草稿桶）**
用户级的逻辑暂存边界，收纳尚未归入 Codeset、也尚未发布的独立 Document/Diagram。Bucket 不是“我的全部资产”，也不是 Space 的别名。

**资产模块（My Assets）**
Codesets、Documents、Diagrams、Skills 与 Paradigms 等当前用户所有资产的管理面。它与 Market 的公共浏览语义分离。

**Market（社区）**
浏览已发布公开资产的跨类型社区工作面。某种资产是否已支持 Fork 或 Reference，属于实现能力矩阵，不改变 Market 的定义。
_Avoid_: 把资产模块称为公共库，或把 Market 当成用户私有资产目录。

## 理解产物与方法资产

**Project Profile（项目画像）**
针对一个 Codeset 生成的可阅读项目解读，回答“这是什么项目、如何组成”。它是 Codeset 内部产物，不是 Paradigm 或普通 Space Document。

**Document summary（文档摘要）**
一份 Document 的 AI 生成简短概要，用于列表、选源和预览中快速判断内容。正文首段截断只是摘要尚未生成时的呈现兜底，不是 Document summary 本身。

**Lexicon（术语册）**
从 Codeset 源码事实中蒸馏的概念与术语集。Lexicon 是字典形态的产物，可作为 Paradigm 的证据层，但不是 Paradigm 本身。

**Paradigm（范式）**
对一类资产“按什么章法构成、适用边界是什么”的可版本化方法论资产。范式与被它解释或指导的资产通过多对多双链关联；它是指导性参照，不是生成结果的强制门禁。
_Avoid_: 把 Lexicon、一段 prompt 或可执行 Skill 当成 Paradigm。
_ADR_: [`0033-paradigm-bilink-model.md`](backend/docs/adr/0033-paradigm-bilink-model.md)。

**Paradigm extraction（范式抽取）**
从一个或多个资产的证据中产生 Paradigm 的过程。对 Codeset，决策模型要求先形成可追溯的逆向设计态，再提炼可迁移章法；直接从成品生成无证据“读后感”不属于合格抽取。旧文档中的 `Distillation` 只能作历史名称理解。

**Reverse-engineered Design State（逆向设计态）**
从成品资产回溯出的、可阅读且可追溯证据的设计中间产物，是“成品 → 逆向设计态 → Paradigm”链路的证据层。它本身可以成为 Codeset Space 内的一等 Document，不是只供管线使用的临时 JSON。

**Skill（技能）**
Agent 如何执行一项能力的可执行配方，可包含 prompt、steps、allowed tools 与 execution mode。Skill 可读取 Paradigm 作为方法论，两者不同层。

**Engine Skill（引擎技能）**
教 Agent 如何机械地操作某一绘图引擎的 Skill，包括语法、布局、样式与能力边界。它是平台执行知识，与回答“画什么、什么风格”的 diagram Paradigm 正交。当前实现以 `Skill.target_type=draw` 和 engine config 识别。

**Code Annotation（代码批注）**
锚定到某一 Codeset 源文件行区间的 Markdown 批注。它不修改源码，也不是 Studio Canvas annotation 或 Cody Message。
_ADR_: [`0029-code-annotation-first-class-object.md`](backend/docs/adr/0029-code-annotation-first-class-object.md)。

## Agent 与对话语言

**Cody**
跨工作面的全局 AI Agent canonical 名。Cody 可以以伴随面板或页面侧边栏呈现，但不因呈现形式变成多个独立 Agent。
_Avoid_: Advisor、Assistant、“另一个 QA 系统”（历史代码标识符除外）。

**Composer（对话输入器）**
聊天工作面共用的输入能力，负责文本、结构化 `@` 引用、`/` 命令与键盘交互。它不是 Studio Canvas 或 Markdown 编辑器内核。

**`@` 引用（Reference）**
把已有领域资源以结构化 `{kind, id, label}` 附件挂入一轮对话。它是“引用名词资源”，不是执行能力。

**`/` 命令（Command）**
为当前对话轮次选择一个能力或 UI 控制动作。领域能力应复用 Skill；不另造与 Skill 平行的命令注册系统。

## 资产生命周期动作

**Visibility unit（可见性单位）**
拥有自己 `{owner, visibility}` 的顶层可发布资产，例如 Codeset、独立 Document、独立 Diagram、Paradigm 与 Skill。Codeset Space 内的普通文件继承 Codeset 可见性，不自行成为可见性单位，除非它被显式提升为独立资产。

**Publish / Unpublish（发布 / 下架）**
Publish 使资产的公开版本可在 Market 被浏览；对版本化资产，发布指向一份冻结 Revision，后续草稿编辑不应泄露到已发布版。Unpublish 撤回该公开面。

**Export to Space（归入 Codeset）**
把独立 Document/Diagram 归入某个 Codeset Space 的动作。历史后端操作名 `PublishDraftToSpace` 是兼容名；该动作与公开到 Market 无关。
_Avoid_: 用 Publish 同时指称“公开资产”和“归入 Codeset”。

**Fork（复刻）**
从可访问的公开快照创建一份新的自有副本；新副本可独立演进，并保留可追溯的来源。

**Reference（借用指针）**
保留对上游公开资产或其发布版的关联，不创建完整副本。其可用性和生命周期必须由具体资产契约明确。

## 跨边界不变式

- Codeset 是产品词，`Project` 是当前主要后端实现名；新产品文案使用 Codeset。
- Studio 负责创作，资产模块负责我的资产，Market 负责公共浏览；三者不相互代替。
- Space 属于 Codeset；Bucket 是用户级草稿逻辑边界；两者不是同一棵树的两个名字。
- Draft 只能表示工作状态或历史 API 命名，不是 Document/Diagram 之外的持久化实体。
- Publish 与 Export to Space 是两个不同动作。
- Paradigm 是方法论参照，Skill 是可执行配方，Project Profile 是项目解读产物，Lexicon 是术语产物。
- 可见性与协作权限分层：`private/public` 表示资产可见性，协作者或项目成员权限属于 ACL/成员关系，不应扩展为第三种可见性。
- 领域定义不等于功能已落地；能力结论必须附当前源码、契约或运行证据。

## 历史实现映射

- `DocumentTemplate` / `DiagramTemplate` 独立产品实体已被 ADR 0033 的统一 Paradigm 模型取代。当前源码、迁移或兼容测试中的相关类型是收缩中的历史实现，不得用来重新引入并列领域概念。
- `Draft`、`Workbench`、`Advisor` 等历史 API/代码标识可为兼容保留，新产品文案和新领域定义分别使用草稿态资产、Studio 与 Cody。
