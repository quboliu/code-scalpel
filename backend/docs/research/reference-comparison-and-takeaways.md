# 参考项目对比：CodeGraph × Understand-Anything × Code Scalpel

> 调研日期：2026-05-25
> 调研者：code-scalpel 团队
> 语言：新加坡中文
> 关联报告：
> - `docs/research/reference-codegraph-research.md`
> - `docs/research/reference-understand-anything-research.md`
>
> **本次对比的口径**：把 CodeGraph（下文简称 **CG**）、Understand-Anything（下文简称 **UA**）和 Code Scalpel（下文简称 **CS**）**作为三个独立产品**放在同一张桌子上比较，分析三者的设计取舍、产品形态差异，并挑出 CS 可以借鉴的产品级工程资产。
>
> **明确排除范围**：本报告**不**比较 dev-time 工具链（如 sync-agentic）。sync-agentic 只是我们造 CS 这个产品时使用的辅助工具，不属于 CS 产品的一部分，跟 CG / UA 作为产品本身没有可比性。

---

## 0. 一句话总结

| 项目 | 形态 | 一句话 |
|---|---|---|
| **CodeGraph** | 单人本地 CLI + MCP server | 静态 tree-sitter → SQLite 知识图谱，作为 MCP 暴露给编码 agent 使用，**让 agent 少 Read/Grep** |
| **Understand-Anything** | 单人本地 Claude Code plugin + Web 仪表盘 | 静态 + LLM 混合 pipeline → JSON 知识图谱 + ReactFlow 仪表盘，**让人 + agent 都看懂陌生项目** |
| **Code Scalpel** | 团队 SaaS 多模块工作台 | 上传代码 → Go/Java/Rust Worker 分析 → Neo4j 图谱；外加 Space 协同 markdown、6 引擎统一作图、Skills 平台、任务编排、生成任务，**让团队在一个站点里读代码、做图、写文档、跑 agent** |

**核心判断**：三者不在同一物种里。CG 是 agent 的副驾驶辅助工具，UA 是单人理解工具 + 可视化仪表盘，CS 是团队级工程协作平台。CG / UA 都是给一个开发者用的工具；CS 是给一个团队用的服务端产品。三者的对比意义**不在产品形态对标**，而在**模块级设计借鉴**：CG / UA 在"代码理解 pipeline"、"知识图谱数据模型"、"agent 输出预算"、"增量更新指纹"这些**模块设计**上比 CS 同类模块成熟很多。

---

## 1. 三方产品定位对比

### 1.1 产品本质

| 维度 | CG | UA | CS |
|---|---|---|---|
| 产品本质 | 给 agent 用的"预构建检索索引" | 给人看的"代码探索仪表盘 + agent 副驾" | 给团队用的"代码 + 文档 + 图表 + 任务"工作台 |
| 物理形态 | CLI 二进制 + MCP server | Claude Code plugin + Vite dev server | 21 个 docker service 组成的 SaaS 栈 |
| 装机门槛 | `curl \| sh` 一行 | `git clone` + `install.sh` | `docker compose up` 起栈，机器要扛得动 |
| 离线可用 | 100% | 100% | 否（必须有 Postgres + Neo4j + Redis + MinIO 一整套） |
| 用户规模 | 单机单用户 | 单机单用户（但 graph 可提交进 git 共享给团队） | 多用户内建（auth / 权限 / 协同 / 任务队列） |
| 商业模型 | 开源 MIT，作者 colby（社区） | 开源 MIT，进 Trendshift 榜单，有 Discord 社区 + funding | 内部产品（quboliu） |

### 1.2 价值主张（自陈）

| | CG | UA | CS |
|---|---|---|---|
| 主语 | "让 agent 少调 Read/Grep" | "新入职面对 200k LOC 代码库不知道从哪开始" | "团队的统一工程协作站" |
| 量化指标 | 7 项目 × 4 runs/arm A/B：~35% 省 cost / ~70% 省 tool call | 无公开 benchmark | 无公开 benchmark |
| 主要场景 | "X 怎么到 Y" / "这个函数谁调" / blast radius | onboarding / 架构理解 / domain 推导 / Karpathy wiki 解析 | 上传 codeset → 出图谱 → 浏览 / 问答 / 文档生成 / 跨模块协作 |
| 边界自我克制 | 不做 LLM summarization / 不做 RAG / 不做 dataflow | 结构层不让 LLM 碰（防漂移） | 无显式克制声明，靠模块边界保证 |

### 1.3 用户操作流程对比

**CG 用户的一次操作**：
```
$ codegraph init               # 第一次：扫描全仓建索引
$ # 在 Claude Code 里问："How does login reach the user DB?"
→ Claude 自动调 codegraph_trace login → user-db  
→ 一次 tool call 拿到完整 call path + body inline
→ 答完
```

**UA 用户的一次操作**：
```
$ git clone <repo>
$ cd <repo> && /understand  # 在 Claude Code 里
→ 7 个 Phase 跑 5-20 分钟产 .understand-anything/knowledge-graph.json  
→ 自动起 dashboard 浏览器  
→ 用户在 React 仪表盘上漫游 / 看 tour / 查 layer
→ 可选 git commit .understand-anything/ 共享给团队
```

**CS 用户的一次操作**：
```
1. Web 登录 http://localhost:3000
2. /codesets/new → 上传 ZIP → 触发 Job
3. Worker 异步分析 → Neo4j 图谱 + Postgres 元数据
4. /codesets/<id>/graph 看图谱
5. /codesets/<id>/space 写 markdown 笔记（队友实时协同）
6. /workbench/draw 描述流程 → 选 mermaid → 出图
7. /skills 触发 architecture_analyst skill → Agent 自动分析
8. /tasks 看所有任务状态
```

**观察**：CG 是 "agent 的工具"，UA 是 "开发者 + agent 的工具"，CS 是 "团队的工作台"。**操作复杂度递增、覆盖面递增、安装重量级递增**。这是三者最根本的差异。

---

## 2. 架构与技术栈对比

### 2.1 后端架构

| 层 | CG | UA | CS |
|---|---|---|---|
| 后端语言 | Node.js（TypeScript） | Node.js + Python（辅助脚本） | **Go**（API + Worker + Generation + MCP）|
| 后端进程 | 1 个 Node 进程（MCP server） | 1 个 Node + LLM 主会话调度 | **多进程**：`cmd/server`（Gin API）+ `cmd/worker`（多语言）+ `cmd/mcp` + Generation Worker + Hocuspocus |
| 多语言执行 | 全 tree-sitter WASM 在 JS 进程内跑 | 全 tree-sitter WASM 在 JS 进程内跑 | **真独立 runtime**：Go / Java / Rust Worker 各有自己的镜像 |
| API 暴露 | MCP（stdio）+ CLI 直调 | MCP（隐式，靠 Claude Code 调） + Vite dev API | RESTful（Gin，`/api/v1/*` 15+ 模块） + MCP（独立 `cmd/mcp/`） |
| 任务调度 | FileWatcher 同步触发 | LLM 主会话顺序触发 | **Postgres job 队列**异步触发 |
| 协同 | 无 | 无 | **Hocuspocus + Yjs 实时协同** |

