---
status: accepted
date: 2026-06-03
---

# 对话 Composer 的 `@` 引用与 `/` 命令机制

受 SiYuan 笔记的 `/` 面板启发，把「在对话框里用 `@` 引资源、用 `/` 调能力」统一成全站所有聊天 composer 的一等能力。经 /grill-with-docs 十一轮（Q1–Q11）定案。

承接 ADR 0011（写作范式）、0013（资产 owner/visibility/fork）、0014（图范式 + 引擎 skill）。不是新发明——`@` 在本仓库已有半成品（doc 的「Context attachment」概念 + draw 的 `MentionInput` 裸 token），本 ADR 是**统一、泛化并补上 `/`**。

## 背景

现状散落、互相漂移：
- `components/advisor/chat-input.tsx`（Cody 用，纯 textarea，无 @/）；
- `workbench/draw/components/chat/MentionInput.tsx`（唯一有 `@`，插入裸文本 token `@diagram:UUID`）；
- `doc-workbench/DocAiRail.tsx`（纯 textarea）+ `DocContextTray`（doc 的 Context attachment 托盘）；
- code-agent composer 几乎未建。

SiYuan 的 `/` 本质是**文档编辑器**的区块插入面板；而我们要做的全部是**喂 LLM agent 的聊天 composer**——两类表面根本不同，本 ADR 只取其交互形，不照搬其"插区块"语义。

## 决策

### 一、语义正交（Q1）

- **`@` = 引用资源（名词）**：把已有一等实体挂进本轮对话上下文。即 doc「Context attachment」的跨 composer 泛化。
- **`/` = 调用能力（动词）**：配置 / 触发本轮 agent 行为。
- 两者正交，不混用（拒绝 SiYuan 式「一个符号既引资源又调功能」——会与已落定的 `@` canonical 含义冲突，且制造歧义）。符合 Slack/Linear/Notion/Cursor/Claude Code 的通用约定。

### 二、范围：仅聊天 composer（Q2）

覆盖 Cody / draw `AIChat` / doc `DocAiRail` / code-agent 等**所有对话框**。**不含** `/workbench/doc` 的 Plate markdown 文档编辑器——那是另一项独立编辑器工程（SiYuan 式区块面板），后续按需另立 ADR。

### 三、架构：单一共享 Composer + 注入式注册表（Q3）

- 抽出**一个共享 `Composer` 组件**，拥有全部通用机制：`@`/`/` 触发探测、候选浮层、键盘导航、chip/token 渲染、防抖搜索。
- 组件**不写死菜单**；每个表面注入自己的**能力注册表**（`@` 可引用源 kind + `/` 可用命令）。**Cody 例外见 §三-bis**。
- 从 draw `MentionInput` 泛化而来（它有最成熟的 `@` 肌肉），落地后各表面共用，杀掉三四份重复输入实现。

### 三-bis、Cody 的 registry：稳定全集，不按路由切（2026-06-03 修订，推翻初稿"页面感知注册表"）

初稿设想 Cody「按当前页面切注册表」（draw 页给 draw 那套、doc 页给 doc 那套）。**实施前讨论推翻**，因为对**全局总 agent** 而言这是错的默认。关键区分：

- **页面感知「上下文」（加法，采纳）** vs **页面「限制注册表」（减法，否决）**。
- draw/doc/code 的 composer **嵌在某个工具里**（你正在用该工具，钉死那套天经地义）；**Cody 不属于任何工具**，是悬浮于所有页之上的**那一个**助手，工具集必须**稳定一致**。
- 按路由切注册表会 **(1) 藏能力**（在 doc 页就 `@` 不到图、调不到 code skill，而全局 agent 恰恰该让你引用/调用你拥有的任何东西）；**(2) 不可预测**（同样敲 `/`，菜单随你没在想的路由而变）；**(3) 毁掉 Cody 单一身份**；**(4) 维护脆弱**（路由→registry 映射）。

