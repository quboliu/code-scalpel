# 现状分析

## 文档信息

- Task ID: 202605220423-space-profile-card-design
- 日期: 2026-05-22

## 当前功能实现位置

### 项目详情导航

- `web/app/src/app/(dashboard)/codesets/[id]/layout.tsx`
  - 当前项目标签包括 Overview、Graph、Files、Q&A、Agent Cards、Profile。
  - 尚无 `Space` 标签。

### 当前 Overview

- `web/app/src/app/(dashboard)/codesets/[id]/page.tsx`
  - 当前 Overview 主要展示项目标题、分析按钮、统计卡片、快速导航、分析 job 时间线和上传源码弹窗。
  - 没有读取或渲染项目级 Markdown 文档。
  - 没有以项目画像文档作为默认内容。

### 源码文件浏览

- `pkg/api/files/handler.go`
- `pkg/api/files/service.go`
- `web/app/src/app/(dashboard)/codesets/[id]/files/page.tsx`
  - 当前 Files 模块从项目源码 ZIP 中读取文件树和文件内容。
  - 该模块是源码浏览器，不是项目知识资产空间。
  - 文件内容读取为只读预览，不负责用户上传/编辑的项目文档。

### Workspace 模块

- `pkg/api/workspace/handler.go`
- `pkg/api/workspace/service.go`
- `pkg/api/workspace/diagram_set_bindings.go`
- `web/app/src/lib/api.ts` 中 `workspace.listDiagramSetBindings` 等接口
  - 当前 `workspace` 后端只负责项目与 DiagramSet 的绑定。
  - 名称上接近“工作空间”，但语义不是通用文件空间。
  - 可作为项目空间服务的路由归属参考，但不宜直接复用为文件表。

### Markdown 和图表渲染

- `web/app/src/components/doc-collection/MarkdownView.tsx`
  - 已支持 `react-markdown` 与 `remark-gfm`。
  - 已能将 fenced code block 中的 `mermaid`、`graphviz`/`dot`、`d2`、`plantuml`、`markmap` 渲染为图。
- `web/app/src/components/graph-renderer/index.tsx`
  - Graphviz 通过 `@viz-js/viz` 在客户端渲染。
  - D2 和 PlantUML 通过后端渲染代理。

### 文档集合

- `internal/models/document_collection.go`
- `internal/models/document.go`
- `pkg/api/doccollection/*`
  - 当前有用户级 DocumentCollection 和 Document。
  - 该能力服务于“Articles/文档集合”，不是项目 scoped 的 Space。
  - Document 模型已有 Markdown、Plate JSON、attachments 等字段，可参考编辑与文档抽取逻辑。

### 生成产物

- `internal/models/generation_artifact.go`
- `pkg/api/artifact/*`
- `pkg/api/generation/*`
  - 当前生成产物有 `GenerationRun`、`GenerationArtifact`、版本 lineage、反馈、下载和报告。
  - 产物是生成历史与交付件，不等同于项目 Space 的可编辑文件。
  - 可复用其 run/session/report 思路，但不应把 `profile-card.md` 只存成 artifact，否则 Overview 和 Space 会失去统一文件语义。

### Agent Workbench 和 Skill 注册

- `internal/models/skill.go`
- `internal/bootstrap/seed_skills.go`
- `pkg/api/agent/handler.go`
- `pkg/agent/engine.go`
- `web/app/src/app/(dashboard)/agent-workbench/page.tsx`
- `web/app/src/app/(dashboard)/agent-workbench/skills/page.tsx`
- `web/app/src/app/(dashboard)/agent-workbench/workflows/page.tsx`
  - 系统能力统一落在 `skills` 表。
  - `EnsureSystemSkills` 启动时刷新系统内置 skill。
  - `/agent/skills` 被 Agent Workbench 用来展示能力。
  - `RunSkill` 已支持项目 scoped skill 运行。

## 关键代码路径

1. 项目详情页进入 `web/app/src/app/(dashboard)/codesets/[id]/layout.tsx`。
2. Overview 页面从 `api.projects.get` 和 `api.jobs.list` 获取项目与分析 job。
3. 文件浏览页从 `api.files.tree` 与 `api.files.content` 获取源码 ZIP 内容。
4. Agent Workbench 从 `api.agent.listSkills()`、`api.agent.listTools()`、`api.agent.getConfig()` 获取能力与配置。
5. Skill 由 `internal/bootstrap/seed_skills.go` 种子写入 `skills` 表，并由 `pkg/agent/engine.go` 执行。

## 数据流与调用链

### 当前项目分析链路

用户触发分析 -> `api.jobs.create` -> 后台 worker 分析源码 -> PostgreSQL 记录 job -> Neo4j 写入图谱 -> 前端 Overview 和 Graph 查询结果。

### 当前 Agent/Skill 链路

用户在项目 Agent 页面或 Workbench 选择 skill -> `POST /projects/:id/agent/run` -> `pkg/agent.Engine.RunSkill` -> strategy 或 freeform 执行 -> 写入 `agent_sessions` 和 `agent_steps` -> 返回 session 结果。

### 当前文档渲染链路

文档内容 -> `MarkdownView` -> `ReactMarkdown + remarkGfm` -> fenced graph code block 交给 `GraphRenderer` 或 `MarkmapDiagram`。

## 已知问题

1. 项目没有专属知识文件空间，用户无法把项目相关文档、图表、图片、CSV 统一放在项目下。
2. Overview 没有长文档承载能力，当前更像状态面板。
3. 生成产物、文档集合、源码浏览三套能力彼此割裂。
4. Agent Workbench 已能展示 skill，但没有“生成项目画像”这种一等能力。
5. Markdown 预览能力较成熟，但 Space 所需 CSV、图片、独立 Graphviz 文件预览尚未成体系。
6. 双语生成没有统一文档格式和语言切换协议。

## 相关模块、接口、配置、表结构

- 表：`projects`、`jobs`、`skills`、`agent_sessions`、`agent_steps`、`documents`、`document_collections`、`generation_runs`、`generation_artifacts`、`graph_insight_snapshots`。
- API：`/projects/:id`、`/projects/:id/jobs`、`/projects/:id/files/*`、`/projects/:id/agent/run`、`/agent/skills`、`/agent/tools`。
- 前端：项目详情布局、Overview、Files、Agent Workbench、MarkdownView、GraphRenderer。
- 配置：LLM provider、模型、Agent feature flags、对象存储 MinIO/S3。

## 可能受影响的上下游

- 上游：项目创建、源码上传、分析 job 成功回调、图谱快照、LLM 配置、Agent tools。
- 下游：Overview 展示、Space 文件浏览、Agent Workbench 能力中心、生成历史、用户编辑、对象存储下载。

## 现状结论

仓库已经具备实现该需求的大部分基础设施：项目模型、分析 job、图谱洞察、agent/skill 体系、Markdown 图表渲染、对象存储与生成产物体系。缺口主要是一个项目 scoped 的 Space 文件域，以及把 `profile-card.md` 作为“Space 文件 + Overview 默认展示 + Workbench 可见能力”的闭环设计。
