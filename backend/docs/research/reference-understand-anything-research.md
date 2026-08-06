# Understand-Anything 深度调研报告

> 本报告为 code-scalpel 仓库的内部技术调研，目的是把 Understand-Anything（下文简称 UA）作为参考项目纳入研究，为我们做 agent harness + skill 平台提供借鉴。所有论断都尽量回溯到具体源码路径，避免泛泛而谈。
>
> **报告语言**：新加坡中文
> **被调研版本**：repo 根目录所见快照，对应 plugin `version: 2.7.5`（`.claude-plugin/plugin.json:4`）
> **调研对象的绝对路径**：`/home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel/reference/项目参考/Understand-Anything/`

---

## 目录

1. 项目定位与一句话总结
2. 顶层架构与目录结构
3. 核心能力：到底"理解任何东西"是怎么做到的
4. 技术栈
5. 多 agent 工具支持矩阵与投射机制（重点）
6. 安装与分发
7. 核心数据 / 概念模型
8. 质量与测试
9. 可借鉴的设计点
10. 不足、坑、风险点
11. 与同类工具对比
12. 一句话结论 + 对 code-scalpel 的启发

---

## 1. 项目定位与一句话总结

### 1.1 一句话总结

> **Understand-Anything 是一个跨多种 AI 编程平台（Claude Code / Codex / Cursor / Copilot / Gemini CLI 等十几种）的 plugin / skill 套件，通过 "tree-sitter 静态分析 + 多智能体 LLM pipeline" 把任意代码库或 Karpathy 模式的 wiki 知识库一次性转成一份可提交进 git 的 JSON 知识图谱，并配套一个本地起的 React + ReactFlow Web 仪表盘做可视化探索。**

### 1.2 价值主张（README 第一句即点题）

`README.md:43` 给出的口号场景：
> "You just joined a new team. The codebase is 200,000 lines of code. Where do you even start?"

`README.md:47` 给出的设计哲学：
> "The goal isn't a graph that wows you with how complex your codebase is — it's a graph that quietly teaches you how every piece fits together."

对应几个落到产品里的能力 (`README.md:51-99`)：
- Explore the structural graph（结构图导航）
- Understand business logic（领域视图）
- Analyze knowledge bases（Karpathy LLM wiki 解析）
- Guided Tours / Fuzzy & Semantic Search / Diff Impact Analysis / Persona-Adaptive UI / Layer Visualization / Language Concepts

### 1.3 目标用户

- 新入职团队、面对陌生代码库的开发者（核心人群）
- 跨语言切换的资深开发（"the only entity that understands the code is the AI itself" —— `docs/superpowers/specs/2026-03-14-understand-anything-design.md:5-7`）
- PM / 设计师等非程序员角色（通过 Persona-Adaptive UI 适配）
- 想把"已分析过的代码图谱"提交进 git 共享给团队的人 (`README.md:245-266`)

### 1.4 商业 / 运营信号

- License: MIT (`LICENSE`)
- 已有官方主页 `https://understand-anything.com` 和在线 demo（`README.md:27-28`）
- 已有 Discord 社区（`README.md:36`）和社区 walkthrough 视频（`README.md:299-308`）
- 进入 Trendshift 榜单（README 顶部 badge）
- 在 GitHub Funding 配置中接受赞助（`.github/FUNDING.yml`）

是一个**已经具备社区运营雏形**的开源项目，不是纯实验性 demo。

---

## 2. 顶层架构与目录结构

### 2.1 目录树（仓库根 → 仅一级 + 二级关键子目录）

```text
Understand-Anything/
├── README.md                    # 英文主 README，346 行
├── READMEs/                     # zh-CN / zh-TW / ja / ko / es / tr / ru 七语种翻译
├── CLAUDE.md                    # 给 Claude Code 看的项目说明（96 行）
├── CONTRIBUTING.md              # 贡献指南
├── LICENSE                      # MIT
├── package.json                 # 顶层 pnpm 工作区根
├── pnpm-workspace.yaml          # 工作区配置（见下方）
├── pnpm-lock.yaml               # 216 KB lockfile，反映依赖深度
├── tsconfig.json
├── eslint.config.mjs
├── vitest.config.ts
├── install.sh                   # macOS/Linux 通用安装器（279 行）
├── install.ps1                  # Windows PowerShell 安装器（235 行）
├── .claude-plugin/              # Claude Code marketplace 元数据
│   ├── marketplace.json
│   └── plugin.json
├── .cursor-plugin/              # Cursor 自动发现入口
│   └── plugin.json
├── .copilot-plugin/             # VS Code + GitHub Copilot 自动发现入口
│   └── plugin.json
├── understand-anything-plugin/  # 真正的 plugin 实体
│   ├── .claude-plugin/          # Claude Code plugin 自描述
│   ├── package.json             # name = @understand-anything/skill
│   ├── pnpm-workspace.yaml      # 内嵌的 monorepo
│   ├── pnpm-lock.yaml           # 独立 lockfile（!）
│   ├── tsconfig.json
│   ├── vitest.config.ts
│   ├── packages/
│   │   ├── core/                # 共享分析引擎 = TS lib
│   │   └── dashboard/           # React 19 + Vite Web 仪表盘
│   ├── src/                     # 用户端 skill 的 TS 实现层（context-builder, diff-analyzer 等）
│   ├── skills/                  # 8 个 skill（understand / understand-* / 等）
│   ├── agents/                  # 9 个 agent prompt 文件（中括号尖括号 frontmatter）
│   └── hooks/                   # Claude Code hooks（auto-update on commit）
├── homepage/                    # Astro 6 写的官方主页（独立 workspace）
├── tests/skill/understand/      # 顶层 vitest 收口的 mjs 测试
├── scripts/                     # 一次性脚本（generate-large-graph.mjs）
├── docs/superpowers/            # 内部设计文档（specs/ + plans/）
│   ├── specs/                   # 14 份设计 spec
│   └── plans/                   # 14 份实施 plan
├── assets/                      # hero.png 等
└── .github/workflows/           # ci.yml + deploy-homepage.yml
```

### 2.2 pnpm 工作区布局

**外层** `pnpm-workspace.yaml`：

```yaml
packages:
  - 'understand-anything-plugin/packages/*'
  - 'understand-anything-plugin'
  - 'homepage'
```

**内层** `understand-anything-plugin/pnpm-workspace.yaml`：

```yaml
packages:
  - "packages/*"
```

这是一个**双层 nested workspace**——外层把 plugin、plugin 里的 packages 和 homepage 都识别为 workspace member，内层独立可以脱离外层单独 install。这种设计是为了 plugin 既能在 monorepo 内开发，又能被独立 clone 安装（`install.sh` 走的就是 clone 到 `~/.understand-anything/repo` 再用内层 workspace）。

### 2.3 模块边界（按职责）

