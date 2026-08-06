---
status: accepted
date: 2026-06-02
---

# 图范式（Diagram Paradigm）与引擎 Skill

承接 ADR 0011（写作范式）。把「范式 = 对作品的提炼方法论」从文档扩展到图，但图有自己独特处，经 /grill-with-docs 六轮（Q1–Q6）定案。

## 决策

### 一、图范式（Diagram Paradigm）—— engine-bound 的画图方法论

1. **本质：教 Agent「在某个引擎下，怎么画好某一类逻辑图」**。与「引擎 skill（教怎么用引擎）」正交（见下）。内容两部分：
   - **画到什么程度**（**在本引擎能力下**的抽象层级 / 范围 / 取舍——**不是引擎无关的**，抽象层级本身被引擎表达力框定）；
   - **该引擎的配色风格 + 结构/布局风格**（风格**选择**，非语法）。
2. **engine-bound 是硬维度（Q2）**：没有引擎特化的图范式无意义，**跟随引擎走**。范式里的术语、表述、能力边界全部锚定在特定引擎之下。
3. **扁平结构（Q3-A）**：一个图范式 = 1 个引擎（必填）+ 自包含内容。跨引擎复用同一「画法」靠 **fork**（fork 到新引擎时重新锚定 + 按新引擎能力校准边界），不引入「族 + 变体」层。
4. **防漂移（anti-drift）是内在职责**：图范式声明绑定引擎 X + 依赖/不得逾越的能力边界；**一旦逾越引擎能力（漂移）即失效无意义**。
5. **模型（Q4）**：新建并行实体 `DiagramTemplate`（**不复用 `DocumentTemplate` 表**——图有 engine + 视觉维度，与文档行文方法论正交，共表会双向稀释，重蹈「Skill≠模板」覆辙）。借鉴写作范式的「形」：`engine`（必填）+ `owner_id` + `visibility` + 版本化（每版 `body_markdown` 真源 + 可选 `paradigm_json` 逃生窗 + `schema_version` 加法演进）。`body_markdown` 固定分节：① 画到什么程度（本引擎能力下）② 配色风格（本引擎）③ 结构/布局风格（本引擎）④ 绑定引擎 + 能力边界/防漂移声明 ⑤ Agent 元信息。
6. **绑定（Q6）**：`DiagramSet` 可绑某个图范式版本（`bound_diagram_template_version_id`，**引擎须一致**）；漂移/可升级提示同写作范式。
7. **蒸馏（Q5）**：源 = **同引擎**的 1..N 张已有 DiagramSet（选源模态筛该引擎）；**v1 以图源码为输入**（mermaid/graphviz/d2 源码已编码配色 `style fill`/分组 subgraph/方向，文本 LLM 可提炼）；**多模态「看渲染图」校准后置**（默认 DeepSeek 无 vision；平台已有 SVG 渲染管线留作未来输入）；能力边界**引用该引擎的引擎 skill 能力 profile** 来框定（不在蒸馏里重新实测）；蒸馏**只读源、产候选版本、不自动改源图绑定**（与写作范式一致）；可选吃绑定 codeset 的源代码上下文。

### 二、引擎 Skill（Engine Skill）—— 图独有的「怎么用引擎」机械层

- **教 Agent 怎么在某引擎里机械地实现**：连线拐弯、线条/字体粗细、行间距、分组/子图语法 + 该引擎**完整能力与力度 profile**（few-shot 语法范例）。
- **复用产品 `Skill` 系统**（`skills` 表，加 `target_type=draw`/engine 一类），**per 引擎一份，平台 seed**（system 可见性；用户暂只消费，将来再开放 fork）。
- **写作侧无此层**（散文无「引擎」机械）——这是图独有的。

### 三、消费链路（Q6）

Draw agent（drawchat / Draw V3）三料合成：**图范式（画什么 + 风格 + 边界）** + **该引擎的引擎 skill（机械 how-to，按选定引擎自动注入）** + **用户意图** → 生成该引擎图源码。
- 选择：选引擎 + 可选 `@图范式`（引擎须一致，不一致拦截）；引擎 skill 自动注入。
- **引擎 skill 对「裸画图」（不挂图范式）也生效**——选了引擎即帮 agent 画得机械正确；图范式是叠加的「画什么/风格」增量。
- 防漂移落到 system prompt（注入图范式④边界，越界提示而非硬画）。

## 为什么

- **关注点分离**：图范式（画什么/风格/边界，用户资产、蒸馏自图）vs 引擎 skill（怎么用引擎，平台共享机械知识）。每个图范式不必重复教引擎机械。
- **engine-bound + 防漂移**：图的「好」与「可行」被引擎表达力框定；脱离引擎谈画法会漂移失效。故图范式整体活在引擎能力包络内。
- **借鉴写作范式不共表**：复用 owner/visibility/版本/蒸馏/绑定的「形」，但图的 engine + 视觉维度需独立模型。

## 考虑过的替代方案

- **引擎无关的图范式 + 可选引擎骨架**（Q1 初版）：被否——用户定调「没有引擎特化没意义，跟随引擎走」。
- **范式族 + 引擎变体**（Q3-B）：被否——多一层实体/关系；扁平 + fork 更贴「跟随引擎走」、与 DiagramSet/Market fork 同构。
- **把引擎机械用法塞进图范式**：被否——每范式重复教引擎、无法复用；抽成平台引擎 skill。
- **复用 DocumentTemplate 表**：被否——engine + 视觉维度与文档方法论正交。
- **v1 就上多模态看图蒸馏**：被否——默认 LLM 无 vision；源码已够，视觉校准后置。

## 后果（分片，详见对应任务 03 设计）

- **Slice 1 引擎 skill（平台 seed）**：skills 表加 draw/engine target_type + per 引擎 seed 机械/能力 skill + Draw agent 按引擎自动注入（裸画图即受益）。**foundational + 独立有价值**。
- **Slice 2 DiagramTemplate 模型 + 蒸馏**：engine-bound 实体 + 版本/可见性 + 同引擎选源蒸馏 + 图范式管理界面。
- **Slice 3 绑定 + 消费**：DiagramSet↔图范式（引擎一致）+ Draw agent 消费图范式 + `@图范式` + 防漂移。
- **Slice 4 Market + fork**：图范式进 Market + fork（跨引擎重锚）。
- P 级（动 schema：新 DiagramTemplate 表 + DiagramSet 绑定列 + skill target_type）。
