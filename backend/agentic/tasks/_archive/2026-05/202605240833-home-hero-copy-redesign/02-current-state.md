# 02 - 现状分析

- Task ID：202605240833-home-hero-copy-redesign
- 日期：2026-05-24

## 一、现状文案完整清单

### Hero 核心三段（用户点名"太蠢"）

| key | zh | en |
|---|---|---|
| `home.kicker` | 语义代码智能 | Semantic code intelligence |
| `home.heroTitle` | 看清一个代码库真正如何运转。 | See how a codebase really works. |
| `home.description` | Code Scalpel 把包、文件、函数与调用路径映射到同一份工作模型里，让团队能追踪影响、解释架构，并把难读的系统转成可行动的知识。 | Code Scalpel maps packages, files, functions, and call paths into one working model, so teams can trace impact, explain architecture, and turn hard-to-read systems into actionable knowledge. |

### CTA / 导航

| key | zh | en |
|---|---|---|
| `home.primaryCta` | 登录工作区 | Sign in to workspace |
| `home.secondaryCta` | 浏览代码集 | Browse codesets |
| `home.openWorkspace` | 打开工作区 | Open workspace |
| `home.signIn` | 登录 | Sign In |

### Stats（3 列）

| key | zh | en |
|---|---|---|
| `home.stat.languages` | 语言 | Languages |
| `home.stat.graph` | 图存储 | Graph store |
| `home.stat.storage` | 存储 | Storage |

### 模块区（也有"蠢"嫌疑）

| key | zh | en |
|---|---|---|
| `home.modulesTitle` | 从合适的工作台开始 | Start from the right surface |
| `home.modulesDesc` | 每个模块都是同一语义平台上的聚焦入口。 | Each module is a focused entry into the same semantic platform. |

### Module 4 张卡

| key | zh | en |
|---|---|---|
| `home.module.codesets.title` | 代码 | Code |
| `home.module.codesets.desc` | 上传仓库、运行多语言 Worker，并管理图谱生成任务。 | Upload repositories, run language workers, and manage graph generation jobs. |
| `home.module.graph.title` | 图表 | Diagrams |
| `home.module.graph.desc` | 沉淀架构图和可复用的视觉知识资产。 | Curate architecture diagrams and reusable visual knowledge from analysis output. |
| `home.module.tack.title` | Tack | Tack |
| `home.module.tack.desc` | 配置用于代码分析 Agent 的技能、工具、记忆和模型路由。 | Configure skills, tools, memory, and provider routing for code-analysis agents. |
| `home.module.workbench.title` | 工作台 | Workbench |
| `home.module.workbench.desc` | 在统一工作台里生成图、文、代码三类产物。 | Draft diagrams, docs, and code in one unified workspace. |

### Flow（3 行小图标说明）

| key | zh | en |
|---|---|---|
| `home.flow.worker` | 多语言 Worker 将源码压缩包转成统一 IR。 | Polyglot workers convert source archives into a shared IR. |
| `home.flow.graph` | Neo4j 让调用路径、包、文件和关系可查询。 | Neo4j keeps call paths, packages, files, and relationships queryable. |
| `home.flow.agent` | Agent 复用图谱证据回答问题并生成产物。 | Agents reuse graph evidence to answer questions and ship deliverables. |

## 二、问题诊断（hero 三段为重点）

### `home.heroTitle` 的"蠢"在哪

- "看清"是无聊的动词，任何"代码分析"工具都能这么说
- "真正"是 filler word，删掉信息量无变化
- 句号收尾平淡，不引发好奇
- 与同类（Sourcegraph "Code intelligence for the AI age"、Linear "Built for the way software gets shipped"）相比，差异化为零

### `home.description` 的"蠢"在哪

- 70+ 字一句长从句，无停顿
- 列举 4 个名词（包/文件/函数/调用路径）= 卖"我们做了什么"而不是"你能拿到什么"
- "工作模型" / "可行动的知识" 是直译行话，中文母语者读不顺
- "把 X 转成 Y" 是 marketing 套路，没有具体场景
- 三段动词「追踪 / 解释 / 转成」并列，但没说清三个具体痛点

### `home.kicker` 的轻量问题

- "语义代码智能" 是技术行话；"智能" 二字在当前 AI 产品语境里贬值严重
- 但 kicker 一般有点行话也无伤大雅，可改可不改

## 三、横向对照（同类产品 hero 文案）

| 产品 | hero title | description |
|---|---|---|
| Sourcegraph | Code intelligence for the AI age | Get more done with the most comprehensive code intelligence platform |
| Linear | Linear is a purpose-built tool for planning and building products | Meet the system for modern software development. Streamline issues, projects, and product roadmaps. |
| Vercel | Develop. Preview. Ship. | Vercel's Frontend Cloud gives developers the frameworks, workflows, and infrastructure to build a faster, more personalized web. |
| Cursor | The AI Code Editor | Built to make you extraordinarily productive, Cursor is the best way to code with AI. |
| Notion | Write, plan, share. With AI at your side. | One tool for your whole company. Free for teams to try. |

**学到的模式**：

- title 极短（3-7 个词，常有节奏感或反问）
- description 1-2 句、~20 词，**说"你得到什么"或"对你的痛点"**，不说"我们做了什么"
- 拒绝堆名词

## 四、可保留的部分

- 排版骨架（kicker pill + h1 + p + CTA + 3-col stats + 右侧预览框）
- 颜色（`bg-[#fbfbf8]`、amber kicker、teal/sky/amber accent）
- CTA 文案（"登录工作区"和"浏览代码集"够直白，OK）
- Stats 标签（"语言/图存储/存储" 是技术 fact，无需重写）

## 五、必改的部分

- heroTitle 中英
- description 中英
- kicker 中英（可选 polishing）
- modulesTitle / modulesDesc 中英（同等问题）