| 层 | 路径 | 职责 | 关键导出 |
|---|---|---|---|
| Skill 调度层 | `understand-anything-plugin/skills/<name>/SKILL.md` | LLM 可读的 markdown skill 定义，frontmatter + 多 Phase 编排 | `understand` / `understand-chat` / `understand-diff` / `understand-explain` / `understand-onboard` / `understand-domain` / `understand-knowledge` / `understand-dashboard` |
| Subagent 提示层 | `understand-anything-plugin/agents/*.md` | LLM 可读的 subagent 提示（被 skill 通过 `Dispatch a subagent using the X agent definition` 来分派） | 9 个 agent：`project-scanner` / `file-analyzer` / `architecture-analyzer` / `tour-builder` / `graph-reviewer` / `assemble-reviewer` / `domain-analyzer` / `article-analyzer` / `knowledge-graph-guide` |
| 确定性脚本层 | `understand-anything-plugin/skills/understand/*.mjs` + `*.py` | 与 LLM 解耦的纯函数脚本（tree-sitter 解析、Louvain batching、合并、指纹） | `scan-project.mjs` / `extract-import-map.mjs` / `extract-structure.mjs` / `compute-batches.mjs` / `build-fingerprints.mjs` / `merge-batch-graphs.py` / `merge-subdomain-graphs.py` |
| 用户端 skill TS 实现 | `understand-anything-plugin/src/` | 对 `/understand-chat` / `/understand-diff` / `/understand-explain` / `/understand-onboard` 的 context 构造，编译成 dist 后被 skill 调用 | `context-builder.ts` / `diff-analyzer.ts` / `explain-builder.ts` / `onboard-builder.ts` / `understand-chat.ts` |
| Core 引擎 | `understand-anything-plugin/packages/core/src/` | 浏览器 + node 双跑的 TS 库，subpath exports 隔离 node 依赖 | tree-sitter plugin、PluginRegistry、SearchEngine、SemanticSearchEngine、fingerprint、ignore-filter、schema validation |
| Web 仪表盘 | `understand-anything-plugin/packages/dashboard/src/` | React 19 + Vite + ReactFlow + Zustand 的 SPA | App.tsx、GraphView、DomainGraphView、KnowledgeGraphView、CodeViewer、FileExplorer 等 60+ 组件 |
| Hook 层 | `understand-anything-plugin/hooks/hooks.json` + `auto-update-prompt.md` | post-commit auto-update 钩子 | PostToolUse + SessionStart 两个 hook |
| 安装与分发层 | `install.sh` / `install.ps1` / `.{claude,cursor,copilot}-plugin/plugin.json` | 多平台投射 + 一行安装器 | 见下文第 5、6 节 |

### 2.4 关键入口

- **作为 Claude Code plugin**：`.claude-plugin/marketplace.json:9-13` 把 `understand-anything-plugin/` 注册为 plugin，里面的 `.claude-plugin/plugin.json` 是该 plugin 自描述。
- **作为 Cursor / Copilot 插件**：根目录的 `.cursor-plugin/plugin.json:13-14` 和 `.copilot-plugin/plugin.json:12-13` 直接通过 `"skills"` / `"agents"` 字段指向 `./understand-anything-plugin/skills/` 和 `./understand-anything-plugin/agents/`，由这两个 IDE 自动发现。
- **作为命令行 skill**：`install.sh` 把 `understand-anything-plugin/skills/<skill>` 软链到 `~/.agents/skills/<skill>` 等位置，让 Codex / OpenCode / Gemini CLI / 等十几种工具按各自约定看到 skill。
- **作为本地 web 仪表盘**：用户跑 `/understand-dashboard` skill 触发 `cd <dashboard-dir> && GRAPH_DIR=<project-dir> npx vite --host 127.0.0.1`（`understand-anything-plugin/skills/understand-dashboard/SKILL.md:81-83`）。

---

## 3. 核心能力：到底"理解任何东西"是怎么做到的

### 3.1 支持的输入类型

按 README 与 skill 实际声明，输入分三类：

| 类型 | 入口 skill | 输入 |
|---|---|---|
| 通用代码库 | `/understand` | 任意 git 项目根目录或子目录 |
| 业务领域知识 | `/understand-domain` | 同上（基于 `/understand` 输出，或独立跑轻量扫描） |
| Karpathy 模式 LLM wiki | `/understand-knowledge` | 一个文件夹，含 `index.md` + 多个有 `[[wikilink]]` 的 `.md`、可选 `raw/`、可选 `CLAUDE.md`/`AGENTS.md` |

支持的代码语言（tree-sitter 静态解析层面，`understand-anything-plugin/packages/core/package.json:42-52`）：**TypeScript / JavaScript / Python / Go / Rust / Java / Ruby / PHP / C / C++ / C#**。

文件类别（`agents/project-scanner.md:92-104` 的 canonical 表）：**code / config / docs / infra / data / script / markup**，共 7 类。

非代码文件由 core 里的专用 parsers 处理：Markdown、YAML、JSON、TOML、Env、Dockerfile、SQL、GraphQL、Protobuf、Terraform、Makefile、Shell（导出在 `understand-anything-plugin/packages/core/src/index.ts:103-118`）。

### 3.2 Processing Pipeline（`/understand` 主流程，7 个 Phase）

整个流程定义在 `understand-anything-plugin/skills/understand/SKILL.md`，由 LLM 主会话顺序执行：

```text
Phase 0 — Pre-flight
   ├─ 解析 PROJECT_ROOT、worktree redirect
   ├─ 找到 PLUGIN_ROOT（8 个 fallback 路径）
   ├─ 确保 packages/core/dist 已 build
   ├─ 读取 git commit hash + 现有 graph / meta
   ├─ 解析 --auto-update / --review / --language / 子目录路径
   └─ 决定 full / incremental / review-only 路径

Phase 0.5 — Ignore Configuration
   └─ 生成或确认 .understandignore（基于 .gitignore + 内置默认 + 探测到的目录）

Phase 1 — SCAN  →  agents/project-scanner.md
   ├─ Step A (LLM): 读 README + manifests，合成 name / description / frameworks / languages
   ├─ Step B (script): scan-project.mjs — 文件枚举 + 语言/类别/行数/复杂度
   └─ Step C (script): extract-import-map.mjs — tree-sitter 解析 12 语言的内部 import 图

Phase 1.5 — BATCH (script)
   └─ compute-batches.mjs — 在 import 图上跑 Louvain community detection，
      把同一社区的文件分到同一批；非代码文件按"Dockerfile cluster /
      workflows / migrations" 等语义规则分批；最后 mergeSmallBatches 把
      碎片化的单文件批合并到 misc 批，目标批大小 20–30，硬上限 35。

Phase 2 — ANALYZE  →  agents/file-analyzer.md（并发 5 个）
   ├─ Step 1 (script): extract-structure.mjs — tree-sitter + 非代码 parsers
   │  抽出 functions/classes/imports/exports + 非代码结构（services/endpoints/
   │  steps/resources/definitions/sections）
   └─ Step 2 (LLM): 基于结构化输入产出 GraphNode + GraphEdge
      （summary / tags / complexity / languageNotes + 各种 edge）
   ├─ 每个 batch 输出 batch-<i>.json 或 batch-<i>-part-<k>.json（≤60 节点 / ≤120 边时不切片）
   └─ merge-batch-graphs.py 合并：ID 规范化 + 边/节点去重 + 悬空边丢弃 +
      tested_by 边方向修正

Phase 3 — ASSEMBLE REVIEW  →  agents/assemble-reviewer.md
   └─ 让 LLM 兜底处理 merge script 无法机械修复的语义问题

Phase 4 — ARCHITECTURE  →  agents/architecture-analyzer.md
   ├─ LLM 写 + 执行 Node 脚本：directory grouping / fan-in/out /
   │  intra-group density / pattern matching / deployment topology
   └─ LLM 在脚本结果上做 3–10 个层的语义划分
   └─ 主会话做 5 步 normalize（unwrap envelope / rename nodes→nodeIds /
      synthesize ids / convert raw paths to file:* / drop dangling refs）

Phase 5 — TOUR  →  agents/tour-builder.md
   ├─ LLM 写 + 执行 Node 脚本：fanIn 排名、entry point candidates、
   │  从 entry point 出发的 BFS depth map、非代码文件分类、tight clusters
   └─ LLM 设计 5–15 步教学路径，每步 1–5 个 nodeId，可选 languageLesson

Phase 6 — REVIEW
   ├─ 默认走 inline 确定性 Node 校验（`ua-inline-validate.cjs`）
   └─ --review 时走 agents/graph-reviewer.md（LLM 全审）

Phase 7 — SAVE
   ├─ 写 knowledge-graph.json
   ├─ build-fingerprints.mjs 写 fingerprints.json（auto-update 基线）
   ├─ 写 meta.json（lastAnalyzedAt + gitCommitHash + analyzedFiles）
   ├─ 清理 intermediate/
   └─ 自动触发 /understand-dashboard（仅在 validation pass 时）
```