### 2.2 前端架构

| | CG | UA | CS |
|---|---|---|---|
| 前端 | 无 | React 19 + Vite 6 + TailwindCSS v4 | **Next.js 14 SPA**，单仓覆盖全模块 |
| 图谱可视化 | 无 | ReactFlow 12 + ELK + d3-force 多 layout | Neo4j-backed 自定义可视化（`/codesets/[id]/graph`） |
| 编辑器 | 无 | 无（仅展示） | **三模式 markdown 编辑器**（Live / Split / Read）+ 跨模式大纲联动 |
| 代码查看 | 无 | prism-react-renderer（替代 Monaco） | 内建 |
| 主题 | 无 | "Dark luxury theme: deep blacks + gold/amber accents" | Things 主题（Space）+ 普通 |
| 状态管理 | 无 | Zustand 5 | 项目自定义 |

### 2.3 存储与基础设施

| 服务 | CG | UA | CS |
|---|---|---|---|
| 主存储 | SQLite（`node:sqlite` / better-sqlite3 / wasm 三档 fallback） | JSON 文件（`.understand-anything/*.json`） | **Postgres**（业务/任务/Space 持久化） |
| 图谱专用存储 | SQLite 表 `nodes / edges / files / unresolved_refs` + FTS5 | JSON 文件 | **Neo4j**（专用图数据库，Bolt 7687 / Browser 7474） |
| 全文索引 | FTS5 | Fuse.js（内存） | Postgres FTS + 自建 indexer |
| 向量检索 | 不支持 | 有 hook 但无内置 | **内建 RAG 模块**（`pkg/rag/`，可选启用） |
| 缓存 / 队列 | 无 | 无 | **Redis** |
| 对象存储 | 无 | 无 | **MinIO**（源码 ZIP / 上传文件），可换云 S3 |
| 可观测性 | 无 | 无 | **Prometheus + Grafana** |
| 图渲染 sidecar | 无 | 无 | **PlantUML + D2 + Mermaid** 三个独立容器，Draw V3 统一调度 |

### 2.4 模块层数对比

**CG**：1 个 npm 包，1 个 npm shim + 6 个 platform-specific bundle，1 套 dist。

**UA**：1 个 pnpm 双层 workspace，3 个 sub-package（core / dashboard / homepage），8 个 skill + 9 个 agent prompt。

**CS**：

| 模块 | 入口 | 后端代码 |
|---|---|---|
| Code（Codeset） | `/codesets` | `pkg/api/project/`、`pkg/analyzer/`、`pkg/worker/`、`pkg/graph/` |
| Space | `/codesets/[id]/space` | `pkg/api/space/`、`pkg/api/workspace/`、Hocuspocus |
| Diagrams | `/diagram-sets` `/doc-collections` | `pkg/api/diagramset/`、`pkg/api/doccollection/`、`pkg/diagramsets/` |
| Workbench / Draw V3 | `/workbench/*` | `pkg/api/drawchat/`、`pkg/diagramsets/` |
| Skills & Tack | `/skills` `/tack` | `pkg/api/agent/`、`pkg/agent/` |
| Tasks / Generation | `/tasks` `/generation` | `pkg/api/generation/`、`pkg/generation/`、`pkg/queue/` |
| Profile / Profile Card | `/codesets/[id]/profile` | `pkg/api/profile/`、`pkg/api/profilecard/` |
| Artifact / Advisor | `/artifacts` `/advisor` | `pkg/api/artifact/`、`pkg/api/advisor/` |

CS **一个产品里塞了 8 个相对独立的模块**，每个模块都有自己的 API 前缀、表、UI 页面、Worker 路径。CG / UA **整个产品就只做一件事**。

---

## 3. 代码分析与知识图谱对比

这是三方**最具可比性**的一节 —— 三家都在做"代码 → 知识图谱"，但走了三条不同的路。

### 3.1 抽取层

| 维度 | CG | UA | CS |
|---|---|---|---|
| Parser 技术 | tree-sitter（WASM） | tree-sitter（WASM）+ 非代码 parsers（YAML/JSON/TOML/SQL/GraphQL/Protobuf/Terraform/Makefile/Shell 等） | **Worker 内调用各语言原生 toolchain**（Go AST、Java JavaParser、Rust syn 等，按 `LANGUAGE` env 切换运行时） |
| 支持的语言数 | 19+ | 10（TS/JS/Py/Go/Rust/Java/Ruby/PHP/C/C++/C#） | 3（Go/Java/Rust）+ 通用 IR 层 |
| 抽取是否依赖 LLM | **完全不依赖** | 结构层不依赖、语义层依赖 | Worker 不依赖；Agent 层依赖 |
| 同步触发方式 | FileWatcher 自动（FSEvents/inotify/RDCW）+ 2 秒 debounce | Claude 主会话调用 / post-commit hook | Job 队列异步触发（每次全量） |
| Incremental | 文件级（只重跑改了的文件） | 三档 ChangeLevel + 四档 UpdateDecision | **当前 Worker 每次全量** ❌ |

### 3.2 数据模型

| | CG | UA | CS |
|---|---|---|---|
| 节点类型词表 | **封闭** 22 种（file/module/class/struct/interface/trait/protocol/function/method/property/field/variable/constant/enum/enum_member/type_alias/namespace/parameter/import/export/route/component） | **封闭** 21 种，分 4 组：code(5) + non-code(8) + domain(3) + knowledge(5) | **未封闭**，按 Worker 自由命名（每个语言 worker 可能定义自己的节点类型） |
| 边类型词表 | **封闭** 12 种（contains/calls/imports/exports/extends/implements/references/type_of/returns/instantiates/overrides/decorates） | **封闭** 35 种，分 8 category（Structural/Behavioral/Data flow/Dependencies/Semantic/Infrastructure/Schema-Data/Domain/Knowledge） | **未封闭** ❌ —— 当前没有显式跨 worker / 跨语言统一边类型词表 |
| 词表跨语言统一 | ✅ Java extends / TS extends / Py 继承都统一到 `extends` EdgeKind | ✅ 统一到 21+35 词表 | ❌ —— 这是 P 级技术债 |
| 合成边 / 动态分发 | ✅ `edges.provenance: 'heuristic'` 字段 + 5 个 synthesizer（callback / EventEmitter / React re-render / JSX child / Django ORM） | ❌ 没有显式合成边机制 | ❌ —— Worker 当前只做静态边 |
| Schema validation | SQLite 强 schema + 列约束 | Zod schema（运行时校验） | Postgres + Neo4j 各自强 schema，但跨库 join 模型未文档化 |

