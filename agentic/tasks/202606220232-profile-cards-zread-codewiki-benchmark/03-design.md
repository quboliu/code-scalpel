# 03 目标规格与 gap 分析 —— profile-cards 对标并超越 zread/codewiki

> 本文是"定靶子"产物，作为下一阶段实施任务的设计输入。
> 标杆直抓被挡（zread 403 / codewiki SPA），结构事实由 WebSearch 多源佐证（见文末来源）。

## 一、标杆拆解：zread / DeepWiki / Google Code Wiki 是同一范式

三者（外加 codewiki.ai 等）本质是同一类"AI code wiki"，共享一套结构模板：

1. **多页可导航 wiki**，不是一份扁平长文。带**层级 TOC / 右侧目录**，高层↔细节可钻取。
2. **标准 section 骨架**（DeepWiki 模板最典型）：
   - Project Overview（做什么、技术栈、入口）
   - Architecture Overview（整体架构 + **架构图**）
   - Module/Workflow Overview（核心模块 / 核心流程 + **流程图**）
   - Deep Dive（重点子系统的实现细节）
   - Boundary/Interfaces（API 端点、外部集成）
   - Database Overview（schema、表、关系）
3. **图是一等公民**：架构图 / 类图 / 时序图 / 依赖图 / 流程图，统一用 **Mermaid** 自动生成。
   - Google Code Wiki 明说："automatically generates always-current **architecture, class, and sequence diagrams**"。
   - DeepWiki：用 Mermaid 画 module boundary / data flow / dependency。
   - zread：偏初学者引导，**强流程图与关系图**，中文原生优化。
4. **超链接到精确文件/代码段**：每个论断可点回 exact file / 代码片段。
5. **嵌入真实代码片段 / 文件引用**。
6. **每页集成对话式 Q&A**（我们已有 Agent QA loop，对等）。
7. **随 commit 重生成、永不漂移**（我们已有 analysisVersion 重生成机制，对等）。

## 二、目标规格：顶级 profile 应长什么样

一份"门面级" profile-card 的目标结构（每节标注**该用哪样武器**）：

| # | Section | 内容 | 武器 |
| --- | --- | --- | --- |
| 1 | **项目概览** | 一句话定位、技术栈、规模、入口点 | 图谱(规模/入口) + 检索(README/main) |
| 2 | **架构总览** | 系统分层、核心子系统、**架构图** | **图谱 → 出图(C)**：包/模块拓扑直接转 Mermaid |
| 3 | **模块地图** | 各核心模块职责 + **包依赖图** | **图谱 GetPackageGraph → 依赖图(C)** |
| 4 | **关键流程** | 2-4 条核心流程的**时序/流程图** + 文字 | 图谱调用链 + 检索源码 → **时序图(C)** |
| 5 | **深入剖析** | 重点子系统：设计意图 + **真实代码片段 + file:line 链接** | **检索(B)** 主力 |
| 6 | **接口与边界** | 对外 API / 外部依赖 / 集成点 | 图谱 + 检索 |
| 7 | **数据/状态模型** | 关键数据结构与关系（如适用）| 图谱 + 检索 |
| 8 | **质量画像** | 耦合/复杂度热点（我们独有的硬数据）| **图谱(A) 独家** |
| — | **导航** | 层级 TOC + 章节锚点 + 文件深链 | 前端（已有大纲树，需升级深链）|

## 三、现状 → 目标 gap 矩阵

| 维度 | 标杆水平 | 我们现状 | gap | 主因 |
| --- | --- | --- | --- | --- |
| **结构（逻辑性）** | 多章节、有骨架、可钻取 | 单轮一锅烩 md | 大 | 单次 completion，无分章规划 |
| **代码 grounding（理解性）** | 链接精确文件/代码段、嵌片段 | 没读过源码、无 file:line | **最大** | 武器 B 未接 |
| **图（可读性）** | 架构/时序/依赖图遍地 | 几乎纯文字 | **最大** | 武器 C 未接 |
| **结构准确性** | LLM 读代码**推断**结构（会错/会幻觉）| 有图谱但只用聚合 | 我方反超点 | 武器 A 用得浅 |
| **导航** | 层级 TOC + 深链 | 有大纲树、无文件深链 | 中 | 前端深链未做 |
| **Q&A / 重生成** | 有 | 有 | 持平 | — |