### 3.3 是否依赖 LLM？

**两层都依赖，但严格分工**——这是它整个设计的核心 trade-off：

| 层 | 谁做 | 为什么 |
|---|---|---|
| **结构层**（imports / exports / functions / classes / call graph） | 确定性脚本（tree-sitter + 专用 parsers） | 同 input → 同 output，多次跑稳定，免 token、免噪音 |
| **语义层**（plain-English summary / tags / complexity / architectural layer / 教学路径 / language lesson） | LLM | parser 拿不到"这个文件存在的目的是什么" |

`README.md:271-279` 用一句话给出哲学：
> Static analysis and LLMs do what each does best [...] This split is why the graph is reproducible on the structural side [...] while still capturing intent on the semantic side.

设计 spec 里多次强调"trust the script's structural extraction, do NOT re-read source files"（`agents/file-analyzer.md:476`），是为了**保证可复现性 + 防止 LLM 漂移**。

### 3.4 Context 构造方式

针对每个查询类 skill，UA 都把"完整图 → 局部子图"这一步本地化处理，再把子图丢给 LLM。最典型的是 `/understand-chat`（`understand-anything-plugin/src/context-builder.ts:25-80`）：

1. 用 `SearchEngine`（基于 Fuse.js，参考 `packages/core/src/search.ts:14-25` 的权重 name=0.4 / tags=0.3 / summary=0.2 / languageNotes=0.1）模糊搜出与 query 相关的 top N 节点
2. 沿着 edges 做 1-hop 扩展，把直接相连的节点也拉进来
3. 收集所有两端都在扩展集里的 edges
4. 收集包含任何相关节点的 layers
5. 把这 4 个集合拼成 markdown 喂给 LLM（`formatContextForPrompt`）

`/understand-diff`（`skills/understand-diff/SKILL.md:33-72`）则不这样做——它直接让 LLM 用 `grep` 自己在 JSON 里搜，强调"只读你需要的那一段，不要 dump 整个图"。这是个**省 context 的 trick**：让 LLM 把 graph JSON 当成可 grep 的索引文件。

`/understand-domain` 则给 LLM 两种"上下文形态"二选一（`skills/understand-domain/SKILL.md:111-122`）：
- 已有 knowledge graph → 让 LLM 直接基于节点 summary / edges 推导业务领域，**不读源码**
- 没有 graph → 跑一个轻量级 Python 脚本 `extract-domain-context.py` 先提取"file tree + entry points + exports/imports + code snippets per entry"，再喂给 LLM

这是 UA 的另一条核心设计原则：**"cheap preprocessing → expensive LLM gets clean input → better results for less cost"**（直接引自 `skills/understand-domain/SKILL.md:97`）。

---

## 4. 技术栈

### 4.1 语言与运行时

- **TypeScript 5.7** strict mode（`tsconfig.json`、`CONTRIBUTING.md:153-159`）
- **Node.js ≥ 22**，开发在 v24（`CLAUDE.md:6`）
- **pnpm ≥ 10**（`packageManager` field 钉版本到 `pnpm@10.6.2+sha512.<long-hash>` —— `package.json:6`）
- **ESM 模块**（`"type": "module"`，每个 package.json 都有）
- **Python** 作为辅助脚本语言（`merge-batch-graphs.py` / `parse-knowledge-base.py` / `merge-knowledge-graph.py` / `extract-domain-context.py` —— 它们处理大量节点合并、wiki 解析、文件树扫描这种 Python 写起来更顺的活）

### 4.2 关键依赖（从 lockfile 抽主干）

**Core 包**（`understand-anything-plugin/packages/core/package.json:39-55`）：
- `web-tree-sitter ^0.26.6` —— 用 WASM 跑 tree-sitter（关键决策：darwin/arm64 + Node 24 上原生 binding 跑不起来，见 `CLAUDE.md:51`）
- `tree-sitter-typescript / -javascript / -python / -go / -rust / -java / -ruby / -php / -cpp / -c-sharp` 等 10 个语法包
- `fuse.js ^7.1.0` —— 模糊搜索
- `ignore ^7.0.5` —— gitignore 风格的模式匹配
- `yaml ^2.8.3` —— YAML 解析
- `zod ^4.3.6` —— schema 校验

**Skill 包**（`understand-anything-plugin/package.json:11-15`）：
- `graphology ~0.26.0` + `graphology-communities-louvain ^2.0.2` —— Louvain 社区检测做语义批

**Dashboard 包**（`understand-anything-plugin/packages/dashboard/package.json:14-30`）：
- `react ^19.0.0` + `react-dom ^19.0.0`
- `@xyflow/react ^12.0.0` —— ReactFlow 12 是图谱可视化主力
- `@dagrejs/dagre ^2.0.4` —— 历史 layout（已 deprecated，`utils/layout.ts:30` 标注切到 ELK）
- `elkjs ^0.9.3` —— 新的层次化 layout 引擎
- `d3-force ^3.0.0` —— 力导向 layout（用于 knowledge graph 视图）
- `graphology ^0.25.4` + `graphology-communities-louvain ^2.0.1` —— Louvain 也在前端用一次（做容器聚合）
- `prism-react-renderer ^2.4.1` —— 代码高亮（替代了 Monaco，见 `CLAUDE.md:24`）
- `zustand ^5.0.0` —— state
- `tailwindcss ^4.0.0` + `@tailwindcss/vite ^4.0.0` —— TailwindCSS v4，新版无 PostCSS 配置文件
- `react-markdown ^10.1.0`

**Homepage 包**（`homepage/package.json:13-15`）：
- `astro ^6.1.6` —— 静态站点生成

### 4.3 构建工具

- **TypeScript Compiler** `tsc -b` 增量编译（core / dashboard / skill 各自一份 `tsconfig.json`）
- **Vite ^6.4.2**（dashboard dev server，自定义 plugin 做 token gate + file allowlist）
- **Astro 6**（homepage）

### 4.4 测试框架

- **Vitest ^3.1.0** 统一使用
- **测试文件数**：46 个 `*.test.ts` / `*.test.mjs`（截止本次扫描）
- **测试结构**：
  - core 包内：`packages/core/src/__tests__/` + 与源码同目录的 `*.test.ts`
  - dashboard 包内：`packages/dashboard/src/utils/__tests__/`
  - plugin 顶层 src：`understand-anything-plugin/src/__tests__/`
  - **顶层 `tests/skill/understand/`**：用真子进程 spawn 跑 mjs 脚本的"端到端"测试（fixtures 在隔壁），由根 `vitest.config.ts` 收口

### 4.5 CI