### 3.3 持久化与查询

| | CG | UA | CS |
|---|---|---|---|
| 主存储位置 | `.codegraph/codegraph.db`（每仓库一份 SQLite） | `.understand-anything/*.json`（每项目一份 JSON） | **Postgres + Neo4j 服务端集中存** |
| 是否提交进 git | 否（.codegraph/ 默认 gitignore） | **鼓励提交** —— 让队友 clone 即看仪表盘 | 否（数据在服务端） |
| 查询接口 | MCP 10 个工具（search / context / trace / callers / callees / impact / node / explore / files / status） | dashboard 内浏览 + `/understand-chat` skill 用 Fuse.js + 1-hop 扩展 | RESTful API + MCP server + Code Agent 内调 |
| 索引滞后 | ~1 秒（FileWatcher debounce） | 看 Phase 7 SAVE 后即可查 | Job 完成后可查 |

### 3.4 增量更新策略对比

**CG**：FileWatcher 监听 + debounce + 只重跑变化文件。每个文件抽出 nodes/edges 后 upsert 到 SQLite，旧的 entries 按文件 id 删除。

**UA**：三档 ChangeLevel + 四档 UpdateDecision（详见参考报告 §7.5-7.6）：
```
FileFingerprint = { contentHash, functions[], classes[], imports[], exports[] }
ChangeLevel ∈ { NONE, COSMETIC, STRUCTURAL }
UpdateDecision ∈ { SKIP, PARTIAL_UPDATE, ARCHITECTURE_UPDATE, FULL_UPDATE }
```
后果：用户改一个 markdown comment（COSMETIC）→ SKIP，不烧 token；新加一个 class（STRUCTURAL）→ PARTIAL_UPDATE 只重跑 file-analyzer。

**CS**：**当前每次都是 FULL_UPDATE** —— 用户 reupload 同一个仓库的微小修改，Worker 也是从头跑完整 pipeline。这是 CS 的一个明显效率漏洞，UA 的 fingerprint 模型是现成参考。

---

## 4. AI / LLM 集成对比

### 4.1 LLM 介入点

| 阶段 | CG | UA | CS |
|---|---|---|---|
| 代码 → AST | 不用 LLM | 不用 LLM | 不用 LLM（Worker 走原生 toolchain） |
| AST → 节点 + 边 | 不用 LLM | 部分用（结构边脚本，语义补全 LLM） | Worker 不用 LLM |
| 文件 summary / tags | **不生成** | LLM 生成（per file） | Profile Card / Generation Worker 用 LLM 生成 |
| 架构分层 | **不做** | LLM 在脚本 fan-in/out 结果上做 | Architecture Analyst skill（LLM 驱动） |
| 教学路径（Tour） | **不做** | LLM 在 BFS 结果上设计 | 不做 |
| 业务领域推导 | **不做** | `/understand-domain` skill 做 | Profile / Profile Card 做 |
| Q&A / 问答 | 由调用方 agent 做（CG 不掺合） | `/understand-chat` skill（local context + LLM） | Code Agent / RAG 做 |
| 代码生成 | **不做** | **不做** | Code Agent 做 |
| 文档生成 | **不做** | dashboard 内提供（基于已有 graph） | doc_generator skill + Generation Worker |

### 4.2 LLM 哲学差异

- **CG**：极简 —— LLM 不进 pipeline，只在 agent 那一侧消费 MCP 输出。整个 CG 0 token cost / 0 API key。
- **UA**：明确硬分工 —— "结构层不让 LLM 碰，语义层 LLM 全包"。`README.md:271-279` 直白写：
  > Static analysis and LLMs do what each does best. This split is why the graph is reproducible on the structural side while still capturing intent on the semantic side.
- **CS**：分层明确 —— Worker 完全静态，Agent / Generation 层走 LLM。但是**当前 CS 的 Code Agent 缺一条 UA 那种"trust the script's structural extraction, do NOT re-read source files"的硬约束**，可能存在 LLM 重读源码做 grep 的浪费。

### 4.3 RAG / 向量检索

| | CG | UA | CS |
|---|---|---|---|
| 是否内建 | 否（明确不做） | 有 `SemanticSearchEngine` hook 但不算 embedding | **有 `pkg/rag/` 模块**，可选启用 |
| Embedding model | n/a | 由用户外接 | 配置 `DRAW_AI_BASE_URL` 等 |
| 默认行为 | n/a | 默认 Fuse.js 模糊搜索 | RAG 默认未启用，启用后接 OpenAI 兼容服务 |

### 4.4 Agent 集成模式

| | CG | UA | CS |
|---|---|---|---|
| Agent 调用 | 通过 MCP server | Claude Code plugin（直接读 SKILL.md） | **内建 Agent 系统**（`pkg/agent/`）+ MCP server（`cmd/mcp/`，对外） |
| Agent 数量 | 0（CG 不内建 agent，只暴露工具） | 9 个 subagent prompt + 8 个 skill | **7 个产品内置 skill**（architecture_analyst / code_explorer / doc_generator / draw_agent / impact_assessor / onboarding_guide / security_auditor） |
| Skill 编排 | 不涉及 | SKILL.md 7 个 Phase 顺序执行 | Web `/skills` 触发 + Agent 自动选择 |
| Agent 自治度 | 全在调用方（CG 只是工具） | 高（subagent 并发 5 个跑） | 中（按 skill 编排） |

---

## 5. 用户交互与 UI 对比

### 5.1 用户入口

| | CG | UA | CS |
|---|---|---|---|
| 主入口 | 无 UI，所有交互通过 MCP / CLI | Claude Code 的 `/understand` 命令 + 自动起 vite 仪表盘 | Web SPA（http://localhost:3000） |
| 子模块入口 | 10 个 MCP 工具 | 8 个 slash command（`/understand` / `/understand-chat` / `/understand-diff` / `/understand-explain` / `/understand-onboard` / `/understand-domain` / `/understand-knowledge` / `/understand-dashboard`） | 8 个模块 × 各自子页面（详见 §2.4） |
| CLI 入口 | 主入口 | 安装时用一次 | 有 CLI 但只覆盖代码分析主链路（auth / projects / jobs / config），未覆盖 Space/Draw/Skills/Tasks 等 |

### 5.2 可视化

