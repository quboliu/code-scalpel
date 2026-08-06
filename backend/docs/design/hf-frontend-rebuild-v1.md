# HF 新前端 v1 设计契约

本文记录 Code Scalpel 新前端从零重做的 v1 契约。它只约束信息架构、范围、设计语言和验收边界；具体实现文件随前端仓库落地。

## 设计原则

- 借 HuggingFace 的视觉语言、信息密度、组件节奏与交互质感；不照搬 HF 的 models / datasets / spaces 业务骨架。
- 新前端产品语言只使用 Code Scalpel canonical 词：Codeset、Document、Diagram、Skill、Market、Studio、Space、Task、Routine、Cody、Composer。
- 旧前端只作为功能覆盖证据，不复用 UI、布局、交互和视觉实现。
- 可复用旧前端的数据层、类型、React Query 模式和重型编辑器/渲染库；视图层、信息架构、页面组件和交互重新设计。
- 功能范围真源为：后端实际路由 ∩ 旧前端实际渲染页面 ∩ 本 v1 范围。旧 `api.ts` 类型面不能单独构成 v1 功能要求。

## 一级导航

- `Codesets`
- `Documents`
- `Diagrams`
- `Skills`
- `Market`
- `Studio`
- `Tasks`

用户菜单承载低频设置：Agent runtime configuration、Memory、Hooks、Tools / Provider routes。`Workbench` 与 `Tack` 不作为新前端产品词、路由入口或页面标题出现；`Workbench` 只允许作为 legacy alias / 历史代码命名。

首页采用 HF 式搜索入口 + 真实内容 feed：最近 Codesets、我的资产、Market public 资产和近期 Runs / Artifacts。首页不是营销落地页。

## v1 负向范围

- 不做任何图谱可视化。延期范围包括 MapLibre map、UA cards、node-link canvas、force graph、世界坐标、路网和依赖 Graph View Variant 布局产物的可视化。
- 不把 `/workbench` 作为产品入口；旧 `/workbench*` 只允许兼容重定向到 `/studio`。
- 不做 `/workbench/code`；旧页面是占位，首版删除或延期。
- 不做独立 `/codesets/[id]/upload` 页面；上传在 Codeset 创建流或 Overview 内联。
- 不承诺 Git URL 导入可分析链路。后端可存 `source_url`，但 worker 当前只从 S3 `source.zip` 拉取源码；v1 创建 UI 只暴露 ZIP 上传。
- 不做 Market 里的完整 Fork / Reference 借用 workflow。v1 Market 是只读社区资产画廊 + 详情预览。
- 不做统一 ranked 全局搜索索引。搜索是分区过滤或 fan-out 分组展示。

## Codeset 信息架构

Codeset 顶层能力：

- `Overview`：项目元信息、上传 / 重跑入口、最近 Jobs、Runs、Artifacts 摘要。
- `Files`：文件树、文件内容、文件级事实、符号定位、引用/调用入口。
- `Space`：Codeset 文件空间，负责查看、上传、删除、Lexicon 与 Cody 项目上下文；内容编辑跳入 Studio 的项目空间上下文。
- `Graph Intelligence`：只含 Explorer、Catalog、Query、Insights。
- `Analysis`：包、依赖、调用链、影响面、复杂度、死代码、耦合、并发、快照 diff 等分析面板。
- `QA`：代码库问答 SSE、引用来源、保存为 Skill。
- `Agent`：Codeset agent、会话、步骤、取消、技能运行、Deck。
- `Lexicon`：`GET /projects/:id/lexicon` 驱动的术语/符号册。
- `Profile`：性能 profile 上传、列表、热点匹配。
- `Runs & Artifacts`：可作为 Overview 聚合区或二级入口实现，但必须覆盖生成运行详情、取消/重试、Artifact 内容/报告/下载/反馈/修订/血缘。

`Graph Intelligence` 呈现契约：