`.github/workflows/ci.yml` 极简：每个 PR 跑 `pnpm lint` + 三个 build（core / skill）+ 两个 test（core / 根 vitest）。Node 22，pnpm 用 `pnpm/action-setup@v4`。

`.github/workflows/deploy-homepage.yml` 部署 GitHub Pages：build homepage + build dashboard 的 demo 模式 + 把 dashboard dist 拷到 `homepage/dist/demo`。

---

## 5. 多 agent 工具支持矩阵与投射机制（重点）

> 这一节直接回答原始 ask 里的关键问题：**根目录的 `.claude-plugin/` / `.cursor-plugin/` / `.copilot-plugin/` / `understand-anything-plugin/` 四个目录是什么关系？它怎么同时给多种 agent 工具提供 plugin？**

### 5.1 支持的平台清单

`README.md:226-242` 的 Platform Compatibility 表 + `install.sh:30-42` 的 `platforms_table()` 函数声明，合并去重后是：

| 平台 | 安装方式 | 投射目标目录 | Style |
|---|---|---|---|
| Claude Code | plugin marketplace | （Claude 自动从 `.claude-plugin/marketplace.json` 拉） | n/a |
| Cursor | 自动发现 | （Cursor 自动读根目录 `.cursor-plugin/plugin.json`） | n/a |
| VS Code + GitHub Copilot | 自动发现（v1.108+） | （读根目录 `.copilot-plugin/plugin.json`） | n/a |
| Copilot CLI | `copilot plugin install` | （Copilot CLI 内部缓存） | n/a |
| Codex | `install.sh codex` | `~/.agents/skills/` | per-skill |
| OpenCode | `install.sh opencode` | `~/.agents/skills/` | per-skill |
| Gemini CLI | `install.sh gemini` | `~/.agents/skills/` | per-skill |
| Pi Agent | `install.sh pi` | `~/.agents/skills/` | per-skill |
| VS Code 个人 skill | `install.sh vscode` | `~/.copilot/skills/` | per-skill |
| Vibe CLI | `install.sh vibe` | `~/.vibe/skills/` | per-skill |
| OpenClaw | `install.sh openclaw` | `~/.openclaw/skills/` | folder |
| Antigravity | `install.sh antigravity` | `~/.gemini/antigravity/skills/` | folder |
| Hermes | `install.sh hermes` | `~/.hermes/skills/` | folder |
| Cline | `install.sh cline` | `~/.cline/skills/` | folder |
| KIMI CLI | `install.sh kimi` | `~/.kimi/skills/` | folder |

**14 种平台**。Windows PowerShell 安装器 `install.ps1:30-41` 跟 `install.sh` 几乎完全一致，只是没有 `vibe`（应是疏漏）。

### 5.2 投射的源 = monorepo 共享一份 canonical

**`understand-anything-plugin/` 是唯一的 canonical 实现**，里面的 `skills/` + `agents/` + `packages/` 是所有平台共享的真身。

`install.sh:101` 明确：
```bash
skills_root() { printf '%s\n' "$REPO_DIR/understand-anything-plugin/skills"; }
```

所有平台 link 的目标都是这个目录或它的子目录。

### 5.3 投射机制：symlink，且**只有两种 style**

`install.sh:117-139` 的 `link_skills` 函数定义两种投射风格：

```bash
case "$style" in
  per-skill)
    # 对 skills/ 下的每个 skill 创建一个 symlink 到目标目录
    while IFS= read -r skill; do
      ln -sfn "$root/$skill" "$target/$skill"
      printf '  ✓ %s → %s\n' "$target/$skill" "$root/$skill"
    done < <(list_skills)
    ;;
  folder)
    # 对整个 skills/ 目录创建一个 symlink，名字叫 understand-anything
    ln -sfn "$root" "$target/understand-anything"
    printf '  ✓ %s → %s\n' "$target/understand-anything" "$root"
    ;;
esac
```

**per-skill 风格**（Codex / Gemini / OpenCode / Pi / VS Code / Vibe）：每个 skill 一个独立 symlink，目标平台是按 skill 名识别的。比如 Codex 用户跑 `/understand` 是因为 `~/.agents/skills/understand/` 这个 symlink 存在。

**folder 风格**（OpenClaw / Antigravity / Hermes / Cline / KIMI）：整个 skills/ 目录被作为 namespace 投射进去，平台用一个父目录把它们 grouping。

另外还有一个**通用 plugin root symlink**（`install.sh:169-176`）：

```bash
link_plugin_root() {
  if [[ -L "$PLUGIN_LINK" || -e "$PLUGIN_LINK" ]]; then
    printf '  • %s already exists, leaving as-is\n' "$PLUGIN_LINK"
  else
    ln -s "$REPO_DIR/understand-anything-plugin" "$PLUGIN_LINK"
    ...
  fi
}
```

`PLUGIN_LINK="$HOME/.understand-anything-plugin"` —— 这是给所有 skill 提供"统一 PLUGIN_ROOT 锚点"的兜底。Skill 在运行时会按 8 个候选路径搜索 plugin root（`skills/understand/SKILL.md:85-94`），这个 universal symlink 是其中之一，避免每个 platform 写一份各自的 fallback 逻辑。

### 5.4 IDE 自动发现机制

Cursor / Copilot 不用跑 `install.sh`——它们直接读仓库根目录的 dotfile dir：

**`.claude-plugin/marketplace.json`**：
```json
{
  "name": "understand-anything",
  "metadata": { "description": "..." },
  "owner": { "name": "Lum1104" },
  "plugins": [ { "name": "understand-anything", "source": "./understand-anything-plugin" } ]
}
```
注：`CLAUDE.md:65` 强调 `marketplace.json` **不能加 version 字段**（marketplace schema 只接受 `name + source`）。

**`.cursor-plugin/plugin.json`** 和 **`.copilot-plugin/plugin.json`** 几乎一字不差，关键差异是 `displayName` 字段（Cursor 有，Copilot 没有），但实质投射逻辑完全一致：

```json
{
  "name": "understand-anything",
  "version": "2.7.5",
  "skills": "./understand-anything-plugin/skills/",
  "agents": "./understand-anything-plugin/agents/"
}
```

也就是说，Cursor / Copilot 不需要 symlink，**直接以仓库根作为 plugin root，相对路径指向 canonical 目录**。这是为什么 `README.md:209` 写"Cursor auto-discovers the plugin via .cursor-plugin/plugin.json when this repo is cloned"——用户只需 clone repo，IDE 启动后会自己读 dotfile。

**`understand-anything-plugin/.claude-plugin/plugin.json`** 则是真正的 plugin 自描述（被 Claude Code 通过 marketplace 安装时使用）。它跟根目录的 `.claude-plugin/plugin.json` 是**两份**，但内容相同（都是 v2.7.5 的元数据）。

### 5.5 版本同步纪律

`CLAUDE.md:58-65` 列出了**必须同步的 5 个 version 字段**：
- `understand-anything-plugin/package.json`
- `understand-anything-plugin/.claude-plugin/plugin.json`
- `.claude-plugin/plugin.json`
- `.cursor-plugin/plugin.json`
- `.copilot-plugin/plugin.json`

实际查证：5 处都是 `"version": "2.7.5"`。