## 四、我方差异化打法：怎么"大大超越"

标杆的命门：它们**靠 LLM 阅读推断结构**，架构图/依赖图是"LLM 觉得长这样"——**会幻觉、会漏、会过时**。我们的反超基于三点：

1. **图谱即真相（逻辑性 + 准确性碾压）**：架构图 / 包依赖图 / 调用时序，**直接由 Neo4j 确定性图谱数据生成 Mermaid**，不是 LLM 画的示意图。"基于真实图谱，非拍脑袋"是我们最硬的卖点。
2. **读真实代码（理解性 + 丰富度碾压）**：每个 Deep Dive 章节生成前先 `hybrid_retrieve` 拉代表性源码进上下文，论断带 `file:line` 深链——和标杆对等甚至更准（我们检索有图邻居扩展）。
3. **渲染全家桶（可读性碾压）**：不止 Mermaid——d2/plantuml/graphviz 都能用，且我们本来就有**地图/图谱可视化画布**，profile 可嵌入比纯 Mermaid 更强的交互图。
4. **中文原生**：zread 的中文优化是它对 DeepWiki 的优势，而这是我们的母语主场。

> 一句话打法：**用图谱保证"结构对"，用代码检索保证"细节实"，用渲染保证"看得懂"，用分章 agentic 保证"逻辑顺"。**

## 五、实施切片建议（供下一阶段任务拆解，AFK 垂直切片）

按"单条切片即可独立交付价值 + 可 live 验收"排序：

- **切片 1（最高 ROI·武器 C）**：图谱 → 架构图/依赖图。把 `GetPackageGraph` 等图谱数据**确定性转 Mermaid**，注入 profile（架构总览 + 模块地图两节先有图）。不依赖 LLM 画图，最稳、最快见效。
- **切片 2（武器 B）**：Deep Dive 章节接 `hybrid_retrieve`，写作前拉源码片段 + 产出 `file:line` 深链。
- **切片 3（骨架·逻辑性）**：单轮 completion → **分章节生成**（规划器定 section → 每节按需取证 → 汇编）。把 1/2 的能力按章节编排起来。
- **切片 4（流程图·武器 A+C）**：图谱调用链 + 检索 → 关键流程**时序图**。
- **切片 5（前端导航）**：大纲树升级为带**文件深链**的层级 TOC。
- **收口**：选 3-5 个代表项目（go/ts/py 各一）live 生成 + 截图，与 zread/codewiki 同项目逐维度对比验收。

## 六、需决策点（进入实施前确认）

1. **形态**：保持"单文档 + 章节锚点"，还是真的拆成**多页 wiki**（更贴标杆，但前端改动大）？
2. **图的生成路线**：架构/依赖图走"**图谱确定性转 Mermaid**"（推荐，准）还是"喂图谱数据让 LLM 画"（省事，会错）？
3. **切片顺序**：是否按上面 1→5，还是先做骨架（切片 3）再填能力？
4. **范围**：先把 profile 做强，还是顺带统一到 diagram-set / Space 的产物体系？

## 来源（标杆结构佐证）

- Google Developers Blog：Introducing Code Wiki
- Analytics Vidhya / InfoQ：Google Code Wiki（架构/类/时序图自动生成、随 commit 重生成）
- DeepWiki（Cognition AI）结构模板、Mermaid 集成（codersera / brightcoding / medium 多源）
- zread.ai（智谱 GLM-4.5）：右侧 TOC、文件树导航、强流程图、中文优化、AI Q&A、读源码（aibase / moge / aitoolnet）