- `Explorer`、`Catalog`、`Query(Text2Cypher)`、`Insights` 只能使用表格、树、列表和文本摘要。
- 禁止 node-link 画布、SVG 力导、MapLibre、UA cards 或任何伪装成图谱可视化的替代实现。
- `/codesets/[id]/graph` 不再保留；Codeset 详情统一由 `/codesets/[id]` 承载。
- Graph / Map / Cards 统一作为 Visual 子视图：`/codesets/[id]?tab=visual&visual=graph|map|cards`。

## 资产模块

`Documents`：

- 我的 Document 管理、标签、发布/撤回、fork、Space Markdown 汇聚/提升。
- 写作范式归 Documents 的双视图，不放进 Studio 的普通 Document Canvas 或 Market 主工作流。
- Studio 的 Document Canvas 是创作入口，Documents 是资产管理入口。

`Diagrams`：

- DiagramSet 管理、版本、发布/撤回、fork、Codeset 绑定、Space 图文件汇聚。
- 图范式归 Diagrams 的双视图。
- Studio 的 Diagram Canvas 是创作入口，Diagrams 是资产管理入口。

`Skills`：

- Skill 资产浏览、详情、创建、编辑、复制、运行入口。
- 旧 Tack 的 skills 分组不作为独立产品模块出现。

`Market`：

- v1 只读：`GET /market/assets` 列表 + 详情预览。
- 页面不得出现可点击 Fork / Reference 借用动作，也不得承诺 public 资产可直接进入 Composer `@`。
- Fork 延期的真实原因是覆盖按资产类型不全：Document / Diagram / Diagram Paradigm 已有资源命名空间内的 fork，Codeset 与 Skill 无 fork 端点；且所有 fork 都不在 `/market` 命名空间下，`/market` 只有 `GET /assets`。
- Reference 借用延期的真实原因是缺少 Market public 资产指针借用通路，以及 public-to-Composer `@` 候选通路；这不等于系统没有结构化 `Reference` 机制。
- v1 CTA 只能是查看详情、复制链接、打开已拥有副本；不能暗示完整社区复用工作流。

## 搜索契约

- 顶栏搜索是 HF 式入口，但 v1 不提供统一 ranked index。
- Codesets / Documents / Diagrams / Market 使用各自服务端 `q` 参数。
- Skills 后端 `/scripts` 无 `q` 参数；v1 对 Skills 采用客户端过滤或纯列表降级。
- 首页 fan-out 结果按组展示，不跨组排序。若延迟或语义不稳定，则降级为跳转到对应资产列表并带 query。

## 设置归属

旧 `/tack/*` 能力拆入 Settings：

- `Settings / Agent`：generation、embedding、provider bindings、tool routes、feature flags、token config。
- `Settings / Memory`：全局 Memory 查询、升格、删除。
- `Settings / Hooks`：Hook 查询、启停、编辑。
- `Settings / Tools`：Tool 目录与调用统计。

Routine 归 `Tasks`，不是 Settings。

## 验收约束

- v1 全站视觉密度、卡片、过滤栏、页头、tab、按钮和搜索入口必须对齐 `docs/hf-design-system.md`。
- 新前端不得出现 `Workbench` / `Tack` 作为用户可见模块名。
- Codeset 创建 UI 不出现 Git URL 输入。
- Market 页不得显示 Fork / Reference 借用操作。
- Composer `@` v1 候选只来自自有资产，不请求 `/market` 或 public-only 端点作为候选源。
- Graph Intelligence 页面不得渲染 node-link / map / cards 可视化。
- 每个一级导航和 Codeset 顶层能力必须在实现前绑定到后端路由和旧前端实际页面证据；无证据项进入 Phase 2。

## ADR 判断

本次不新建 ADR。上述前端 IA 与 v1 范围在绿地新前端中可逆，不满足 hard-to-reverse。后续若新增统一后端搜索索引、Market Fork / Reference 通路，或收敛统一资产模型，则需要 ADR。