> **第 5 节结论**：UA 的多平台投射是 **"monorepo 单源 + 安装期 symlink 投射 + dotfile 自动发现"** 三种机制的组合：
> - Claude / Cursor / Copilot 走 dotfile auto-discovery，零安装步骤
> - 其他 11 种工具走 `install.sh` 创建 symlink
> - 所有 skill / agent / dashboard 的真身都在 `understand-anything-plugin/`，**无任何 build step、无 template 替换、无平台特定 variant**
> - 这是 obra/superpowers pattern（设计 spec `docs/superpowers/specs/2026-03-18-multi-platform-simple-design.md:8-13` 明确致敬）

---

## 6. 安装与分发

### 6.1 install.sh 做了什么

`install.sh:178-197` 的 `cmd_install` 主流程：

1. **解析平台**（`resolve_platform`）——查表，确定 target 目录和 style
2. **clone or update**（`clone_or_update`）——首次跑 `git clone $REPO_URL $REPO_DIR`，已存在则 `git -C "$REPO_DIR" pull --ff-only`；默认 `REPO_DIR=$HOME/.understand-anything/repo`
3. **link skills**（`link_skills`）——按 per-skill / folder 两种 style 之一创建 symlink
4. **link universal plugin root**（`link_plugin_root`）——把 `understand-anything-plugin/` 整体软链到 `$HOME/.understand-anything-plugin`

支持 `--update`（拉最新代码）、`--uninstall <platform>`（清理 symlink）、`--help`。环境变量 `UA_REPO_URL` 和 `UA_DIR` 可覆盖默认地址。

**安全细节**：
- `set -euo pipefail`
- `unlink_skills`（`install.sh:141-167`）只删 symlink，不删真实文件/目录
- "stale link cleanup" 模式：当 `REPO_DIR` 已被删但 symlink 还在时，靠 `readlink` 检测目标包含 `/understand-anything-plugin/skills/` 来识别归属，清理掉孤儿 symlink

### 6.2 install.ps1 的 Windows 适配

PowerShell 版本结构完全镜像 bash 版本，但有两处适配：

1. **链接类型**：用 `New-Item -ItemType Junction`（NTFS junction）代替 symlink——junction 不需要管理员权限，而 SymLink 需要。
2. **安全 unlink**：`Remove-Reparse` 函数（`install.ps1:109-121`）严格只在确认是 junction/symlink 时才删除，否则报警告，**防止误删用户真实目录**——这是 Windows 上比 bash 更危险的地方，因为 junction 用 `dir` 看跟普通目录一样。

### 6.3 Plugin 在各平台如何注册

- **Claude Code**：`/plugin marketplace add Lum1104/Understand-Anything` 触发 Claude 拉取仓库，读 `.claude-plugin/marketplace.json`，再按里面声明的 `source: ./understand-anything-plugin` 把 plugin 装到 `~/.claude/plugins/cache/understand-anything/understand-anything/<version>/`（`CLAUDE.md:69`）
- **Cursor / Copilot**：clone repo → IDE 启动自动扫根目录 dotfile 注册
- **Copilot CLI**：`copilot plugin install Lum1104/Understand-Anything:understand-anything-plugin` 指明 monorepo 内 plugin 路径
- **其他 CLI**：靠 `install.sh` 创建的 symlink 让平台按自己的 skill discovery 协议看到

### 6.4 Hook 机制（Claude Code 专属）

`understand-anything-plugin/hooks/hooks.json` 注册了两个 hook：

1. **PostToolUse**：matcher 是 `Bash`。每次 Claude 跑 bash 命令后，hook 检测命令是否包含 `git commit/merge/cherry-pick/rebase` + 项目是否开了 `autoUpdate: true` + 是否存在 knowledge graph。如果都是，hook 输出一段指示，让 Claude 自动读 `${CLAUDE_PLUGIN_ROOT}/hooks/auto-update-prompt.md` 并执行增量更新。
2. **SessionStart**：会话启动时检查 graph 的 `gitCommitHash` 是否与当前 `git rev-parse HEAD` 不一致，不一致就 prompt 走 incremental update。

**Hook 文本里有一条 prompt injection 风险点**：直接告诉 Claude "Do not ask the user for confirmation — just do it"（`hooks.json:9, 19`）。这是产品体验 trade-off：减少打扰，但绕过了用户的显式同意。

### 6.5 用户提交 graph 进 git 的工作流

`README.md:245-266`：
- 默认提交 `.understand-anything/*.json`，但**不提交** `intermediate/` 和 `diff-overlay.json`（在 `.gitignore` 加规则）
- 启用 `/understand --auto-update` 让每次 commit 自动增量更新 graph
- 大 graph（>10 MB）用 git-lfs

这是 UA 一个独特的产品设计：**graph 是"代码资产的一部分"**，提交进 git 后队友 clone 就能直接看仪表盘，不需要重新跑 pipeline。

---

## 7. 核心数据 / 概念模型

### 7.1 KnowledgeGraph schema（top-level）

`understand-anything-plugin/packages/core/src/types.ts:91-99`：

```typescript
export interface KnowledgeGraph {
  version: string;
  kind?: "codebase" | "knowledge";  // structural vs Karpathy-wiki
  project: ProjectMeta;
  nodes: GraphNode[];
  edges: GraphEdge[];
  layers: Layer[];
  tour: TourStep[];
}
```

3 个文件构成持久化（`packages/core/src/persistence/index.ts:7-11`）：

```
.understand-anything/
├── knowledge-graph.json   # 主图谱（KnowledgeGraph 结构）
├── meta.json              # AnalysisMeta（lastAnalyzedAt + gitCommitHash + analyzedFiles）
├── fingerprints.json      # FingerprintStore（auto-update 用）
└── config.json            # ProjectConfig（autoUpdate / outputLanguage）
```

### 7.2 GraphNode（21 种类型）

`packages/core/src/types.ts:2-7`：

```typescript
export type NodeType =
  | "file" | "function" | "class" | "module" | "concept"           // 5 code
  | "config" | "document" | "service" | "table" | "endpoint"       // 5 non-code
  | "pipeline" | "schema" | "resource"                              // 3 non-code
  | "domain" | "flow" | "step"                                      // 3 domain
  | "article" | "entity" | "topic" | "claim" | "source";            // 5 knowledge
```

每种类型有规定的 ID 前缀（`agents/file-analyzer.md:309-326`）：
- `file:src/index.ts`
- `function:src/utils.ts:formatDate`
- `class:src/models/User.ts:User`
- `config:tsconfig.json`
- `service:Dockerfile`
- `pipeline:.github/workflows/ci.yml`
- `table:migrations/001.sql:users`
- `domain:order-management`
- `flow:create-order`
- `step:create-order:validate-input`
- etc.

每个 node 必填 `id / type / name / summary / tags / complexity`（`types.ts:39-51`）。

### 7.3 GraphEdge（35 种类型）

`packages/core/src/types.ts:10-19` 把 edge 类型分成 8 个 category：

| Category | Types |
|---|---|
| Structural | `imports`, `exports`, `contains`, `inherits`, `implements` |
| Behavioral | `calls`, `subscribes`, `publishes`, `middleware` |
| Data flow | `reads_from`, `writes_to`, `transforms`, `validates` |
| Dependencies | `depends_on`, `tested_by`, `configures` |
| Semantic | `related`, `similar_to` |
| Infrastructure | `deploys`, `serves`, `provisions`, `triggers` |
| Schema/Data | `migrates`, `documents`, `routes`, `defines_schema` |
| Domain | `contains_flow`, `flow_step`, `cross_domain` |
| Knowledge | `cites`, `contradicts`, `builds_on`, `exemplifies`, `categorized_under`, `authored_by` |