| | CG | UA | CS |
|---|---|---|---|
| 图谱可视化 | 无 | **ReactFlow 12 + ELK（结构图）+ d3-force（知识图）+ dagre（已 deprecated）** | 自建 Neo4j 可视化页面 |
| 容器聚合 | n/a | Louvain community detection（前端再跑一次做容器化） | 自建 |
| 教学路径 | 无 | **Tour（5-15 步 BFS 引导）** + Layer（3-10 个架构层） | Onboarding Guide skill 有类似功能 |
| 多 persona | 无 | **PersonaSelector**：non-technical / junior / experienced 切换 UI 详细度 | 无 |
| 代码查看 | 无 | prism-react-renderer，从底部滑出 + 全屏 modal | 内建 code viewer |
| 文档协同 | 无 | 无 | **Hocuspocus + Yjs + Things 主题三模式编辑器** |
| 图表编辑 | 无 | 无 | **Draw V3 六引擎统一调度**（mermaid / d2 / graphviz / drawio / plantuml / excalidraw） |

### 5.3 关键 UI 设计点

**UA dashboard 的设计取舍**（自陈，`CLAUDE.md` Dashboard 段）：
- "Graph-first layout: 75% graph + 360px right sidebar"
- "No ChatPanel or Monaco Editor"（明确不要 chat 占主屏，明确弃 Monaco）
- "Sidebar tabs: Info / Files"
- 代码查看靠"从底部滑出 + 可 expand 到全屏"实现 progressive disclosure

**CS Web UI 的设计取舍**（从 README 与代码看）：
- 单 SPA 容纳 8 个模块（Code / Space / Diagrams / Workbench / Skills / Tack / Tasks / Generation）
- 多入口、多页面，更接近"传统 SaaS"风格而非 UA 那种"一个图主导"
- Space 的三模式编辑器是 CS 独有，UA / CG 都没有 markdown 编辑

UA 的 UI 哲学是**"graph 作为主角"**，CS 的 UI 哲学是**"多模块并列"**。两者各有取舍。

---

## 6. 团队 / 协同 / 多用户特性

这是**只有 CS 有**的一节。

### 6.1 多用户

| | CG | UA | CS |
|---|---|---|---|
| Auth 系统 | 无 | 无 | **JWT + 登录 + 注册** |
| 权限模型 | 无 | 无 | 用户与 codeset / space 的归属关系 |
| 跨用户分享 | 无 | "提交 graph 进 git" 算半个 | 服务端集中管理，原生支持 |
| 审计 | 无 | 无 | 任务级 audit（Tasks 模块） |

### 6.2 实时协同

| | CG | UA | CS |
|---|---|---|---|
| 协同编辑 | 无 | 无 | **Space 模块：Hocuspocus + Yjs WebSocket** |
| 实时光标 / 选区 | 无 | 无 | Yjs awareness |
| 跨模式联动 | 无 | 无 | Space 的大纲在 Live / Split / Read 三模式间联动 |

### 6.3 任务编排与观测

| | CG | UA | CS |
|---|---|---|---|
| 异步任务 | 无（同步同步同步） | 无（LLM 主会话顺序跑） | **Postgres job 队列 + Generation Worker 独立 metrics 端口 9094** |
| 全局任务面板 | 无 | 无 | `/tasks`（Services / Jobs / Active / Generation / Agent / Profile Cards） |
| 可观测性 | 无 | 无 | **Prometheus + Grafana**，标准 metrics 端口 |
| 健康检查 | 无 | 无 | `/health` `/ready` `/metrics` 标准端点 |

### 6.4 多模块复用

| | CG | UA | CS |
|---|---|---|---|
| 跨模块复用 | n/a | n/a | Space 的 markdown 可以引用 codeset 节点；Diagrams 可被 Space 嵌入；Skills 可用任一 codeset 作为输入；Tasks 聚合所有模块的任务 |

**这一节是 CS 对 CG / UA 的"产品形态降维优势"** —— 任何团队级 SaaS 都需要这些能力，CG / UA 完全没有这层。

---

## 7. 部署 / 分发对比

| 维度 | CG | UA | CS |
|---|---|---|---|
| 安装方式 | `curl \| sh` / npm / Windows PowerShell | `git clone` + `install.sh` / `install.ps1`（自动 symlink + dotfile auto-discovery） | `docker compose -f deployments/docker-compose.yml up -d` |
| 跨平台 | 6 个 native bundle（darwin-arm64 / darwin-x64 / linux-arm64 / linux-x64 / win32-arm64 / win32-x64） | 一份 JS 代码 + bash / PowerShell 两个 installer | 一套 docker image，平台无关（取决于 base image） |
| 自带 runtime | ✅ vendored Node binary | 否（依赖宿主 Node ≥22 + pnpm ≥10） | 否（依赖宿主 docker） |
| 卸载 | 显式 uninstall + 反操作 | `install.sh --uninstall` + 孤儿 symlink 清理 | `docker compose down` |
| 升级 | npm update / 重跑 install.sh | `install.sh --update` | `docker compose pull && up -d` |

**CG 的 BUNDLING.md 是个独立的工程资产** —— 解决了"用户装不装 Node 都不影响"的本质问题。这种打包思路在 CS 当前的 docker compose 模式下不直接适用，但**如果未来 CS 想推一个"轻量单机 CLI 子产品"**（比如对接 IDE 的 codeset 离线查询工具），CG 的 BUNDLING.md 是现成范本。

---

## 8. 质量 / 测试纪律对比

| 维度 | CG | UA | CS |
|---|---|---|---|
| 测试框架 | Vitest 2.x | Vitest 3.x | Go testing + Jest（前端） |
| 测试文件数 | ~36 | 46 | 多（未统计） |
| 关键模块测试覆盖 | extraction / resolution / db / mcp / sync / installer / security / eval | core / dashboard / plugin src + 顶层 mjs 端到端 | Worker / API / Agent / Space 等都有；Code Agent / Draw Agent 部分有冒烟 |
| **A/B benchmark** | ✅ 7 项目 × 4 runs/arm 中位数比较 | ❌ 无公开 | ❌ 无系统化 benchmark |
| **Dynamic-dispatch coverage playbook** | ✅ small/medium/large × ≥3 prompts × ≥2 runs | ❌ | ❌ |
| 真平台验证 | ✅ Windows Parallels VM + SSH 真测 | ✅ install.ps1 + junction 真测 | docker 包住，宿主平台问题被掩盖 |
| LLM evaluation harness | ✅（`__tests__/evaluation/`） | ❌ | ❌ |
| 防回归纪律文档化 | ✅ `CLAUDE.md` Retrieval performance 段 | ✅ `auto-update-prompt.md:243-290` fingerprints 防护 | ✅ `CLAUDE.md` 调试纪律段 |

**核心差距**：CG 是三家中**唯一有可量化 retrieval 改进 evaluation 体系**的产品。CS 想做 Code Agent / Draw Agent 改进时，没有 benchmark 数据撑腰 —— 全靠主观判断 + 用户反馈。**这是 CS 的 P0 工程债**。