**决策**：
1. **Cody 用一套稳定、完整的 registry**——全部 owner-scoped `@` kind（codeset/文档/图集/写作范式/图范式）+ 通用 `/` 命令集（所有 Cody 可用 skill）。**不按路由增删。**
2. **真正的页面感知放在「默认引用」层**：复用既有 `useCodyPageContextStore`（已有 `syncPath` + 每页 `PageContext`），把**当前页主对象自动预挂成可删的默认 `@` 引用**（图页挂该图、doc 页挂该文、codeset 页挂该库；同 code-agent 自动挂 codeset 的做法）。
3. **`/` 列表组织**：全列、按类别（代码/文档/绘图）分组、**当前页相关的排最前**（排序优先，**不隐藏**其余）。

如此 Cody 更强（任何资源可引、任何 skill 可调）、更可预测（菜单恒定）、更省事（无脆弱映射），而"它懂你在看什么"由默认引用 + 排序体现。

### 四、`@` 负载契约：结构化附件 + 分类水合（Q4）

- composer 发出**结构化附件列表 `[{kind, id, label}]`**，与人读文本**解耦**（用户看到漂亮 chip，agent 收到结构化引用）。
- 后端**按 kind 分类水合**：小资源（图源 / 范式正文 / 单篇文档）限额 inline 进 prompt；**大资源（codeset）暴露为检索工具 / 句柄**供 agent 按需查询，**绝不整库 inline**（codeset = 整个仓库，inline 必爆 context）。
- **废弃 draw 现状裸 token `@diagram:UUID`**——迁到结构化契约。

### 五、`@` 候选恒为 owner-scoped + Fork-first（Q11，原则规则）

- `@` **只能引用「你自己拥有的资产」**（private+public ∪ Bucket 草稿）。**非 v1 妥协，是永久原则。**
- 别人的 public 资产**必须先 `Fork` 成自己的，才能 `@`**——`@` 这条路**不走** Market「Reference（借指针）」。
- "浏览全部…"模态后续加的 Market 页，作用是**「Fork 到我的资产」**（fork 完进候选池才可 @），而非直接 @ 借来的指针。
- 如此彻底斩断 composer 内的跨 owner 读权限 + reference 指针生命周期；引用语义稳定——上游改 / 删 / 转私有都不影响你已 fork 的副本。Fork/Reference 双轨仍存在于 Market 浏览层，只是**不延伸进 `@`**。

### 六、`@` 种类（v1，按表面过滤）（Q6）

canonical 五种：**codeset / 文档 / 图集 / 写作范式 / 图范式**（codeset 内的 `符号`/`文件` 复用 draw 已有桩，后补）。
- 纠正命名漂移：用户口中的「文章」= canonical **文档（Document）**；「图画」= **图集（DiagramSet）**；「模板」与「范式」是**同一实体写作范式**，另有独立的**图范式**。
- 可用性**按表面过滤**（doc 不给 `@图范式`，draw 不给 `@写作范式`）——由注册表注入。

### 七、`/` 命令来源：混合（Q5）

- 领域动词复用 **Skill** 系统（`skills` 表，按 `target_type`/engine/可见性上下文过滤——**写一个 skill 即自动上 `/`**）。
- 外加少量**纯 UI/转控内置命令**（`/clear` 清空、`/web` 联网开关、`/fullscreen` 等，非 skill）。
- **不另立与 Skill 并行的命令注册表。**

### 八、`/` 执行语义：arm-the-turn（Q10，flavor B）

与 **Claude Code / Codex 的 slash command 同家族**——`/` 不启动独立机器，而是塑造一次普通的模型对话轮：
- 选中**领域命令不立即发送**：在 composer 落一个常驻**模式 chip** + 用户照常打正文 + 结构化 `@` 槽（命令可声明**必需的 `@` kind**，如 `/蒸馏` 必带 `@文档`），按 **Enter** 才发出**一条普通 agent 对话轮**——后台把该 skill 的 `prompt` 拌进这一轮，回复可继续追问。
- **内置转控命令选中即执行**。
- **flavor B（模式 chip + 正文 + @ 槽）** 而非 flavor A（Claude Code 式「命令 + 内联 args 一次性展开」）——因本项目 `/` 常要配结构化 `@` 资源，chip+槽比把一切塞进内联 args 更清楚，且让 `@`/`/` 天然组合。
- **不是**把 skill 当结构化 run 直接调起：走 `execution_mode`/`steps` 的 **launch 式留作后续按需，非 v1**。

### 九、选择器 UX：两级（Q7）