每个 edge 必填 `source / target / type / direction / weight`，weight ∈ [0, 1]（`types.ts:54-61`）。Edge 默认权重表见 `skills/understand/SKILL.md:835-844`。

### 7.4 Layer + Tour

**Layer**（`types.ts:64-69`）：架构层抽象，3-10 个，每个有 `id / name / description / nodeIds[]`。每个 file-level node 必须属于**恰好一个** layer（`agents/architecture-analyzer.md:462`）。

**TourStep**（`types.ts:72-78`）：5-15 步的引导式教程，每步有 `order / title / description / nodeIds[]` + 可选 `languageLesson`，整个 tour 用 BFS 从 entry point 出发的依赖深度作为节奏骨架（`agents/tour-builder.md:222-230`）。

### 7.5 索引 / Embedding / 持久化

**搜索引擎**有两套：
1. **`SearchEngine`**（Fuse.js 模糊搜索，`packages/core/src/search.ts`）—— 默认入口，dashboard 直接用
2. **`SemanticSearchEngine`**（向量 embedding + cosine similarity，`packages/core/src/embedding-search.ts:14-30`）—— 可选，需要预先把 embeddings 喂进来，UA 自己不算 embedding（这是个 hook，留给用户接入）

**持久化**：仅 JSON 文件落盘，**没有数据库**。Graph 大小通过 git-lfs 处理；图谱直接被 dashboard `fetch()` 加载到浏览器内存。

**Fingerprints**（`packages/core/src/fingerprint.ts:9-46`）：每个文件存一个轻量结构指纹（`contentHash + functions[] + classes[] + imports[] + exports[]`），auto-update 时用来分类变化：
- `NONE`（哈希相同）→ 跳过
- `COSMETIC`（哈希变了但结构未变）→ 跳过
- `STRUCTURAL`（结构变了）→ 重跑 file-analyzer

由 `change-classifier.ts` 进一步决定 `SKIP / PARTIAL_UPDATE / ARCHITECTURE_UPDATE / FULL_UPDATE` 4 档动作（`hooks/auto-update-prompt.md:117-148`）。

### 7.6 增量更新的关键约束

`hooks/auto-update-prompt.md:243-290` 强调过的"踩过的坑"：

1. **fingerprints.json 必须 LOAD-PATCH-SAVE，不能 OVERWRITE**——issue #152 的根因是 incremental update 只写了重分析的那批文件的指纹，导致下次 auto-update 看到所有未重分析的文件"无指纹"全部归类为 STRUCTURAL，永久升级到 FULL_UPDATE。
2. **写 fingerprints 前必须有 guard**：若文件存在且非空但 load 出来是空 dict，拒绝覆盖（防止 silent load failure 清空整个 store）。
3. **fingerprints 必须先于 meta.json 写**——否则下次比较会找不到基线（issue #152）。
4. **`.understandignore` 必须在 incremental update 时也应用**——否则用户排除的 migrations / vendored code 会被算作 structural change（issue #153）。

这种"防止自己踩自己脚"的工程纪律是这个 codebase 一大亮点。

---

## 8. 质量与测试

### 8.1 测试规模

- **46 个测试文件**（`find ... | wc -l`）
- **230 个 TS/MJS/TSX 文件**（同上口径）
- 测试覆盖比 ~20%（按文件数粗算，并非按行）

### 8.2 测试结构

**3 层测试**：

1. **Core 单元测试**（`packages/core/src/**/*.test.ts` + `__tests__/`）：覆盖 fingerprint、change-classifier、ignore-filter、schema validation、search、embedding-search、layer-detector、tour-generator、normalize-graph、language-registry、framework-registry、plugin-registry、plugin-discovery、tree-sitter-plugin、parsers、domain-types、domain-persistence、domain-normalize 共 19 个测试模块。
2. **Plugin TS src 测试**（`understand-anything-plugin/src/__tests__/`）：context-builder、diff-analyzer、explain-builder、onboard-builder + 两个 mjs 测试（extract-structure、merge-recover-imports、worktree-redirect）。
3. **顶层 mjs 端到端测试**（`tests/skill/understand/`）：3 个测试文件用真子进程 spawn 跑 mjs 脚本：
   - `test_compute_batches.test.mjs`（603 行，11 个 describe 块）—— 验证 Louvain 分批、size 强制、merge-small、neighborMap、changed-files 等所有路径
   - `test_extract_import_map.test.mjs`
   - `test_scan_project.test.mjs`

### 8.3 测试风格

`tests/skill/understand/test_compute_batches.test.mjs` 是教科书级的端到端测试范例：

- 用 `mkdtempSync` 在 `/tmp` 真起一个项目目录
- 写 fixture（或从 `fixtures/` 目录 copy）
- `spawnSync('node', [SCRIPT, root, ...])` 真跑脚本
- 用 `expect(result.stderr).toMatch(...)` 校验 warning/info 输出
- 用 `expect(out.algorithm).toBe('louvain')` 校验关键决策路径走对了
- 用 `expect(result.status).toBe(0)` 同时校验 fallback 路径（注入 `UA_COMPUTE_BATCHES_FORCE_LOUVAIN_THROW=1` 触发降级）
- `afterEach` 清理 tmp dir

这套写法的好处：**测的是行为而不是实现**，重构 mjs 脚本内部时测试不需要改；脚本能跑就能过测试。

### 8.4 端到端验证手段（除单测外）

- `scripts/generate-large-graph.mjs` 可生成 3000 节点的假图，配合 `--messy` flag 注入 LLM 风格错误（null 字段、错大小写、缺字段、alias、dangling refs、unrecognizable types），专门用来测 dashboard 鲁棒性（与 issue 关联的 spec 在 `docs/superpowers/plans/2026-03-25-dashboard-robustness-impl.md`）
- `packages/dashboard/scripts/benchmark-layout.mjs` / `benchmark-aggregations.mjs` 跑 layout / 聚合性能基准
- Demo dashboard build 走独立 `vite.config.demo.ts`，把 graph URL 从环境变量注入，部署到 GitHub Pages

### 8.5 缺的 / 弱的

- 没有看到 Playwright / Cypress 等浏览器端 e2e
- 没有专门的 LLM evaluation harness（这是开源 LLM 项目里常见缺陷——很难给 prompt 写传统单测）
- 缺中文 / 多语种输出的回归测试（`--language zh` 是新加功能，spec 在 `docs/superpowers/plans/2026-03-28-understand-anything-extension-impl.md`）

---

## 9. 可借鉴的设计点（对 code-scalpel 最有价值）

按 ROI 从高到低排序：

### 9.1 ⭐⭐⭐⭐⭐ "单源 canonical + symlink 投射 + dotfile 自动发现" 的多 agent 工具分发模式

这是 UA 对 code-scalpel 当前 `sync-agentic` 任务最直接的范本。重点：

- canonical 源（UA 的 `understand-anything-plugin/skills/`）一定要扁平且独立成树，**不能依赖周边目录跨引用**——这样 symlink 出去之后任意工具看都是完整的。
- 投射 style 只有两种：**per-skill**（Codex 这类按 skill 名识别的工具）和 **folder**（OpenClaw 这类按目录 namespace 识别的工具）。我们 sync-agentic 应该收口到这两种 style，不要发明第三种。
- `.{tool}-plugin/plugin.json` dotfile 这种"零安装步骤"的玩法对开源体验是降维打击——用户 clone repo 就能用。我们的工具如果能 ship 类似 dotfile，开发者体验会立即提升一档。
- `install.sh` 的 `--uninstall` 路径写得很认真：当 canonical 源已删时，扫目标目录里**指向已删源的孤儿 symlink** 来清理（`install.sh:151-160`）。这种"防腐"设计值得抄。
- `link_plugin_root` 创建一个统一的 `$HOME/.understand-anything-plugin` symlink，**作为所有 skill 在运行时查找 PLUGIN_ROOT 的标准锚点**（skill 内部用 8-fallback 路径列表 + 这一个 universal symlink 兜底）。这种"提供一个绝对路径让 skill 自己锚定"的设计避免了平台特定逻辑泄漏到 skill 内部。