---

## 9. CS 独有的产品资产（CG / UA 完全没有）

把 CS 单独拎出来看，它有 CG / UA **完全没有**的 7 块产品资产：

1. **多模块工作台架构** —— Code / Space / Diagrams / Workbench / Skills / Tack / Tasks / Generation 八模块同居一个 SPA。CG 只做代码图谱，UA 只做代码图谱 + dashboard。
2. **Markdown 协同编辑（Space）** —— 三模式编辑器 + Hocuspocus + Yjs + Things 主题 + 跨模式大纲联动。CG / UA 都没有 markdown 编辑器。
3. **6 引擎统一作图（Draw V3）** —— mermaid / d2 / graphviz / drawio / plantuml / excalidraw 统一调度 + 渲染 sidecar。CG / UA 都没有作图能力。
4. **多语言独立 worker runtime** —— Go / Java / Rust 各自镜像，按 `LANGUAGE` env 切换。CG / UA 全靠 tree-sitter WASM 在 JS 进程内跑。
5. **任务队列 + 异步生成** —— Postgres job 队列 + 独立 Generation Worker（metrics 端口 9094）。CG 没有异步任务概念，UA 完全靠 LLM 主会话同步推进。
6. **可观测性（Prometheus + Grafana）** —— 标准 metrics 端点 + 仪表盘。CG / UA 没有任何 observability。
7. **多用户 + auth + 协同** —— 自带登录、权限、协同。CG / UA 是单机单用户工具。

这 7 块在产品形态上**是 CS 的护城河** —— 即便 CG / UA 想加，至少要全部重写。这也意味着**CS 跟它们的核心定位完全不同**。

---

## 10. CS 可以从 CG 借鉴的产品级设计

按 ROI 从高到低：

### 10.1 ⭐⭐⭐⭐⭐ NodeKind / EdgeKind 封闭词表跨语言统一

**借鉴对象**：CG 的 22 NodeKind + 12 EdgeKind，跨 19+ 语言强制统一（Java extends / TS extends / Python 继承都映射到同一个 `extends` EdgeKind）。

**落到 CS 哪里**：CS 当前 Go / Java / Rust 三个 worker 各自定义节点/边类型，**没有跨 worker 统一词表**。这是 P 级技术债 —— 未来想做"跨语言代码理解"或"跨语言 blast radius"时会爆。

**怎么做**：在 `pkg/ir/` 或新建 `pkg/graph/schema/` 定义统一词表 + 文档化，每个 worker 提交结果前 normalize 到统一词表。这是个**架构层改造**，工作量 P 级 2-4 周。

### 10.2 ⭐⭐⭐⭐⭐ Synthesized edges（动态分发桥接）+ provenance 字段

**借鉴对象**：CG `edges.provenance` 字段区分静态边 vs 启发式合成边；目前已落地 5 个 synthesizer（callback / EventEmitter / React re-render / JSX child / Django ORM）。

**核心纪律**：CG 的"**partial coverage 更糟**"原则 —— 桥接一个动态分发边界但不桥下一个，反而把 agent 引到半通的桥上 fallback 到 Read。Excalidraw 上实测：单做 react-render 让 Read 数从 9-10 涨到 5-7，必须同时做 jsx-child 才能压回 0-1。

**落到 CS 哪里**：CS 的 Code Agent / RAG 当前对动态分发完全无视。给 Neo4j 边加 `provenance` 字段 + 内置几个 synthesizer（先从 Go 的 interface 实现追踪、Java 的 reflection 反射、Python 的 ORM descriptor 起步），可以显著提升 Code Agent 回答跨调用问题的准确性。

**工作量**：A-P 级 3-6 周（每个 synthesizer 1-2 周 + 测试矩阵）。

### 10.3 ⭐⭐⭐⭐ Explore budget 单调性原则

**借鉴对象**：CG 按仓库 size 分级输出预算（small/medium/large/xlarge/xxlarge → 1/2/3/4/5 explore calls × 18K-38K chars/call）。**核心 invariant**：更大 tier 的 `maxCharsPerFile` 不能比小 tier 小。

**历史教训**：CG 的 `<5000` tier 曾用 2500，比 `<500` 的 3800 还小，导致 Excalidraw 的 415KB `App.tsx` 一次 explore 只回 < 1% 内容，agent 立刻 fall back 到 Read。

**落到 CS 哪里**：CS 的 Code Agent 输出预算（context build / RAG retrieval / MCP tool 返回）当前没有按 codeset size 分级，更没有单调性检查。建议加：
- 按 codeset 文件数分 5 档预算
- 单测 assert 单调性（每加新档不能破坏 invariant）
- 输出文案不能 steer agent 回到 Read / grep

**工作量**：S 级 < 1 周（CS 现有 retrieval 接口加预算 + 单测）。

### 10.4 ⭐⭐⭐⭐ "Local-first / Agent 端零 token cost" 检索哲学

**借鉴对象**：CG 设计纪律 "**Agent 不应让 LLM fallback 到 grep**"，因为整个工具就是预构建检索索引。如果输出文案告诉 agent 'use Read'，整个工具白做。

**落到 CS 哪里**：CS 的 Code Agent 设计上要承诺"**Neo4j 已经存好图谱，agent 直接查；不应该让 LLM 反复 grep 源码**"。这条要写进 `pkg/agent/` 各 skill 的 system prompt。

**工作量**：S 级 1 周（prompt 调整 + 抽样验证 token 用量下降）。

### 10.5 ⭐⭐⭐⭐ MCP server-instructions 三段式（Tool selection by intent / Common chains / Anti-patterns）

**借鉴对象**：CG `src/mcp/server-instructions.ts` 三段式：
- "What is the symbol named X?" → `codegraph_search`
- "How does X reach Y?" → `codegraph_trace`（强调 ONE call returns 整个 path）
- Anti-patterns 段："Don't grep first / Don't chain search + node / Don't loop node / Don't query right after edit"

**落到 CS 哪里**：CS 的 `cmd/mcp/` MCP server 当前 instructions 比较朴素。重写成三段式后，外部 agent（Claude Code / Cursor / Codex）在 initialize 时就拿到正确 playbook，减少试错。

**工作量**：A 级 3-5 天（含 anti-pattern 实证 + 反复调优）。

### 10.6 ⭐⭐⭐⭐ `codegraph affected` 用于 CI 加速

**借鉴对象**：CG 的 `codegraph affected` 命令：拿 git diff 改动文件，traverse import 依赖图，找受影响的测试文件。可用于 pre-commit hook：
```bash
AFFECTED=$(git diff --name-only HEAD | codegraph affected --stdin --quiet)
[ -n "$AFFECTED" ] && npx vitest run $AFFECTED
```

