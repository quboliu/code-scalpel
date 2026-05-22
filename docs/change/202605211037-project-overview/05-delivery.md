# 项目总览交付总结

## 文档信息

- Task ID: 202605211037-project-overview
- 日期: 2026-05-21
- 任务类型: 纯代码阅读与项目总览
- 流程级别: 豁免完整代码改动流程，仅产出简化闭环文档

## 任务目标

本次任务目标是先总览整个 Code Scalpel 项目，不做业务代码或配置改动。总览重点包括项目定位、技术栈、服务拓扑、核心业务域、关键代码入口、前后端结构、部署验证路径，以及后续继续开发时需要优先注意的风险点。

## 总体结论

当前仓库是一个以 Go 后端和 Next.js 前端组成的全栈语义代码分析平台。项目核心能力从最初的源码上传、静态分析、知识图谱展示，已经扩展到 Agent Workbench、RAG 问答、LLM 生成任务、文档集合、Diagram Sets / Draw 绘图工作台、服务端图表渲染和可观测性。

平台运行时由 API Server、多个语言分析 Worker、Generation Worker、Next.js 前端、PostgreSQL、Neo4j、MinIO、Prometheus、Grafana、PlantUML、D2 与 Mermaid 渲染服务共同组成。后端入口集中在 `cmd/server`、`cmd/worker`、`cmd/cli`、`cmd/mcp`；业务实现主要位于 `pkg/`；数据库模型位于 `internal/models`；前端主应用位于 `web/app`。

## 关键发现

### 1. 项目定位

项目名称为 Code Scalpel，定位是语义代码知识图谱平台。用户可上传 ZIP 源码包，API Server 生成任务，Worker 下载源码并执行多语言分析，结果写入 Neo4j，前端提供项目管理、文件浏览、知识图谱、问答和绘图工作台。

README 记录的基础执行流仍然成立：

用户创建项目与上传源码，经 API Server 和 MinIO 完成源码存储，再由 Worker 从 PostgreSQL 队列领取分析任务，生成 IR 并写入 Neo4j，最后由前端展示图谱与文件树。

### 2. 技术栈

后端:

- Go 1.25 模块 `github.com/quboliu/code-scalpel/backend`
- Gin 负责 HTTP API
- GORM + PostgreSQL 负责业务数据与任务队列
- Neo4j 负责代码知识图谱
- MinIO / S3 负责源码包和生成产物存储
- Tree-sitter、go/packages、SSA 等负责多语言静态分析
- Prometheus client 暴露监控指标
- pgvector 支持 Diagram Sets 向量检索

前端:

- Next.js 14 App Router
- React 18 + TypeScript
- Tailwind CSS + Radix UI + lucide-react
- Zustand 管理认证、任务和助手状态
- TanStack React Query 管理服务端状态
- AntV G6、Monaco Editor、Excalidraw、Mermaid、Viz.js、D2、Plate、Markmap 等支撑图谱、代码、绘图和文档编辑体验

基础设施:

- Docker Compose 编排 PostgreSQL、Neo4j、MinIO、Server、Go/Java/Rust Worker、Generation Worker、Frontend、Prometheus、Grafana、PlantUML、D2 Renderer、Mermaid Renderer
- Worker 默认启用沙箱配置和 seccomp
- Mermaid Renderer 放在 internal 网络，降低渲染服务出网风险

### 3. 后端结构

主要入口:

- `cmd/server/main.go`: API Server 启动、配置加载、PostgreSQL 连接、GORM AutoMigrate、种子数据、Neo4j / MinIO 连接、路由注册和后台任务启动
- `cmd/worker/main.go`: 分析 Worker 与 Generation Worker 共用入口，通过 `WORKER_MODE` 切换模式，通过 `LANGUAGE` 选择分析语言
- `cmd/cli/main.go`: 平台 CLI，支持 auth、config、projects、jobs，同时保留旧版离线分析调用
- `cmd/mcp/main.go`: MCP 服务入口

核心包:

- `pkg/api`: REST API 与服务层，覆盖 auth、project、upload、job、graph、files、agent、advisor、generation、artifact、diagramset、doccollection、workspace、observability 等域
- `pkg/analyzer`: 多语言分析器注册与实现，支持 go、java、python、c、cpp、rust；Go 分析器能力更深，包含 SSA、调用图、数据流等
- `pkg/worker`: 分析任务 Worker，负责队列消费、源码下载、沙箱执行、图谱写入、任务恢复和自动扩缩 Worker 池
- `pkg/graph/neo4j`: Neo4j 客户端、schema / index 迁移、写入器、分析查询和快照
- `pkg/agent`: ReAct / tool-use Agent 引擎，含 provider registry、planner、loop、synthesizer、memory、permission、safety、subagent、streaming 等模块
- `pkg/generation`: 多 Provider LLM 生成、Embedding、任务处理器和渲染逻辑
- `pkg/rag`: 图谱和文件上下文上的检索增强问答
- `pkg/diagramsets`: Diagram Sets 索引、标签、缩略图和后台任务
- `pkg/storage/s3`: MinIO / S3 客户端
- `pkg/queue`: PostgreSQL 队列与 LISTEN/NOTIFY