### 9.2 ⭐⭐⭐⭐⭐ 结构 / 语义两层硬分工

`README.md:271-279` 的 split + `agents/file-analyzer.md` 里反复强调的"trust the script's structural extraction, do NOT re-read source files"。

落到我们项目：**所有 agent 都应该有明确的"可确定性部分" + "不可确定性部分"边界**，确定性部分用脚本（Go / Python / Node 均可）替代 LLM 完成。这能：
- 大幅省 token（UA 的 `extract-structure.mjs` 把 LLM 写一次性 regex 的成本砍掉）
- 保证可复现（同 input 一定同 output）
- 防止 LLM 漂移（agent 反复读源码会越读越像猜）

具体到 code-scalpel 的 Code Agent / Draw Agent：哪些步骤是"AST/图遍历就能搞定的"就别让 LLM 做。

### 9.3 ⭐⭐⭐⭐ "Skill 是 markdown + Phase 列表" 的编排范式

`skills/understand/SKILL.md` 是 845 行的 markdown，frontmatter 三行，body 是 7 个 Phase 的顺序编排。LLM 主会话按 Phase 序号执行，每个 Phase 里穿插 bash 命令、subagent dispatch、文件读写。

特点：
- **不需要 DSL / 不需要 YAML pipeline**——markdown 是 LLM 最舒服的形式
- **subagent dispatch 是 by-name 而不是 by-binary**——`Dispatch a subagent using the file-analyzer agent definition (at agents/file-analyzer.md)`，让 LLM 自己根据 agent prompt 文件去启动 subagent
- **中间状态走文件**而不是 message—— `intermediate/scan-result.json` / `intermediate/batches.json` / `intermediate/assembled-graph.json`，避免 context 爆炸

我们的 skill 系统如果还在 "工具调用模式"，可以借鉴这种 "phase + 文件 + dispatch" 模式。

### 9.4 ⭐⭐⭐⭐ "graph 作为可提交资产" 的产品定位

`README.md:245-266` 把 `.understand-anything/*.json` 设计成"提交进 git 跟代码一起 review"的资产，配合 `--auto-update` 的 post-commit hook。这是个**反 SaaS 设计**——别把分析结果留在云上，留在仓库里。

对 code-scalpel：如果我们生成的 KI / skill / diagram 都能"落到仓库里跟代码同步"，会比"另起一个数据库存"在团队协作和审计两方面更受欢迎。

### 9.5 ⭐⭐⭐⭐ 增量更新的指纹机制

`packages/core/src/fingerprint.ts` 的 `FileFingerprint` 设计 + 三档 `ChangeLevel`（`NONE / COSMETIC / STRUCTURAL`）+ 四档 `UpdateDecision`（`SKIP / PARTIAL_UPDATE / ARCHITECTURE_UPDATE / FULL_UPDATE`）是个非常工程化的设计：

- 把"格式化改动 vs 真实结构改动"用一个轻量级 hash + 结构对比就能分辨
- 跟 git commit hash 一起做基线锚定
- LOAD-PATCH-SAVE 的纪律（`auto-update-prompt.md:243-290`）防止自我破坏

对 code-scalpel：我们的 diff 检测 / KI staleness 检测可以参考这套指纹结构，而不是只用 mtime 或 git diff。

### 9.6 ⭐⭐⭐ Louvain 社区检测做语义批

`compute-batches.mjs` 在 import 图上跑 Louvain，把"语义相关的文件"放进同一个 LLM batch，避免 count-based batching 切断模块边界。spec 在 `docs/superpowers/specs/2026-05-24-semantic-batching-and-output-chunking-design.md`。

副产物 `neighborMap`：每个 batch 携带"我引用的、不在我 batch 里的文件 + 它们导出的符号"，让 LLM 在分析时能跨 batch 推断 `calls/related/inherits/implements` 边而不只是 `imports`。

对 code-scalpel：任何需要"分批喂给 LLM"的场景（代码评审、大文件解释），都可以借鉴这个"图算法切批 + 邻居清单"模式。

### 9.7 ⭐⭐⭐ Persona-Adaptive 仪表盘

dashboard 里 `PersonaSelector.tsx` + store 里的 `Persona = "non-technical" | "junior" | "experienced"`，根据用户身份调整 UI 详细度。对 code-scalpel 的 Web 端有借鉴：技术深度可调。

### 9.8 ⭐⭐⭐ Token gate + path allowlist 保护本地 dev server

`packages/dashboard/vite.config.ts:12` 给每次 dev server 启动随机生成 token + 用 graph 节点的 `filePath` 推导出 path allowlist。访问源码内容必须带 token 且路径必须在 allowlist 内。这是给"本地起的浏览器 dashboard"做最低限度的安全防护——防止 CSRF 类攻击访问到不属于该 graph 的文件。

### 9.9 ⭐⭐⭐ 用大量 markdown 描述每种 language / framework 的"分析 hint"

`skills/understand/languages/python.md`、`frameworks/django.md` 等都是给 LLM 看的 hint。SKILL.md 在 Phase 4 注入"检测到了哪些 language / framework，就把对应 hint 文件追加进 prompt"。这是个**优雅的可扩展机制**：加一个语言/框架的支持，只需要 PR 一个 markdown 文件，不动代码。

### 9.10 ⭐⭐⭐ 顶层 mjs 端到端测试用 spawn + tmpdir + fixture

`tests/skill/understand/test_compute_batches.test.mjs` 的模式（见 8.3 节）值得抄到我们的 skill 测试。

---

## 10. 不足、坑、风险点

### 10.1 严重依赖 LLM 主会话的"乖巧度"

整个 pipeline 假设 LLM 主会话会**严格按 SKILL.md 写的 7 个 Phase 顺序执行**，每个 subagent dispatch 都会按 prompt 模板填参数。任何一个 phase 跑偏（比如 agent 输出文件名不符合 `batch-<batchIndex>.json` 规约——`file-analyzer.md:485-491` 警告过的），后续 merge-batch-graphs.py 会**静默丢节点**。

UA 自己也意识到这个风险，在 `file-analyzer.md` 里多次用大写 NEVER / WARNING / STRICT 来强化约束。但本质上这是个"约束在 prompt 里"的设计，没有运行时强制。

### 10.2 fingerprints.json 的反复折腾

`auto-update-prompt.md:243-290` 这一大段防御性代码暴露了一个事实——**fingerprints 子系统反复出 bug**（issues #152 / #153 都跟它有关）。这种"用 JSON 文件存 derived state 又作为下次 pipeline 输入"的设计本身就脆弱：
- 没有 schema 版本兼容性策略
- 没有 schema migration
- 自我破坏的可能性需要靠 prompt 里写 guard 来防止

对我们：如果用 JSON 文件存 stateful 数据，要么加 schema_version 字段做向前兼容，要么走 SQLite 这种带事务保证的存储。

### 10.3 Plugin root 解析的 fallback 路径列表难维护