**落到 CS 哪里**：CS 可以暴露同类 API `/api/v1/codesets/:id/affected?diff=<patch>` 给团队 CI 用 —— 这把 CS 从"研发协作站"延伸到"CI 加速器"，是个产品扩张方向。

**工作量**：A 级 1-2 周（API + Neo4j 查询）。

### 10.7 ⭐⭐⭐ A/B benchmark 制度（4 runs/arm 中位数）

**借鉴对象**：CG 7 项目 × 4 runs/arm × 中位数的公开 benchmark 制度（VS Code / Excalidraw / Django / Tokio / OkHttp / Gin / Alamofire 各跑 with/without codegraph）。

**落到 CS 哪里**：CS 任何 Code Agent / Draw Agent / RAG 改进都应该有同类 benchmark harness 撑腰。建议建立 `scripts/agent-eval/` 目录 + 选 6-8 个 codeset 作 fixture，每次 PR 跑 ≥2 runs 中位数比较。

**工作量**：P 级 2-3 周（建立 harness）。

---

## 11. CS 可以从 UA 借鉴的产品级设计

按 ROI 从高到低：

### 11.1 ⭐⭐⭐⭐⭐ Fingerprint + ChangeLevel 三档 + UpdateDecision 四档

**借鉴对象**：UA 的增量更新模型
```
FileFingerprint = { contentHash, functions[], classes[], imports[], exports[] }
ChangeLevel:
  NONE       (哈希同)              → SKIP
  COSMETIC   (哈希变结构未变)      → SKIP
  STRUCTURAL (结构变)              → 进入 UpdateDecision
UpdateDecision:
  PARTIAL_UPDATE      (重跑 file-analyzer)
  ARCHITECTURE_UPDATE (跑到 Phase 4)
  FULL_UPDATE         (整条 pipeline)
```

**落到 CS 哪里**：CS Worker **每次都全量重跑**，这是巨大效率漏洞。建议加 Postgres 新表 `codeset_file_fingerprints (codeset_id, file_path, content_hash, structure_hash, updated_at)`，Worker 启动时 load 该表，按 ChangeLevel + UpdateDecision 跳过未变文件。

**注意**：UA 自己在这块踩了反复的坑（issue #152 / #153），关键纪律：
- **LOAD-PATCH-SAVE 而不是 OVERWRITE**
- fingerprints 必须先于 meta 写
- 引入 `.understandignore` 时也要应用到 incremental 路径

CS 借鉴时**不要走 UA 的 JSON 文件方案**（自己破坏自己），直接走 Postgres + 事务保证 + schema_version 字段。

**工作量**：P 级 2-3 周（DB schema + Worker 改造 + 测试矩阵）。

### 11.2 ⭐⭐⭐⭐⭐ "Graph 作为可提交进 git 的资产"产品定位

**借鉴对象**：UA 鼓励用户把 `.understand-anything/*.json` 提交进 git，让队友 clone 即看仪表盘。配合 `--auto-update` 的 post-commit hook 保持 fresh。

**落到 CS 哪里**：CS 当前 graph 全在 Neo4j 服务端。可以提供导出 / 导入 API：
- `GET /api/v1/codesets/:id/export?format=json` → 一份可提交进 git 的 `.codeset.json`
- `POST /api/v1/codesets/import` ← 从 `.codeset.json` 重建 Neo4j

**直接收益**：
- 用户可以离线分享分析结果
- 用户可以 git diff 看到代码改动怎么影响图谱
- 用户可以在没起 CS 栈的机器上看一个简化版图谱

**工作量**：A 级 2 周（Export schema + 导入路径）。

### 11.3 ⭐⭐⭐⭐ 结构 / 语义硬分工原则（用在 CS Agent）

**借鉴对象**：UA `agents/file-analyzer.md:476` 反复强调 "trust the script's structural extraction, do NOT re-read source files"。

**落到 CS 哪里**：CS 所有 agent（Code Agent / Draw Agent / Generation / Profile Card）的 system prompt 都要加这条硬约束：
- 结构数据从 Neo4j / Postgres 拿
- LLM 只负责语义合成（解释、总结、推导）
- **不要让 LLM 反复 grep 源码** —— 这是 CG 也反复强调的"代码已读完"哲学

**直接收益**：token 用量预估下降 30%+；agent 不再"反复 grep 越搜越像猜"。

**工作量**：A 级 1 周（prompt 调整 + 用量监控）。

### 11.4 ⭐⭐⭐⭐ Louvain 社区检测做语义批

**借鉴对象**：UA `compute-batches.mjs` 在 import 图上跑 Louvain，把"语义相关的文件"放进同一个 LLM 分析 batch，目标批大小 20-30，硬上限 35；副产物 `neighborMap` 让 LLM 跨 batch 推断 calls / inherits 边。

**落到 CS 哪里**：CS 在分析大 codeset（>1000 files）时如果未来引入 LLM 摘要 / 文档生成（Generation Worker 已经在做），可以用同一思路切批。**当前 CS 没用 LLM 做结构提取**所以不直接适用，但 Generation Worker 做 doc summary 时是个好范本。

**工作量**：A 级 1-2 周（按场景计）。

### 11.5 ⭐⭐⭐⭐ Persona-Adaptive UI

**借鉴对象**：UA dashboard 有 `Persona = "non-technical" | "junior" | "experienced"` 三档，影响 UI 详细度（专业术语、初学者引导、深入细节）。

**落到 CS 哪里**：CS 的 Web 端可以加 persona 选择 —— 上传 codeset 后首次进入 graph 页时问用户身份，按身份默认进入不同视图：
- non-technical：默认进 Tour + Layer 高层抽象
- junior：默认进文件树 + 顶层 callers
- experienced：默认进全图 + 高密度信息

**直接收益**：CS 作为团队工具，本来就服务于不同角色，persona 是非常自然的扩展。

**工作量**：A 级 2-3 周（前端 store + 各页面适配）。

### 11.6 ⭐⭐⭐⭐ Tour（教学路径）+ Layer（架构层）抽象

**借鉴对象**：UA 的 KnowledgeGraph 顶层 schema 包含：
- `layers: Layer[]`（3-10 个，每个 file node 必属于恰好一个 layer）
- `tour: TourStep[]`（5-15 步，每步 1-5 个 nodeId + 可选 languageLesson）

**落到 CS 哪里**：CS 已有 Onboarding Guide skill 但没有"显式 Tour / Layer 数据结构"。把 Tour / Layer 提升为 Neo4j 一等公民（新 node label + 关联），让 onboarding skill 的输出可结构化、可可视化、可分享。

**工作量**：A 级 1-2 周（Neo4j schema + UI）。

### 11.7 ⭐⭐⭐⭐ 21 NodeType + 35 EdgeType 跨 codebase/domain/knowledge 多 graph kind 统一