- **内联浮层**（快路径）：`@`/`/` 触发，键入过滤，按 kind 分组，焦点行带**紧凑预览**（图集缩略图 / 范式一行摘要）。覆盖 90% 选取（SiYuan 截图1 风）。
- **"浏览全部…" 逃生口** → 唤出**复用的选源模态**（左主从列表 + 搜索/标签/排序，右全预览），做深度搜索/预览（SiYuan 截图2 风）。复用 doc 已有的「源文章选择器（选源模态 / Source picker）」模式。

### 十、chip 显示：托盘模式（Q8）

- 正文保留**真 `<textarea>`**（CJK IME 鲁棒——`contenteditable` + 中文组合输入 + mention chip 是著名 bug 温床）。
- `@` 引用落为**可删 chip 放托盘**（复用 doc `DocContextTray`）；`/` 命令选中即执行或设成**模式 chip**，均不进正文 token。
- 内联 contenteditable chip 留作后续按需升级。

### 十一、切片顺序（Q9）

**draw → doc → Cody → code-agent**，每片整条纵切（前端 chip → 结构化负载 → 后端分类 resolver → agent 消费）跑通再下一片：
1. **draw**：从 `MentionInput` 抽出共享 `Composer`，迁 token→结构化+托盘，加 draw skill 的 `/`。最有肌肉、最封闭的 agent loop。
2. **doc**：复用结构化 `Plan` + `DocContextTray`，采纳成本最低。
3. **Cody**：机制已经过 battle-test，按 **§三-bis** 落地——**稳定全集 registry + 页面感知默认引用**（非按路由切注册表）。
4. **code-agent**：composer 补齐。

## 为什么

- **统一杀漂移**：一个 `Composer` + 注入注册表，取代三四份重复输入；新表面接注册表即可。
- **结构化负载是唯一撑得住 codeset 规模的契约**：codeset = 整库，只能走检索句柄；解耦人读文本 / agent 负载让 chip 漂亮 + agent 干净。
- **`/` 复用 Skill 而非另起炉灶**：Skill 本就是「agent 怎么跑的可执行配方」，正是 `/`-命令的本体；写 skill 即上 `/`，零前端改动扩能力。
- **arm-the-turn 而非 launch-run（v1）**：一个心智模型「`/` 配料、Enter 发射」，与 `@` 组合干净，且不必把 skill 步骤执行器塞进每个 composer。
- **托盘而非内联 chip**：本项目用户整天打中文，`contenteditable`+IME 是确定的坑；textarea+托盘鲁棒且复用现成 `DocContextTray`。
- **Fork-first 而非 Reference**：`@` 的料永远是你名下、能完全掌控的东西，引用语义稳定，彻底免掉跨 owner 权限 + 指针生命周期复杂度。

## 取舍 / 被拒方案

- **拒绝 SiYuan 式 `@`//混用** → 与已落定 `@` 含义冲突 + 歧义。
- **拒绝把 doc Plate 编辑器纳入** → 独立的大编辑器工程，本期不做。
- **拒绝各 composer 就地各加 @/** → 三四份逻辑必漂移。
- **拒绝全 inline 水合 / 裸 token** → codeset 爆 context / token 丑且每 agent 都要解析能力。
- **拒绝静态每表面命令列表** → 与 Skill 并行两套必漂移。
- **拒绝全集 @ 种类（含 symbol/file/skill）v1** → symbol/file 依赖 codeset 分析结果，成本高，后补。
- **拒绝内联 contenteditable chip（v1）** → CJK IME 坑。
- **拒绝 launch skill run（v1）** → 要把 skill 步骤执行器接进每个 composer，成本高。
- **拒绝 @ 含 Market public 资产 / 借指针引用** → 跨 owner 读权限 + reference 生命周期；改为 Fork-first 永久规则。

## 影响

- 词表：CONTEXT.md 新增「对话 Composer（@ 引用 / 命令）」一簇（`Composer` / `@` 引用 / `/` 命令）。
- 迁移：draw `@diagram:UUID` 裸 token → 结构化附件（切片 1 内完成，注意回归）。
- 后端：新增 `@`-附件**按 kind 分类 resolver**（小资源 inline 限额；codeset 检索工具/句柄）。
- 复用：doc `DocContextTray`（托盘）、选源模态（浏览全部）、Skill 系统（`/` 来源）、ADR 0013 fork（Fork-first）。