### 4. API 路由面

API 基础路径为 `/api/v1`，健康检查和指标路径为 `/health`、`/ready`、`/metrics`。主要路由组包括：

- `/auth`: 注册、登录、当前用户
- `/projects`: 项目 CRUD、上传、分析任务、文件树、图谱、生成任务、产物、profile
- `/jobs`: 任务查询
- `/graph`: 图谱数据、包结构、QA、解释、CFG、洞察、书签、分析工具接口
- `/agent`: 会话、流式事件、技能、工具、记忆、Provider、工具路由和策略
- `/advisor`: 全局 AI 助手
- `/diagram-sets`: Diagram Sets CRUD、搜索、版本、缩略图
- `/doc-collections` 与 `/documents`: 文档集合、文档编辑、抽取工作流
- `/observability`: 服务健康与运维概览
- `/draw/chat` 与 `/render/*`: 绘图助手和图表渲染代理

### 5. 前端结构

前端主应用在 `web/app`，源码在 `web/app/src`。

页面域:

- `app/(dashboard)/codesets`: 代码集 / 项目相关页面
- `app/(dashboard)/graph-db`: 图数据库视图
- `app/(dashboard)/draw`: 绘图工作台
- `app/(dashboard)/diagram-sets`: Diagram Sets 管理
- `app/(dashboard)/doc-collections`: 文档集合编辑
- `app/(dashboard)/agent-workbench`: Agent 能力配置和查看
- `app/(dashboard)/tasks`: 任务面板
- `app/login`、`app/register`: 认证入口

组件域:

- `components/file-browser`: 类 IDE 文件浏览器
- `components/graph-renderer` 与 `components/kg-graph`: 图谱渲染
- `components/advisor`: AI 助手
- `components/agent`: Agent 时间线、工具调用、记忆面板等
- `components/doc-collection`: Markdown / Plate / Markmap 文档编辑与展示
- `components/ui`: 基础 UI 组件

前端 API 封装位于 `web/app/src/lib/api.ts`，默认将 `NEXT_PUBLIC_API_URL` 归一化到 `/api/v1`。

### 6. 数据与模型

GORM 模型集中在 `internal/models`，当前覆盖：

- 用户、项目、任务
- Agent 会话与步骤
- Advisor 会话与消息
- Generation Run、上下文项、Artifact、Feedback
- Document Collection 与 Document
- Diagram Set、分类、版本、抽取、索引任务、绑定关系
- Profile 上传、Graph Bookmark、Graph Insight Snapshot
- Skill

PostgreSQL 承载业务状态、队列和 pgvector 数据；Neo4j 承载源码语义图谱；MinIO 承载源码包、生成产物和缩略图等对象。

### 7. 测试与验证资产

仓库中约有 310 个 Go 文件、261 个 TypeScript / TSX 文件、45 个 Go 测试文件和 6 个前端测试文件。测试和验证资产包括：

- `make test` / `make test-unit`: Go 单元测试
- `make test-integration`: 需要 API 与基础设施的集成测试
- `make test-e2e`: 需要完整部署和样例数据的 E2E 测试
- `web/app` 下 `vitest` 前端测试
- `scripts/*smoke*.mjs`: 绘图和浏览器冒烟脚本
- `benchmarks/`: 单元基准、集成基准、k6 压测和容量探索
- `verification_docs/` 与 `docs/change/`: 历史验证和变更闭环记录

### 8. 风险与后续关注点

- 业务域已经明显扩张，`pkg/api/router.go` 聚合了大量依赖和初始化逻辑，后续改动容易造成跨域影响。
- `cmd/server/main.go` 含多段历史迁移和种子逻辑，数据库相关改动需要特别谨慎，属于高风险路径。
- README 和 `docs/PROJECT_OVERVIEW.md` 有些内容与当前 Draw V3 / Diagram Sets / Skill 统一后的代码状态存在时间差，后续做正式文档时应以代码和最新 `docs/change` 为准。
- Worker 同时承担分析任务、图谱写入、洞察预构建、Generation Worker 模式等职责，排查问题时要区分 `WORKER_MODE`、`LANGUAGE`、队列 channel 和指标端口。
- 前端页面域较多，旧项目页面、codesets、graph-db、draw、diagram-sets、doc-collections 之间存在概念重叠，后续 UI 升级前应先统一用户导航和产品术语。

## 是否达标

本次未修改业务代码、配置或数据库结构。已完成项目总览、关键代码路径梳理、技术栈识别、运行拓扑梳理和风险观察。因为任务是代码阅读与分析，没有执行构建、测试或部署；验证方式为直接读取仓库文档、入口文件、路由、配置、部署编排和前端结构。

## 后续建议

如果下一步进入实际 UI upgrade 或功能改动，建议先确定具体目标页面和验收标准，再按 A 级流程补齐 `01-requirements.md`、`02-current-state.md`、`03-design.md`、`04-verification.md` 和 `05-delivery.md`，并将症状级验证或浏览器截图作为验收证据。