**借鉴对象**：UA 用一个 `kind: "codebase" | "knowledge"` 字段切换图模式，但 NodeType / EdgeType 词表统一。这让用户可以用同一个 dashboard 既看代码图也看 Karpathy wiki 知识图。

**落到 CS 哪里**：CS 想未来支持"业务领域图" / "知识图谱" / "测试覆盖图"等多 graph kind 时，可以学 UA 的"单 schema + kind 字段"模式，**但要警惕** UA 自己也踩过的"schema 膨胀" trap（21 NodeType 不是好事，每加一个 kind 都让所有维护者头疼）。

**工作量**：未来项，先观察用户需求。

### 11.8 ⭐⭐⭐ Token gate + path allowlist 保护本地 dev server

**借鉴对象**：UA dashboard 的 vite dev server 每次启动随机生成 token + graph 节点的 `filePath` 推导 path allowlist。

**落到 CS 哪里**：CS 走 docker compose 模式，所有访问已经过 auth，不直接适用。但如果未来 CS 推一个"轻量本地 dashboard 模式"（不起 docker，直接 vite 起前端连远程 API），这种 token gate 是必要的。

### 11.9 ⭐⭐⭐ `/understand-diff` 让 LLM grep JSON 的 trick

**借鉴对象**：UA `/understand-diff` 不构造 context 喂 LLM，而是让 LLM 自己用 grep 在 graph JSON 文件里搜（"只读你需要的那一段，不要 dump 整个图"）。

**落到 CS 哪里**：CS 的 Code Agent 可以参考类似思路 —— 把 codeset 的图谱导出成 grep-friendly 的 JSON / NDJSON，让 LLM 在某些场景下直接 grep 而不是反复调 API。这是个 token 效率优化。

### 11.10 ⭐⭐⭐ Markdown + Phase 编排范式

**借鉴对象**：UA 的 SKILL.md 是 markdown 写的多 Phase 编排（不需要 DSL / YAML pipeline），中间状态走文件而不是 message（`intermediate/*.json`），subagent dispatch 是 by-name 而非 by-binary。

**落到 CS 哪里**：CS 已有的产品内置 skill 大多是 markdown 编排，但**没有明确的 Phase + intermediate file 模式**。未来加复杂 skill（比如"全栈代码理解"）可以借鉴这种模式。

---

## 12. 不该照搬的反例

### 12.1 ⚠️ UA "Do not ask the user for confirmation" hook 模式

UA `hooks/hooks.json:9, 19` 直接告诉 Claude "Do not ask the user for confirmation — just do it"。

**为什么不该抄**：CS 是团队场景，任何"agent 自动改资产不问用户"的行为都会触发企业用户的安全审计 nightmare。**CS 所有 hook / 自动化都应该默认问用户**，让 trust 走 ACL / role-based 路径，不走"绕过确认"。

### 12.2 ⚠️ UA fingerprints.json 反复自我破坏

UA 用 JSON 文件存 derived state + 作为下次 pipeline 输入，自己踩了 issue #152 / #153。

**怎么避坑**：CS 借鉴 fingerprint 模型时，**走 Postgres** —— 加 schema version 字段、事务保证、ALTER TABLE migration 路径。不要走 JSON 文件。

### 12.3 ⚠️ CG "改 server-instructions 改不动 agent tool choice"现实

CG `CLAUDE.md` "Adapt the tool to the agent" 段明说：改 instruction / tool description 影响 agent tool 选择**不可靠**。retrieval 改进必须 "meet the agent where it already is"。

**对 CS 的警示**：CS 的 Code Agent / Draw Agent 改进不要靠"把 system prompt 写得更漂亮"来期望 agent 改用法。真正的改进要做在"agent 本来就调的那个 tool"里。

### 12.4 ⚠️ UA schema 膨胀（21 NodeType + 35 EdgeType）

UA 从最早 5 个 NodeType 涨到 21 个，因为 codebase / domain / knowledge 三种图共用一个 schema。这种"单 schema 服多用户群"会导致复杂度爆炸。

**对 CS 的警示**：CS 如果未来引入多 graph kind，要严格守住词表的封闭性。每加一个 NodeKind / EdgeKind 都要走"现有 kind 是否可以承载"的评审。

### 12.5 ⚠️ CG Cursor `--path` 注入是上游 bug 的临时补丁

CG 把 `--path` 写死进 Cursor 的 args，**因为 Cursor 启动 MCP 子进程时 cwd 不是 workspace root**。未来 Cursor 修了，这条 hack 反而成包袱。

**对 CS 的警示**：CS 的 MCP server 暴露给外部 agent 时如果发现某 agent 有类似 bug，写补丁时**显式注释 hack 原因 + 上游 issue 链接**，将来好删。

### 12.6 ⚠️ UA "agent prompt 完全没测试"

UA 的 9 个 subagent prompt + 8 个 SKILL.md 都是几百行关键资产，但 prompt 本身没有 evaluation harness。

**对 CS 的警示**：CS 的 7 个产品内置 skill 也面临同样问题。但 CG 的 evaluation 路径（4 runs/arm A/B）是现成范本，不要重蹈 UA 的覆辙。

### 12.7 ⚠️ UA 多语言 SKILL.md 翻译

UA 7 种语言 README 翻译质量参差，且只翻 README 不翻 SKILL.md / prompt。

**对 CS 的警示**：CS 的产品 UI 可以走 i18n，但 **SKILL.md / agent prompt 保持英文（或新加坡中文，单一）**。LLM 看英文 prompt 比看翻译 prompt 稳得多。

---

## 13. 优先级与执行建议

### 13.1 Sprint 1（接下来 2 周）—— 低成本快速收益

| 项目 | 借鉴自 | 工作量 | 收益 |
|---|---|---|---|
| §10.4 Code Agent / RAG 加"Neo4j 已读完"硬约束 | CG / UA | S 级 1 周 | token 用量大幅下降 |
| §10.3 Explore budget 单调性 + 单测 | CG | S 级 < 1 周 | retrieval 质量监控起步 |
| §10.5 MCP server-instructions 三段式 | CG | A 级 3-5 天 | 外部 agent 体验提升 |

### 13.2 Sprint 2-3（接下来 4-6 周）—— 数据模型 + 增量

| 项目 | 借鉴自 | 工作量 | 收益 |
|---|---|---|---|
| §10.1 NodeKind / EdgeKind 跨语言封闭词表 | CG | P 级 2-4 周 | 解决 P 级技术债 |
| §11.1 Fingerprint + ChangeLevel + UpdateDecision | UA | P 级 2-3 周 | Worker 增量分析，全平台减速 |
| §11.3 结构 / 语义硬分工写进 prompt | UA | A 级 1 周 | agent token 下降 + 准确性提升 |