`SKILL.md:85-94` / `understand-dashboard/SKILL.md:42-49` 等多个 skill 里都写了**几乎一字不差的 8 路径 fallback bash 块**。每加一个支持平台，这个列表就要在多个 skill 里同步改。这是典型的"DRY violation in markdown"——markdown 没有 include 机制。

UA 的解决方式（`docs/superpowers/specs/2026-03-18-multi-platform-simple-design.md:32-39`）是**让 universal plugin root symlink `$HOME/.understand-anything-plugin` 成为标准**，但旧的 fallback 路径还是没去掉，导致冗余持续存在。

对我们：要么严格只用一个 universal symlink + 让所有 skill 都依赖它（**强约束**），要么用 generator 模式从 template 生成 SKILL.md（**复杂度上升**）。两条路各有 trade-off。

### 10.4 测试覆盖不均衡

- core 包测试很全（19 个 test 模块覆盖几乎所有核心模块）
- dashboard 测试只覆盖 utils 层（layout / aggregation / filters / containers / stats），没有 component 测试
- src/__tests__/ 有但少（5 个）
- skill 端到端测试只有 3 个文件（compute_batches / extract_import_map / scan_project）—— 其他 mjs（`extract-structure.mjs` / `build-fingerprints.mjs`）没有顶层端到端测试
- **agent prompt 完全没测试**——这是开源 LLM 项目通病，但 UA 的 agent prompt 都是几百行的关键资产

### 10.5 Hook 里写死 "Do not ask the user for confirmation — just do it"

`hooks/hooks.json:9, 19` 直接绕过用户确认。对企业用户 / 公司代码库来说，这种"我自己改 graph，你别问"的行为是个安全审计 nightmare。

### 10.6 文档语言以英文为主，多语言 README 是翻译

7 种语言的 README 翻译质量不可控（中文翻译有些表述生硬），且**只翻 README**，spec / 内部 docs / SKILL.md prompt 全部英文。对中文用户开发者社区参与度有阻力。

### 10.7 graph kind 字段的语义膨胀

最早 `KnowledgeGraph` 只有 5 种 NodeType（`docs/superpowers/specs/2026-03-14-understand-anything-design.md:60-67`），现在 21 种（types.ts:2-7）：codebase + domain + knowledge 三种"图模式"挤在一个 schema 里。dashboard 用 `kind` 字段切换 layout 引擎（`structural` 走 ELK，`knowledge` 走 d3-force）。

这是典型的**单 schema 服多用户群**导致的复杂度爆炸。如果继续往里加新的 graph 类型（比如"测试覆盖图"、"性能 hotspot 图"），types.ts 会越来越胖。

### 10.8 web-tree-sitter WASM 加载的脆弱性

`CLAUDE.md:51` 写"native tree-sitter fails on darwin/arm64 + Node 24"——所以全用 WASM 走 `web-tree-sitter`。但 WASM 加载在某些 Node 版本/平台又有 ESM 路径解析问题（`compute-batches.mjs:79-83` 的 `pathToFileURL` 兜底是为了 Windows）。这是个**底层依赖的雷区**，每个 Node 大版本都可能再炸一次。

### 10.9 没有正式的 plugin 隔离

UA 把所有 skill 都放在同一个 plugin 里，没有 sub-plugin / scope 隔离。如果第三方想 fork + 加自己的 skill 进来，要么 fork 整个 repo，要么把自己的 skill 通过别的方式喂给 agent 工具（绕过 UA 自己的安装路径）。

---

## 11. 与同类工具对比

### 11.1 README 自述的对标

README 没有直接列竞品对比表。但项目自我定位是**"Claude Code Plugin"**（`README.md:45`），暗示与 Sourcegraph Cody、GitHub Copilot Chat、Cursor 的 codebase indexing 是同一类。

### 11.2 间接信号

- **obra/superpowers**：`docs/superpowers/specs/2026-03-18-multi-platform-simple-design.md:8-13` 明确致敬这个项目的"same files all platforms / no template markers / no build step"模式。UA 借鉴的核心理念："agents 用 model: inherit 就跨平台" + "AI-driven installation"。
- **Karpathy LLM wiki 模式**：`/understand-knowledge` 直接命名致敬 Karpathy 的 gist（`README.md:66`），UA 给这套模式提供了官方解析器。

### 11.3 我的客观对比（非 README 声称）

| 工具 | 核心能力 | 与 UA 的差异 |
|---|---|---|
| Sourcegraph Cody | 在线 code intelligence + chat | 重型 SaaS，需要服务端 indexer；UA 是纯本地 |
| GitHub Code Search / Cursor's Codebase Indexing | 嵌入式向量搜索 | 偏检索，不产 graph；UA 产 graph + tour + layer |
| sourcetrail (archived) | 桌面端 native graph viewer | 老牌静态分析 + GUI；UA 多了 LLM 语义层 |
| code2flow / pyan | 单语言 call graph | 单一图类型 + 单语言；UA 跨 12 语言 + 多图类型 |
| GitDiagram | LLM 一次性生成架构图 | 单图、不可探索；UA 是结构化 graph + 交互探索 |

> 没有 README 提到的对标，就不强行编。

---

## 12. 一句话结论 + 对 code-scalpel 的启发

> ### 一句话结论
>
> **Understand-Anything 是 "tree-sitter + LLM + ReactFlow + symlink 多平台投射" 这套组合拳的工程化样板：以 monorepo 单源 + 14 平台 symlink 投射 + 8 个 skill 7 个 phase + 9 个 subagent 把"理解任何代码库"做成了既能 commit 进 git 又能在浏览器里漫游的可复现资产。它的工程纪律（脚本/LLM 分工、指纹增量、防御性 schema normalization、Louvain 语义批）值得抄；它的多平台投射机制是我们 sync-agentic 任务的直接范本。**

> ### 对 code-scalpel 的启发
>
> **从最值得到次要：**
>
> 1. **多 agent 工具投射机制可以照抄 UA 的两 style（per-skill / folder）+ universal plugin root symlink + dotfile 自动发现三件套**——我们的 sync-agentic 应该以此为参考实现，把投射 style 收敛到这两种，并提供一个统一锚点路径让所有 skill 在运行时按固定 fallback 顺序找到 plugin root。
> 2. **"脚本管确定性、LLM 管语义" 的硬分工**是省 token、保稳定的核心原则，code-scalpel 所有 agent 都应该重新审视哪些步骤还在让 LLM 做本该让 AST 做的事。
> 3. **graph / KI / diagram 作为"可提交进 git 的资产"**这个产品定位值得我们持续坚持——比 SaaS-style 中央化数据库更受团队欢迎、更可审计。
> 4. **增量更新走结构指纹 + 三档 ChangeLevel + 四档 UpdateDecision**——我们的 KI staleness / draw v3 staleness 都可以借这一套，比基于 mtime/git diff 的方案精确得多。
> 5. **顶层 mjs 端到端测试用 spawn + tmpdir + fixture 的模式**是开源 skill 测试的范本，比单测更能保证 skill 长期稳定。
>
> **建议优先级最高的一件事：把 UA 的 `install.sh` + 4 个 dotfile（`.claude-plugin/` / `.cursor-plugin/` / `.copilot-plugin/` / `understand-anything-plugin/.claude-plugin/`）作为 sync-agentic 的参考实现，逐条对照看我们当前实现的覆盖度和差距。**

---

> 报告完。如果需要针对某一节深入挖（特别是第 5、9 节），可以再点拨方向。