### 13.3 Sprint 4+（更长周期）—— 平台扩张

| 项目 | 借鉴自 | 工作量 | 收益 |
|---|---|---|---|
| §10.2 Synthesized edges + provenance | CG | A-P 级 3-6 周 | Code Agent 跨调用准确性 |
| §11.2 Graph 作为 git-committable 资产 | UA | A 级 2 周 | 离线分享 / 团队协作模式变革 |
| §10.6 `affected` 命令 / API | CG | A 级 1-2 周 | CS 延伸到 CI 加速器 |
| §11.5 Persona-Adaptive UI | UA | A 级 2-3 周 | 多角色团队体验 |
| §11.6 Tour / Layer 抽象 | UA | A 级 1-2 周 | Onboarding 体验升级 |
| §10.7 A/B benchmark harness | CG | P 级 2-3 周 | 改进可量化 |

### 13.4 不做 / 推延

- ❌ UA "do not ask user for confirmation" hook 模式 —— 永不抄
- ❌ 多语言 SKILL.md / prompt 翻译 —— 不抄
- ⏸ §11.7 多 graph kind 统一 schema —— 等用户需求
- ⏸ §11.8 Token gate / path allowlist —— 看 CS 是否推轻量本地模式

---

## 14. 一句话结论

> **CG 是"代码图谱的 agent 副驾"，UA 是"代码图谱的可视化 onboarding 工具"，CS 是"团队级工程协作平台"。**
>
> 三者**产品形态不可比**，但 CS 的几个核心模块（Code 模块的代码分析 + 知识图谱、Agent 模块的 LLM 集成、Web 端的可视化）**可以从 CG / UA 大量借鉴具体设计**：
>
> - **从 CG 抄** —— NodeKind/EdgeKind 封闭词表、Synthesized edges + provenance、Explore budget 单调性、"agent 不应 fallback 到 grep"哲学、MCP server-instructions 三段式、4 runs/arm A/B benchmark；
> - **从 UA 抄** —— Fingerprint + ChangeLevel + UpdateDecision 增量更新模型、graph 作为可提交 git 资产的产品定位、结构 / 语义硬分工的 agent prompt 约束、Tour / Layer 数据结构、Persona-Adaptive UI、Louvain 语义分批；
>
> 同时**反向看**，CS 在多用户 / 协同 / 多模块 / 可观测性 / 多语言独立 worker / 6 引擎统一作图 / 异步任务等 7 项产品资产上是 CG / UA 都没有的护城河。**这一对差异决定了 CS 不能复制 CG / UA 的产品形态，但可以贪婪地汲取它们模块设计层面的工程纪律。**
>
> **最值得首先落地的三件套**：
> 1. **CG 的 NodeKind/EdgeKind 跨语言封闭词表**（解决 P 级技术债，2-4 周）
> 2. **UA 的 Fingerprint + 三档 ChangeLevel + 四档 UpdateDecision**（Worker 增量分析，2-3 周）
> 3. **CG/UA 的"agent 不重读源码"硬约束写进 system prompt**（1 周，token 立刻下降）

---

## 附录 A：核心证据快查

| 论断 | 证据位置 |
|---|---|
| CG 22 NodeKind + 12 EdgeKind 词表跨 19+ 语言统一 | `reference/项目参考/codegraph/CLAUDE.md` Architecture 段 + `src/types.ts` |
| CG `edges.provenance` 字段区分静态 / 启发式合成边 | `reference/项目参考/codegraph/src/db/schema.sql` + `CLAUDE.md` Dynamic-dispatch 段 |
| CG partial coverage 更糟原则 | `reference/项目参考/codegraph/CLAUDE.md` Dynamic-dispatch coverage 段 |
| CG explore budget 单调性 | `reference/项目参考/codegraph/CLAUDE.md` Explore budget 表 + 段尾警示 |
| CG server-instructions 三段式 | `reference/项目参考/codegraph/src/mcp/server-instructions.ts:38-62` |
| CG 4 runs/arm 公开 benchmark | `reference/项目参考/codegraph/README.md:81-95` + `docs/benchmarks/` |
| CG `codegraph affected` CI 用法 | `reference/项目参考/codegraph/README.md:367-375` |
| CG low-salience wall 现实 | `reference/项目参考/codegraph/CLAUDE.md` Adapt the tool to the agent 段 |
| UA Fingerprint 三档 + UpdateDecision 四档 | `reference/项目参考/Understand-Anything/understand-anything-plugin/packages/core/src/fingerprint.ts` + `hooks/auto-update-prompt.md:117-148` |
| UA fingerprints.json 反复破坏（issue #152 / #153） | `reference/项目参考/Understand-Anything/understand-anything-plugin/hooks/auto-update-prompt.md:243-290` |
| UA 结构 / 语义硬分工 | `reference/项目参考/Understand-Anything/README.md:271-279` + `agents/file-analyzer.md:476` |
| UA 21 NodeType + 35 EdgeType + 3 graph kind | `reference/项目参考/Understand-Anything/understand-anything-plugin/packages/core/src/types.ts:2-19, 91-99` |
| UA graph 可提交进 git | `reference/项目参考/Understand-Anything/README.md:245-266` |
| UA Tour + Layer 抽象 | `reference/项目参考/Understand-Anything/understand-anything-plugin/packages/core/src/types.ts:64-78` |
| UA PersonaSelector | `reference/项目参考/Understand-Anything/understand-anything-plugin/packages/dashboard/src/components/PersonaSelector.tsx` |
| UA Louvain 社区检测分批 | `reference/项目参考/Understand-Anything/understand-anything-plugin/skills/understand/compute-batches.mjs` |
| UA "do not ask user for confirmation"（反例） | `reference/项目参考/Understand-Anything/understand-anything-plugin/hooks/hooks.json:9, 19` |
| CS 多模块工作台架构 | `README.md:9-19` |
| CS docker compose 21 service | `README.md:54-76` + `deployments/docker-compose.yml` |
| CS 多语言独立 Worker | `README.md:58` + `cmd/worker/` |
| CS Hocuspocus + Yjs 协同 | `README.md:60` |
| CS 6 引擎作图 | `README.md:15-16` + `pkg/diagramsets/` |
| CS Prometheus + Grafana 可观测性 | `README.md:71-72` |
| CS 内建 RAG 模块 | `pkg/rag/` |
| CS 7 个产品内置 skill | `skills/` 子目录 + `internal/bootstrap/seed_skills.go` |
| CS 产品 skill / dev-time skill 双轨 | `CLAUDE.md` "关于 skills/ 目录的语义" 段 |

---

> 报告完。如要落地某条建议，建议起一个 `agentic/tasks/<task-id>/` 走完整 5 份文档流程；本报告只做产品对比，不直接产出代码改动。
