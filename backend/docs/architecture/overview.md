# Code Scalpel - 全栈语义代码分析平台 完整技术文档

> 面试准备材料 | 最后更新: 2026-04-04

---

## 目录

1. [项目定位与核心价值](#1-项目定位与核心价值)
2. [技术栈全景](#2-技术栈全景)
3. [系统架构总览](#3-系统架构总览)
4. [后端架构详解](#4-后端架构详解)
5. [前端架构详解](#5-前端架构详解)
6. [核心数据流](#6-核心数据流)
7. [代码分析引擎](#7-代码分析引擎)
8. [知识图谱系统](#8-知识图谱系统)
9. [RAG 与智能问答](#9-rag-与智能问答)
10. [AI Agent 系统](#10-ai-agent-系统)
11. [代码生成系统](#11-代码生成系统)
12. [任务调度与队列](#12-任务调度与队列)
13. [数据库设计](#13-数据库设计)
14. [部署与运维](#14-部署与运维)
15. [安全设计](#15-安全设计)
16. [关键设计决策与 Trade-off](#16-关键设计决策与-trade-off)
17. [项目规模与统计](#17-项目规模与统计)
18. [面试高频问题准备](#18-面试高频问题准备)

---

## 1. 项目定位与核心价值

### 一句话定位

**Code Scalpel** 是一个全栈语义代码分析平台，通过将源代码解析为知识图谱，结合 RAG（检索增强生成）和 AI Agent 技术，提供深度代码理解、智能问答、架构洞察和文档生成能力。

### 解决的核心问题

| 传统方案 | Code Scalpel |
|---------|-------------|
| 代码只能 grep 文本搜索 | 语义级别搜索（调用链、继承关系、影响范围） |
| 架构理解依赖人工阅读 | 自动构建知识图谱，可视化呈现 |
| 新人上手周期长 | AI Agent 自主分析代码并回答问题 |
| 技术文档手动撰写 | 基于代码理解的 LLM 自动生成 |
| 静态分析工具孤立 | 统一平台，分析 + 可视化 + 问答 + 生成一站式 |

### 核心功能矩阵

```
                    Code Scalpel Platform
                           │
     ┌─────────────────────┼─────────────────────┐
     │                     │                     │
 代码分析引擎          AI 智能层            前端交互层
     │                     │                     │
 ├─ 多语言解析         ├─ ReAct Agent       ├─ 知识图谱可视化
 ├─ AST/SSA 分析       ├─ RAG 问答          ├─ 代码浏览器
 ├─ 知识图谱构建       ├─ 多 LLM 支持       ├─ 智能问答面板
 ├─ 向量嵌入          ├─ 记忆系统          ├─ Agent 工作台
 └─ 增量更新          ├─ Skill 系统        ├─ 文档模板系统
                      └─ 文档/图表生成      └─ 绘图助手
```

---

## 2. 技术栈全景

### 后端 (Go)

| 类别 | 技术 | 用途 |
|------|------|------|
| Web 框架 | Gin 1.11 | REST API、中间件、SSE 流式 |
| ORM | GORM 1.31 | PostgreSQL 数据访问 |
| 数据库驱动 | pgx 5.6 | PostgreSQL 原生驱动 |
| 图数据库 | Neo4j Go Driver 5.28 | 知识图谱读写 |
| 对象存储 | MinIO Go SDK 7.0 | 源码包、产物存储 |
| 代码解析 | Tree-sitter (Go/Java/Python/Rust/C/C++) | 多语言 AST 解析 |
| Go 深度分析 | go/packages + SSA + call graph | Go 语言高级分析 |
| JWT | golang-jwt 5.3 | 用户认证 |
| 配置管理 | caarlos0/env 10 | 环境变量绑定 |
| 监控 | Prometheus Client 1.23 | 指标暴露 |
| 协议 | Protocol Buffers | IR 中间表示 |
| MCP | modelcontextprotocol/go-sdk 1.4 | AI 工具协议 |

### 前端 (TypeScript/React)

| 类别 | 技术 | 用途 |
|------|------|------|
| 框架 | Next.js 14 (App Router) | SSR + 客户端路由 |
| UI 基础 | React 18 + TypeScript 5.7 | 组件开发 |
| 样式 | Tailwind CSS 3.4 + shadcn/ui | 样式系统 |
| 组件库 | Radix UI | 无障碍原语组件 |
| 状态管理 | Zustand 5.0 | 全局状态（认证、任务、助手） |
| 数据获取 | TanStack React Query 5.62 | 服务端状态同步 |
| 图可视化 | AntV G6 5.0 | 知识图谱渲染 |
| 代码编辑 | Monaco Editor | 代码查看/编辑 |
| 绘图 | Excalidraw 0.18 | 交互式绘图画布 |
| 图表 | Mermaid 11 + Viz.js | 图表渲染 |
| Markdown | react-markdown + remark-gfm | 富文本渲染 |
| 图标 | Lucide React | 图标系统 |

### 基础设施

| 类别 | 技术 | 用途 |
|------|------|------|
| 关系数据库 | PostgreSQL 16 | 业务数据、任务队列 |
| 图数据库 | Neo4j 5 Community + APOC | 代码知识图谱 |
| 对象存储 | MinIO | S3 兼容的文件存储 |
| 监控 | Prometheus + Grafana | 指标采集与可视化 |
| 图表渲染 | PlantUML Server + D2 Renderer | 架构图渲染服务 |
| 容器化 | Docker + Docker Compose | 部署编排 |
| CI/CD | GitHub Actions | 构建/测试/发布 |

### LLM 集成

| 提供商 | 用途 |
|--------|------|
| DeepSeek | 默认推理/生成 |
| OpenAI | 向量嵌入 (text-embedding-3-small) + 备选推理 |
| Anthropic Claude | 高级推理 |
| Qwen (通义千问) | 国内替代 |
| MiniMax | 备选 |
| GLM (智谱) | 备选 |
| 自定义 OpenAI 兼容端点 | 私有化部署 LLM |

---

## 3. 系统架构总览

### 服务拓扑

```
                         ┌──────────────┐
                         │   Frontend   │ :3000
                         │  (Next.js)   │
                         └──────┬───────┘
                                │ REST + SSE
                         ┌──────┴───────┐
                         │  API Server  │ :8080
                         │    (Gin)     │
                         └──┬───┬───┬───┘
                ┌───────────┤   │   ├───────────┐
                │           │   │   │           │
         ┌──────┴──┐  ┌────┴───┴───┴────┐  ┌───┴──────┐
         │PostgreSQL│  │      Neo4j      │  │  MinIO   │
         │  :5432   │  │  :7687 (Bolt)   │  │  :9000   │
         └──────┬───┘  └────────────────┘  └──────────┘
                │ LISTEN/NOTIFY
    ┌───────────┼───────────┬───────────┐
    │           │           │           │
┌───┴───┐  ┌───┴───┐  ┌───┴───┐  ┌───┴──────────┐
│Worker │  │Worker │  │Worker │  │  Generation  │
│  Go   │  │ Java  │  │ Rust  │  │   Worker     │
│ :9091 │  │ :9092 │  │ :9093 │  │    :9094     │
└───────┘  └───────┘  └───────┘  └──────────────┘

┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐
│Prometheus│  │ Grafana  │  │PlantUML  │  │    D2    │
│  :9090   │  │  :3001   │  │  :8180   │  │  :3003   │
└──────────┘  └──────────┘  └──────────┘  └──────────┘
```

### 三个独立进程

| 进程 | 入口 | 职责 |
|------|------|------|
| **API Server** | `cmd/server/main.go` | REST API、SSE 流、WebSocket、Agent 执行、RAG 问答 |
| **Analysis Worker** | `cmd/worker/main.go` | 代码分析、知识图谱写入、嵌入生成 |
| **Generation Worker** | `cmd/worker/main.go` (mode=generation) | LLM 文档/图表生成 |

另有 CLI (`cmd/cli/`) 和 MCP Server (`cmd/mcp/`) 两个辅助入口。

---

## 4. 后端架构详解

### 目录结构

```
├── cmd/
│   ├── server/main.go          # API 服务入口
│   ├── worker/main.go          # Worker 入口（分析/生成两种模式）
│   ├── cli/                    # CLI 工具（传统分析 + 平台管理）
│   └── mcp/main.go             # MCP 协议服务
│
├── internal/                   # 内部包（23 Go 文件）
│   ├── config/                 # 环境变量 → 配置结构体
│   ├── database/               # GORM 连接管理
│   ├── models/                 # 18 个 GORM 数据模型
│   ├── bootstrap/              # 初始化种子数据
│   └── version/                # 构建版本信息
│
├── pkg/                        # 公共包（218 Go 文件，53K+ 行代码）
│   ├── agent/                  # (60 文件) AI Agent 引擎 ★
│   ├── api/                    # (44 文件) HTTP API 层
│   ├── graph/neo4j/            # (5 文件) Neo4j 集成
│   ├── generation/             # (13 文件) LLM 生成系统
│   ├── analyzer/               # (6 文件) 多语言代码分析
│   ├── rag/                    # RAG 检索增强生成管线
│   ├── worker/                 # 任务处理 Worker
│   ├── queue/                  # PostgreSQL 任务队列
│   ├── coordination/           # 跨 Worker 写入协调
│   ├── storage/s3/             # MinIO/S3 客户端
│   ├── sandbox/                # 执行沙箱
│   ├── metrics/                # Prometheus 指标
│   ├── ir/                     # 中间表示（Protobuf）
│   ├── exporter/               # 结果导出
│   └── mcp/                    # MCP 协议
```

### API 路由总览（100+ 端点）

| 路由组 | 前缀 | 核心功能 | 端点数 |
|--------|------|---------|--------|
| Auth | `/auth` | 注册、登录、会话 | 3 |
| Projects | `/projects` | 项目 CRUD | 5 |
| Upload | `/projects/:id` | 文件上传（预签名 URL） | 3 |
| Jobs | `/jobs`, `/projects/:id/jobs` | 分析任务管理 | 2 |
| Graph | `/projects/:id/graph` | 知识图谱查询、QA、洞察 | 15 |
| Agent | `/projects/:id/agent`, `/agent` | Agent 分析、会话、工具 | 30+ |
| Advisor | `/advisor` | 全局 AI 助手 | 6 |
| Generation | `/projects/:id/generation` | 代码生成运行 | 5 |
| Artifacts | `/artifacts` | 生成产物管理 | 10 |
| Templates | `/templates` | 模板 CRUD | 8 |
| Files | `/projects/:id/files` | 文件树与内容 | 2 |
| Observability | `/health`, `/metrics` | 健康检查与监控 | 3 |
| Render | `/render` | PlantUML/D2 图表渲染 | 2 |

### 中间件栈

```
Request → CORS → Logger → Metrics → RateLimit → JWT Auth → Handler
```

- **CORS**: 允许前端跨域
- **Logger**: 请求日志（方法、路径、状态、延迟、IP）
- **Metrics**: Prometheus 请求计数 / 延迟直方图
- **Rate Limit**: 登录/注册接口限流
- **JWT Auth**: Bearer Token 认证（24h 过期）

---

## 5. 前端架构详解

### 目录结构

```
web/app/src/
├── app/                        # Next.js App Router
│   ├── (dashboard)/            # 认证保护的仪表板
│   │   ├── layout.tsx          # 顶部导航 + Advisor 组件
│   │   ├── codesets/           # 代码集管理（核心功能区）
│   │   │   ├── page.tsx        # 项目列表
│   │   │   ├── new/            # 新建项目
│   │   │   └── [id]/           # 项目详情（多子路由）
│   │   │       ├── page.tsx    # 概览仪表板
│   │   │       ├── upload/     # 源码上传
│   │   │       ├── graph/      # 知识图谱（MapLibre 默认 + UA Cards）
│   │   │       ├── files/      # 文件浏览器
│   │   │       ├── space/      # Codeset Space 文档与协同
│   │   │       ├── qa/         # 智能问答 ★
│   │   │       ├── agent/      # Agent 分析 ★
│   │   │       ├── profile/    # 性能分析
│   │   │       └── artifacts/  # 生成产物详情
│   │   ├── tasks/              # 任务中心（5 个 Tab）
│   │   ├── assistant/          # 全屏 AI 助手
│   │   ├── diagram-sets/       # 我的图集与图范式资产
│   │   ├── doc-collections/    # 文档与写作范式资产
│   │   ├── studio/             # Bucket 草稿盘（旧路由名，语义为 Bucket）
│   │   ├── market/             # 社区公开资产
│   │   ├── tack/               # Agent 工坊
│   │   └── workbench/          # 创作工作台
│   ├── login/                  # 登录页
│   └── register/               # 注册页
│
├── components/                 # 组件库
│   ├── layout/                 # 导航、Logo、沉浸模式
│   ├── ui/                     # shadcn/ui 基础组件（15+）
│   ├── advisor/                # AI 助手组件（5 个）
│   ├── file-browser/           # 文件浏览器组件（14 个）
│   ├── drawing-agent/          # 绘图组件（6 个）
│   ├── agent/                  # Agent 推理可视化（6 个）
│   └── graph-renderer/         # 图谱渲染组件
│
├── stores/                     # Zustand 全局状态
│   ├── useAuthStore.ts         # 认证状态
│   ├── useAdvisorStore.ts      # AI 助手对话状态
│   └── useTaskStore.ts         # 任务生命周期管理 ★
│
├── hooks/                      # 自定义 Hook
│   └── useAgentStream.ts       # Agent SSE 流式 Hook
│
└── lib/                        # 工具库
    ├── api.ts                  # API 客户端（2065 行，100+ 接口）
    ├── i18n.tsx                # 国际化（中/英，500+ 翻译键）
    └── utils.ts                # 工具函数
```

### 状态管理架构

```
┌─────────────────────────────────────────────────┐
│              Zustand Stores                      │
│                                                  │
│  useAuthStore    useAdvisorStore    useTaskStore │
│  ├─ user         ├─ messages        ├─ tasks    │
│  ├─ token        ├─ conversationId  ├─ SSE 连接  │
│  └─ login()      ├─ stream state    ├─ cancel() │
│                  └─ sendMessage()   └─ 跨页面持久 │
└─────────────────────────────────────────────────┘
                      │
                React Query (服务端状态)
                      │
            ┌─────────┼─────────┐
            │         │         │
         项目列表   图谱数据   Agent 会话
         (cache)   (cache)    (cache)
```

### 关键前端特性

| 特性 | 实现方式 |
|------|---------|
| SSE 流式响应 | 自定义 AsyncGenerator 消费 + Store 管理 |
| 跨页面任务持久 | Zustand Store 持有 SSE 连接，不随组件卸载断开 |
| 知识图谱可视化 | AntV G6 力导向图 + 层次布局 |
| 代码浏览器 | Monaco Editor + 文件树 + 符号大纲 + 搜索 |
| AI 助手 | 全屏/浮窗双模式，共享对话上下文 |
| 国际化 | 中英双语，Context API 驱动 |

---

## 6. 核心数据流

### 完整生命周期

```
用户上传源码 ZIP
       │
       ▼
┌──────────────────────────────────────────────────────────┐
│ 1. 上传流程                                                │
│    API: GET /upload-url → 预签名 URL                      │
│    Client: PUT → MinIO                                    │
│    API: POST /upload-complete → 计算哈希、更新项目         │
└───────────────────────────┬──────────────────────────────┘
                            │
                            ▼
┌──────────────────────────────────────────────────────────┐
│ 2. 分析任务入队                                            │
│    API: POST /jobs → INSERT INTO jobs (status=pending)    │
│    PostgreSQL: NOTIFY job_ready_{language}                 │
└───────────────────────────┬──────────────────────────────┘
                            │ LISTEN/NOTIFY
                            ▼
┌──────────────────────────────────────────────────────────┐
│ 3. Worker 执行（沙箱内）                                    │
│    SELECT ... FOR UPDATE SKIP LOCKED → 获取任务           │
│    下载 ZIP → 解压 → 语言分析器解析 → IR 中间表示          │
│    ┌──────────────────────────────────────┐               │
│    │ Go: go/packages + SSA + CHA/RTA     │               │
│    │ Java/Rust/Python/C/C++: Tree-sitter │               │
│    └──────────────────────────────────────┘               │
└───────────────────────────┬──────────────────────────────┘
                            │
                            ▼
┌──────────────────────────────────────────────────────────┐
│ 4. 知识图谱写入（Neo4j 三阶段增量）                        │
│    Phase 1: MERGE 节点（函数、类型、包...）                │
│    Phase 2: 重建边（调用、继承、导入...）                   │
│    Phase 3: 标记已删除实体                                 │
└───────────────────────────┬──────────────────────────────┘
                            │
                            ▼
┌──────────────────────────────────────────────────────────┐
│ 5. 向量嵌入生成                                            │
│    提取实体文本 → OpenAI Embedding API → 写回 Neo4j 节点  │
│    (text-embedding-3-small, 1536 维)                      │
└───────────────────────────┬──────────────────────────────┘
                            │
                            ▼
┌──────────────────────────────────────────────────────────┐
│ 6. 用户交互层                                              │
│    ├─ 图谱可视化: GET /graph → 采样节点/边 → G6 渲染      │
│    ├─ 智能问答: POST /qa → RAG 三路检索 → LLM 生成        │
│    ├─ Agent 分析: POST /analyze → ReAct 循环 → SSE 流式   │
│    └─ 文档生成: POST /generation/runs → 模板 + LLM        │
└──────────────────────────────────────────────────────────┘
```

---

## 7. 代码分析引擎

### 多语言支持架构

```go
// pkg/analyzer/analyzer.go — 分析器接口
type Analyzer interface {
    Analyze(ctx context.Context, dir string) (*ir.AnalysisResult, error)
    Language() string
}

// pkg/analyzer/registry.go — 插件式注册
registry.Register("go", golang.NewSSAAnalyzer())
registry.Register("java", treesitter.NewJavaAnalyzer())
registry.Register("python", treesitter.NewPythonAnalyzer())
registry.Register("rust", treesitter.NewRustAnalyzer())
registry.Register("c", treesitter.NewCAnalyzer())
registry.Register("cpp", treesitter.NewCppAnalyzer())
```

### Go 深度分析（SSA 级别）

Go 分析是最深入的，使用 SSA（静态单赋值）形式：

```
源码 → go/packages 加载 → SSA 构建 → 调用图分析 → IR 输出

调用图算法:
├─ CHA  (Class Hierarchy Analysis)  — 基于类型层级
├─ RTA  (Rapid Type Analysis)       — 基于可达类型集合
├─ VTA  (Variable Type Analysis)    — 基于变量类型流
└─ Static                           — 静态调用直接绑定
```

**提取的信息**:
- 函数/方法签名、参数、返回值
- 调用关系（直接调用 + 接口调用 + 闭包调用）
- Goroutine 启动 (LAUNCHES)
- Defer 调用 (DEFERS)
- 字段读写 (READS/WRITES)
- 控制流图 (CFG)
- 接口实现关系 (IMPLEMENTS)

### Tree-sitter 分析（其他语言）

```
源码 → Tree-sitter 解析 → AST 遍历 → IR 节点/边

支持提取:
├─ 包/模块结构
├─ 类/结构体/接口定义
├─ 函数/方法声明
├─ 导入关系
├─ 继承/实现关系
└─ 基本调用关系
```

### IR 中间表示 (Protocol Buffers)

```protobuf
// proto/ir/v1/analysis.proto

message AnalysisResult {
    repeated Node nodes = 1;   // 代码实体
    repeated Edge edges = 2;   // 实体关系
}

// 节点类型: Package, File, Class, Struct, Interface,
//          Function, Method, Variable, Constant, Enum,
//          TypeAlias, Field, Parameter, BasicBlock...

// 边类型: CALLS, IMPORTS, CONTAINS, DEFINES, IMPLEMENTS,
//         EXTENDS, READS, WRITES, CAPTURES, DEFERS,
//         LAUNCHES, CFG_NEXT, CFG_TRUE_BRANCH...
```

---

## 8. 知识图谱系统

### Neo4j 数据模型

**节点标签**: 所有代码实体统一标记为 `Entity`，额外标记具体类型

```
(:Entity:Package   {id, project_id, name, qualified_name, file, start_line, end_line})
(:Entity:Function  {id, project_id, name, qualified_name, signature, file, ...})
(:Entity:Struct    {id, project_id, name, qualified_name, file, ...})
(:Entity:Interface {id, project_id, name, qualified_name, file, ...})
(:Entity:Method    {id, project_id, name, qualified_name, signature, ...})
...
```

**关系类型**: 30+ 种关系

| 类别 | 关系 | 说明 |
|------|------|------|
| 调用 | CALLS, LAUNCHES, DEFERS | 函数调用、goroutine、defer |
| 结构 | CONTAINS, DEFINES, DECLARES | 包含、定义、声明 |
| 类型 | IMPLEMENTS, EXTENDS, ALIASES | 实现、继承、别名 |
| 数据流 | READS, WRITES, CAPTURES | 字段读写、闭包捕获 |
| 控制流 | CFG_NEXT, CFG_TRUE, CFG_FALSE | 控制流图边 |
| 模块 | IMPORTS | 包导入关系 |

### 索引策略

```cypher
// 复合索引 — 按项目快速定位
CREATE INDEX entity_project_id ON :Entity(project_id, id)

// 类型索引 — 按类型查询
CREATE INDEX ON :Function(project_id)
CREATE INDEX ON :Struct(project_id)
CREATE INDEX ON :Interface(project_id)
...

// 全文索引 — 关键词搜索
CREATE FULLTEXT INDEX entity_fulltext
FOR (n:Entity) ON EACH [n.name, n.qualified_name]

// 向量索引 — 语义搜索
CREATE VECTOR INDEX entity_embedding
FOR (n:Entity) ON n.embedding
OPTIONS {indexConfig: {`vector.dimensions`: 1536, `vector.similarity_function`: 'cosine'}}
```

### 三阶段增量写入

```
Phase 1 — MERGE 节点
  MERGE (n:Entity {id: $id, project_id: $pid})
  SET n += $properties, n.last_seen = $version

Phase 2 — 重建边
  DELETE 旧版本活跃边
  CREATE 新版本边

Phase 3 — 标记删除
  MATCH (n:Entity) WHERE n.last_seen < $version
  SET n.status = 'deleted'
```

### 核心分析查询

| 查询 | Cypher 模式 | 用途 |
|------|------------|------|
| 调用热点 | `MATCH ()-[:CALLS]->(f) RETURN f, count(*)` | 最频繁被调用的函数 |
| 循环依赖 | `MATCH path=(p1)-[:IMPORTS*]->(p1)` | 包级别循环依赖 |
| 死代码 | `MATCH (f:Function) WHERE NOT ()-[:CALLS]->(f)` | 未被调用的函数 |
| 影响分析 | `MATCH (caller)-[:CALLS*]->(target)` | 修改某函数的影响范围 |
| 耦合度 | `传入耦合 / (传入 + 传出)` | 包的稳定性指标 |
| 入口函数 | `MATCH (f:Function) WHERE NOT ()-[:CALLS]->(f) AND (f)-[:CALLS]->()` | 无调用者但有调用的函数 |

---

## 9. RAG 与智能问答

### 检索管线架构

```
用户问题
    │
    ▼
┌───────────────────────────────────────┐
│          混合检索（三路并行）            │
│                                       │
│  ┌──────────┐ ┌──────────┐ ┌────────┐│
│  │ 向量检索  │ │ 关键词检索│ │图谱扩展 ││
│  │          │ │          │ │        ││
│  │问题→嵌入 │ │提取标识符│ │Top-K结果││
│  │余弦相似度│ │全文索引  │ │1跳邻居  ││
│  └────┬─────┘ └────┬─────┘ └───┬────┘│
│       └────────┬───┘           │     │
│            RRF 融合排序         │     │
│       └────────────────────────┘     │
└────────────────┬──────────────────────┘
                 │ Top-K 实体
                 ▼
┌───────────────────────────────────────┐
│           上下文组装                    │
│  加载实体源码片段（12KB Token 预算）    │
│  + 图谱结构概要                        │
│  + 对话历史                            │
└────────────────┬──────────────────────┘
                 │
                 ▼
┌───────────────────────────────────────┐
│           LLM 生成回答                  │
│  System Prompt（中英双语）             │
│  + 代码上下文                          │
│  + 用户问题                            │
│  → 流式输出 (SSE)                      │
└───────────────────────────────────────┘
```

### 关键词提取策略

```
用户输入: "gin.Context 的 JSON 方法被哪些 handler 调用了"

提取结果:
├─ 反引号标识符: gin.Context
├─ 驼峰式: JSON
├─ 点分路径: gin.Context
├─ 结构化意图: "调用" → caller 查询
└─ 关键词: gin Context JSON handler
```

### SSE 事件流

```
event: thinking
data: {"reasoning": "正在分析问题..."}

event: tool_start
data: {"tool_name": "search_entities", "reasoning": "搜索相关实体"}

event: tool_result
data: {"output": "[...]", "duration_ms": 125}

event: delta
data: {"content": "根据分析，"}

event: pipeline
data: {"steps": [...], "total_ms": 3200}

event: retrieval
data: {"sources": [{"name": "Context.JSON", "score": 0.92}]}

event: done
data: {"cypher": "MATCH ..."}
```

---

## 10. AI Agent 系统

### ReAct Agent 架构

```
                    ┌──────────────┐
                    │  Agent Engine │
                    │  (engine.go)  │
                    └──────┬───────┘
                           │
              ┌────────────┼────────────┐
              │            │            │
        ┌─────┴─────┐ ┌───┴───┐ ┌─────┴─────┐
        │  Planner  │ │ Loop  │ │Synthesizer│
        │ (fallback)│ │(主循环)│ │ (可选总结) │
        └───────────┘ └───┬───┘ └───────────┘
                          │
              Native Tool Use 或 Planner Mode
                          │
              ┌───────────┼───────────┐
              │           │           │
         ┌────┴───┐ ┌────┴───┐ ┌────┴───┐
         │ 图谱工具│ │ 生成工具│ │ 文件工具│
         │ (19个) │ │  (5个) │ │  (6个) │
         └────────┘ └────────┘ └────────┘
```

### Agent 执行循环

```
Round 1:
  LLM 思考 → 选择工具 → 执行工具 → 获取结果
                                        │
Round 2:                                ▼
  LLM 分析结果 → 选择下一个工具 → 执行 → 获取结果
                                            │
Round N:                                    ▼
  LLM 判断信息充足 → 生成最终回答 → StopReasonEndTurn
                                        │
                                        ▼
                              自动提取记忆（异步）
```

### 工具注册表（19+ 分析工具）

| 工具 | 功能 | 风险等级 |
|------|------|---------|
| `list_packages` | 列出项目包结构 | Low |
| `list_package_contents` | 包内实体列表 | Low |
| `get_entity_detail` | 实体详细信息（签名、位置） | Low |
| `search_entities` | 语义搜索实体 | Low |
| `get_callers` | 查找调用者 | Low |
| `get_callees` | 查找被调用者 | Low |
| `find_call_path` | 两个函数间的调用路径 | Low |
| `get_call_hotspots` | 调用热点排行 | Low |
| `get_implementations` | 接口实现列表 | Low |
| `get_interfaces_of` | 类型实现的接口 | Low |
| `detect_circular_deps` | 循环依赖检测 | Low |
| `get_complexity_report` | 复杂度报告 | Low |
| `get_coupling_report` | 耦合度分析 | Low |
| `get_dead_code` | 死代码检测 | Low |
| `get_impact_report` | 变更影响分析 | Low |
| `graph_statistics` | 图谱统计概览 | Low |
| `search_in_files` | 代码全文搜索 | Low |
| `list_files` | 项目文件列表 | Low |
| `get_file_declarations` | 文件内声明列表 | Low |

### 上下文窗口管理

```
200K Token Context Window
┌──────────────────────────────────────────────┐
│ System Prompt (~2K)                           │
│ Tool Definitions (~5K)                        │
│ Memory Recall (~1K)                           │
│                                               │
│ ┌─ Round 1 ──────────────────────────┐       │
│ │ User Message + Tool Call + Result   │       │
│ └─────────────────────────────────────┘       │
│ ┌─ Round 2 ──────────────────────────┐       │
│ │ User Message + Tool Call + Result   │       │
│ └─────────────────────────────────────┘       │
│              ...                              │
│ ┌─ 当前轮 ────────────────────────────┐      │
│ │ Full context for current reasoning  │       │
│ └─────────────────────────────────────┘       │
│ Reserved Output (~20K)                        │
└──────────────────────────────────────────────┘

压缩策略（当接近窗口限制）:
1. Micro  — 压缩工具输出为摘要
2. Snip   — 裁剪早期轮次的详细内容
3. Truncate — 截断最长的工具结果
4. Summarize — LLM 总结整个对话历史
```

### 记忆系统

```
Agent 会话完成
       │
       ▼
LLM 提取关键发现（最多 3 条）
       │
       ▼
FileMemoryStore.Save()
       │
       ├─ .code-scalpel/memories/{projectId}/{memoryId}.json  (项目级)
       └─ .code-scalpel/memories/_global/{memoryId}.json      (全局级)
       
下次会话:
       │
       ▼
双路记忆召回: Search(projectId) + Search("") 
       │
       ▼
注入到 System Prompt 的 memory_recall 块
```

### Skill 系统

6 个内置 Skill（YAML 定义）：

| Skill | 描述 | 允许的工具 |
|-------|------|-----------|
| `architecture_analyst` | 架构分析师 | list_packages, detect_circular_deps, get_coupling_report... |
| `code_explorer` | 代码探索者 | search_entities, get_callers, get_callees... |
| `impact_assessor` | 变更影响评估师 | get_impact_report, get_callers, find_call_path... |
| `security_auditor` | 安全审计员 | search_in_files, get_entity_detail, list_files... |
| `onboarding_guide` | 新人导师 | list_packages, list_files, graph_statistics... |
| `doc_generator` | 文档生成师 | get_entity_detail, get_callers, list_package_contents... |

Skill 定义格式:
```yaml
---
slug: architecture_analyst
name: 架构分析师
description: 分析项目架构和包依赖
category: analysis
allowed_tools:
  - list_packages
  - detect_circular_deps
  - get_coupling_report
---
你是一位资深的架构分析师...（自由形式的 Prompt）
```

### 全局 Advisor

独立于项目的顶层 AI 助手：
- 可访问所有项目（通过 `list_projects` 平台工具）
- 持久化对话历史（`AdvisorConversation` + `AdvisorMessage` 表）
- 全局记忆（`GlobalMemoryStore`）
- 全屏/浮窗双模式，共享对话上下文

---

## 11. 代码生成系统

### 生成流程

```
用户选择模板 + 项目
       │
       ▼
POST /generation/runs
       │
       ▼
Generation Worker 领取任务 (SELECT...FOR UPDATE)
       │
       ▼
Orchestrator:
  1. 加载模板 (Template + TemplateVersion)
  2. 组装上下文 (Evidence Items from Graph)
  3. 调用 LLM (多提供商支持)
  4. 渲染结果 (Jinja2 模板引擎)
  5. 保存产物 → MinIO (GenerationArtifact)
       │
       ▼
前端查看/下载产物
  ├─ 在线预览 (HTML Report)
  ├─ 下载原文件
  ├─ 版本修订 (Revision)
  └─ 用户反馈 (Rating 1-5)
```

### 多 LLM 提供商

```go
// 提供商接口
type CompletionProvider interface {
    Complete(ctx, request) (CompletionResponse, error)
}

type FunctionCallingProvider interface {
    CompletionProvider
    CompleteWithTools(ctx, request, tools) (Response, error)
}

type StreamingFunctionCallingProvider interface {
    FunctionCallingProvider
    StreamWithTools(ctx, request, tools) (<-chan Event, error)
}

// 已实现的提供商
├─ DeepSeek     (默认)
├─ OpenAI       (GPT-4 系列)
├─ Anthropic    (Claude 系列, 支持 Extended Thinking)
├─ Qwen         (DashScope)
├─ MiniMax
├─ GLM          (ZhipuAI)
└─ OpenAI 兼容  (自定义端点)
```

### 按组件绑定 LLM

```
Agent Loop       → DeepSeek (默认)
Agent Planner    → 可配置不同模型
Agent Synthesizer→ 可配置不同模型
Agent Evaluator  → 可配置不同模型
Generation       → 可配置不同模型
QA               → 可配置不同模型
Embedding        → OpenAI text-embedding-3-small
```

---

## 12. 任务调度与队列

### PostgreSQL 任务队列

```sql
-- 无锁竞争的任务领取（核心 SQL）
SELECT id, project_id, language, ...
FROM jobs
WHERE status = 'pending'
  AND language = $1
  AND (locked_at IS NULL OR locked_at < NOW() - INTERVAL '10 minutes')
ORDER BY created_at ASC
LIMIT 1
FOR UPDATE SKIP LOCKED;
```

**设计要点**:
- `FOR UPDATE SKIP LOCKED` 避免锁竞争
- `locked_at` 超时检测（10 分钟）实现故障恢复
- `attempts` 计数 + 最大重试 3 次
- 心跳机制（30 秒更新 `locked_at`）

### 事件驱动唤醒

```
API Server                  Worker Pool
    │                           │
    │ INSERT INTO jobs          │
    │ NOTIFY job_ready_go  ───► │ LISTEN job_ready_go
    │                           │ → 立即唤醒处理
    │                           │
    │ (无 NOTIFY 时)            │ → 30 秒轮询兜底
```

### Neo4j 写入协调

```
Worker A                    Worker B
    │                           │
    │ 申请 Advisory Lock        │
    │ pg_try_advisory_lock(ns,0)│ pg_try_advisory_lock(ns,0)
    │ ✅ 获得锁                 │ ❌ 等待（轮询）
    │ 写入 Neo4j               │
    │ 释放锁                    │ ✅ 获得锁
    │                           │ 写入 Neo4j
```

- 使用 PostgreSQL Advisory Lock 而非 Neo4j 自身锁
- 可配置最大并发写入数（默认 1）
- 避免 Neo4j 在高并发写入时性能退化

### Worker 池管理

```
Pool Config:
  MinWorkers: 2 (Go), 1 (Java/Rust)
  MaxWorkers: 4 (Go), 2 (Java/Rust)
  ScaleInterval: 5s

自动扩缩:
  if queueDepth > activeWorkers → scale up
  if queueDepth < activeWorkers × 0.5 → scale down
  Never below MinWorkers
```

---

## 13. 数据库设计

### ER 模型（核心表）

```
┌─────────┐     ┌──────────┐     ┌─────────┐
│  User   │────<│ Project  │────<│   Job   │
│         │     │          │     │         │
│ id (PK) │     │ id (PK)  │     │ id (PK) │
│ email   │     │ owner_id │     │ proj_id │
│ pass_h  │     │ name     │     │ status  │
│ display │     │ language │     │ lang    │
└─────────┘     └────┬─────┘     │ attempts│
                     │           └─────────┘
                     │
        ┌────────────┼────────────┐
        │            │            │
┌───────┴──┐  ┌─────┴────┐  ┌───┴──────────┐
│AgentSess │  │GenRunning │  │  CardDeck    │
│          │  │           │  │              │
│ id (PK)  │  │ id (PK)   │  │ id (PK)     │
│ proj_id  │  │ proj_id   │  │ slug (uniq) │
│ user_id  │  │ template  │  │ cards (JSON)│
│ task_type│  │ provider  │  │ visibility  │
│ strategy │  │ status    │  └──────────────┘
│ status   │  │ artifact  │
│ result   │  └─────┬─────┘
│ metrics  │        │
└────┬─────┘  ┌─────┴──────┐
     │        │  Artifact   │
┌────┴────┐   │             │
│AgentStep│   │ id (PK)     │
│         │   │ run_id      │
│ id (PK) │   │ title       │
│ sess_id │   │ object_key  │
│ step_num│   │ status      │
│ tool_nm │   │ version_no  │
│ input   │   │ parent_id   │
│ output  │   └─────────────┘
└─────────┘

┌────────────────┐   ┌──────────────────┐
│  Template      │   │ AdvisorConvers.  │
│                │   │                  │
│ id, kind, slug │   │ id, user_id      │
│ engine, status │   │ topic, status    │
│ category_id    │←──│                  │
│ latest_ver_no  │   └────────┬─────────┘
└───────┬────────┘            │
        │              ┌──────┴─────────┐
┌───────┴────────┐     │ AdvisorMessage │
│ TemplateVersion│     │                │
│                │     │ id, conv_id    │
│ id, tmpl_id    │     │ role, content  │
│ version_no     │     └────────────────┘
│ prompt, schema │
└────────────────┘
```

### 关键设计决策

| 决策 | 理由 |
|------|------|
| UUID 主键 | 分布式友好，无自增冲突 |
| JSONB 字段 | 灵活 Schema（agent input/result、cards、config） |
| 软删除 | 用户/项目可恢复，审计友好 |
| Advisory Lock | 比行锁更轻量，跨表协调 Neo4j 写入 |
| SKIP LOCKED | 无阻塞任务领取，高吞吐 |
| 可空 ProjectID | 支持全局 Agent（Advisor）不绑定项目 |

---

## 14. 部署与运维

### Docker 服务矩阵

| 服务 | 镜像 | 端口 | 资源 | 用途 |
|------|------|------|------|------|
| postgres | postgres:16-alpine | 5433 | - | 业务数据库 |
| neo4j | neo4j:5-community | 7474, 7687 | - | 知识图谱 |
| minio | minio/minio | 9000, 9001 | - | 对象存储 |
| server | code-scalpel-server | 8080 | distroless | API 服务 |
| worker (Go) | code-scalpel-worker | 9091 | seccomp | Go 分析 |
| worker (Java) | code-scalpel-worker | 9092 | seccomp | Java 分析 |
| worker (Rust) | code-scalpel-worker | 9093 | seccomp | Rust 分析 |
| generation-worker | code-scalpel-worker | 9094 | - | LLM 生成 |
| frontend | code-scalpel | 3000 | - | Web UI |
| prometheus | prom/prometheus:v2.48 | 9090 | - | 指标采集 |
| grafana | grafana/grafana:10.2 | 3001 | - | 指标可视化 |
| plantuml-server | plantuml-server:jetty | 8180 | - | PlantUML 渲染 |
| d2-renderer | code-scalpel-d2 | 3003 | - | D2 渲染 |
| memory-init | alpine | - | 一次性 | Volume 权限初始化 |

### CI/CD 流水线

```
Push to main:
  ├─ Go Lint (golangci-lint)
  ├─ Go Test (race detection)
  ├─ Agent Eval Tests
  ├─ Go Build (server + worker + cli)
  ├─ Frontend Check (lint + test + build)
  └─ Docker Publish → GHCR (3 images)

Weekly Security:
  ├─ go vet + govulncheck
  ├─ npm audit
  └─ Trivy container scan

Tag v*:
  └─ Release → GHCR (semver tags) + GitHub Release
```

### 监控告警

```
Prometheus 采集目标:
  ├─ api-server:8080/metrics
  ├─ worker-go:9091/metrics
  ├─ worker-java:9091/metrics
  ├─ worker-rust:9091/metrics
  └─ generation-worker:9094/metrics

关键指标:
  ├─ http_requests_total (按路由/状态码)
  ├─ http_request_duration_seconds (P50/P95/P99)
  ├─ job_queue_depth (按语言)
  ├─ job_processing_duration_seconds
  ├─ generation_runs_total (按状态)
  ├─ agent_sessions_total (按类型)
  └─ build_info (版本追踪)
```

---

## 15. 安全设计

### 认证授权

- **JWT Bearer Token**: 24 小时过期，HS256 签名
- **密码哈希**: bcrypt
- **Rate Limiting**: 登录/注册接口限流
- **CORS**: 配置允许的来源

### Worker 沙箱

```
安全层级:
  Layer 1 — Seccomp Profile (38 系统调用被阻止)
            mount, ptrace, reboot, bpf, kexec...
  
  Layer 2 — 资源限制
            CPU: 300s, Memory: 2GB, Files: 1024
  
  Layer 3 — 超时控制
            5 分钟硬超时
  
  Layer 4 — 非 root 运行
            distroless:nonroot (UID 65532)
```

### 数据安全

- 预签名 URL 访问对象存储（1 小时过期）
- 数据库连接 SSL 可配置
- API Key 通过环境变量/文件注入（不硬编码）

---

## 16. 关键设计决策与 Trade-off

### 1. PostgreSQL 作为任务队列（而非 Redis/RabbitMQ）

**选择**: `SELECT ... FOR UPDATE SKIP LOCKED`

**优势**: 无额外基础设施、事务一致性、LISTEN/NOTIFY 实时通知

**劣势**: 极高吞吐场景不如专用 MQ

**理由**: 分析任务吞吐量在百级/小时，PostgreSQL 完全足够，减少运维复杂度

### 2. Neo4j 存储知识图谱（而非 PostgreSQL + 递归 CTE）

**选择**: 专用图数据库

**优势**: 多跳遍历性能远超关系数据库、Cypher 查询语言表达力强、原生向量索引

**劣势**: 多一个有状态服务、写入需要协调

**理由**: 代码分析的核心是关系遍历（调用链、依赖树、影响范围），图数据库是自然选择

### 3. 文件系统记忆存储（而非数据库）

**选择**: FileMemoryStore (JSON 文件)

**优势**: 零依赖、易调试、Docker Volume 持久化

**劣势**: 无事务保证、搜索能力弱

**理由**: 记忆条目量小（百级），全量扫描 + 内存过滤足够，避免增加 DB 模型复杂度

### 4. SSE 流式传输（而非 WebSocket）

**选择**: Server-Sent Events

**优势**: HTTP/1.1 兼容、无需连接升级、CDN 友好、自动重连

**劣势**: 单向通信、浏览器连接数限制

**理由**: Agent 执行是服务端单向推送，无需双向通信；SSE 更简单可靠

### 5. 多 Worker 进程（而非单体 goroutine 池）

**选择**: 每语言独立 Docker 容器

**优势**: 语言运行时隔离、独立扩缩容、故障域隔离

**劣势**: 资源占用更高

**理由**: 不同语言分析器依赖不同运行时（Go 需要 GOROOT, Java 需要 JDK），进程隔离是必要的

### 6. Zustand（而非 Redux/Context）

**选择**: Zustand 轻量状态管理

**优势**: 极简 API、无 Provider 嵌套、支持 persist 中间件、可在组件外使用

**劣势**: 生态不如 Redux 丰富

**理由**: 状态需求集中在 3 个 Store，Zustand 的简洁性比 Redux 的形式化更有价值；SSE 连接管理需要在组件外操作 Store

### 7. 单体 + 多 Worker 进程（而非微服务）

**选择**: 单体 API Server + 按语言独立容器化的 Worker 池

**当前架构的准确描述**:

```
┌─────────────────────────────────────────────────────────┐
│ 单体 API Server (一个 Go 二进制)                          │
│   包含: Auth, Project, Graph, Agent, Advisor,           │
│         Generation, Template, Upload, QA 等全部业务域     │
└───────────────────────┬─────────────────────────────────┘
                        │ 共享 PostgreSQL + Neo4j + MinIO
    ┌───────────────────┼───────────────────┐
    │                   │                   │
┌───┴────┐  ┌──────────┴┐  ┌──────────────┐
│Worker  │  │Worker     │  │ Generation   │
│Go/Java │  │Rust       │  │ Worker       │
│(同一二进制│  │(同一二进制) │  │(同一二进制)   │
│不同配置) │  │           │  │              │
└────────┘  └───────────┘  └──────────────┘
```

**为什么不拆微服务**:

1. **团队规模不匹配**: 单人/小团队项目，拆成微服务意味着维护多套仓库、多条 CI/CD 流水线、多个版本矩阵，运维负担远大于收益。微服务的首要驱动力是组织扩展（多团队独立开发/部署），当前不存在此需求
2. **领域边界不稳定**: Agent、Skill、Advisor、记忆系统都是近期快速迭代新增的功能，一旦拆成独立服务，跨服务重构成本从"改几个文件"变成"改接口协议 + 联调 + 版本兼容"
3. **数据强耦合**: 一次 Agent 分析横跨 PostgreSQL（Session/Steps） + Neo4j（15+ 种 Cypher 查询） + MinIO（源码文件） + LLM API + FileSystem（记忆）。拆分后要么每个服务都连所有存储（等于没拆），要么引入大量服务间 RPC 把本地调用变成网络 roundtrip
4. **瓶颈不在单体**: 真实瓶颈（Neo4j 写入并发、LLM 调用延迟、多语言运行时隔离）已分别通过 Advisory Lock、异步流式、Worker 容器化解决，不需要微服务架构来解决

**如果未来需要演进**:

| 演进信号 | 拆分策略 |
|---------|---------|
| 团队 > 5 人按功能域分组 | 按已有进程边界拆（Server / Worker / Generation） |
| QA 请求量远超 Agent | 图谱查询层独立为服务，加缓存层 |
| 分析引擎需改用 Rust 重写 | Worker 已经是独立进程，天然可替换 |
| 部署耦合导致发布受阻 | 优先考虑模块化单体（module monolith），而非直接跳到微服务 |

**最可能的第一刀**: 将 Neo4j 图谱查询层独立为 Graph Query Service——它是 QA 和 Agent 共同的 IO 密集型依赖，独立后可以加缓存、独立扩容、独立优化查询性能

---

## 17. 项目规模与统计

### 代码量

| 维度 | 数值 |
|------|------|
| Go 项目文件 | 247 个 (cmd/ + pkg/ + internal/) |
| Go 项目代码行 | ~53,000 行 |
| 前端 TS/TSX 文件 | 158 个 |
| 前端代码行 | ~24,770 行 |
| API 端点数 | 100+ |
| Agent 工具数 | 19+ |
| 数据库模型 | 18 个 |
| 数据库迁移 | 10 对 (up/down) |
| Docker 容器 | 14 个（应用 + 基础设施 + 监控 + 渲染） |
| 支持语言 | 6 种 (Go, Java, Python, Rust, C, C++) |
| LLM 提供商 | 7+ (DeepSeek, OpenAI, Claude, Qwen, MiniMax, GLM, Custom) |
| 内置 Skill | 6 个 |
| 国际化键 | 500+ (中/英) |
| Git 提交数 | 351 |

### 核心文件（面试时可能被深挖的）

| 文件 | 行数 | 重要性 |
|------|------|--------|
| `pkg/agent/engine.go` | 1,319 | Agent 引擎核心 |
| `pkg/agent/loop.go` | 1,216 | Agent 执行循环 |
| `pkg/graph/neo4j/client.go` | 3,006 | Neo4j 全部操作 |
| `pkg/api/router.go` | ~500 | 路由总装配 |
| `web/app/src/lib/api.ts` | 2,065 | 前端 API 客户端 |
| `web/app/src/lib/i18n.tsx` | ~1,500 | 国际化定义 |
| `pkg/worker/worker.go` | 658 | Worker 主循环 |
| `pkg/rag/pipeline.go` | ~300 | RAG 管线 |

---

## 18. 面试高频问题准备

### 架构设计类

**Q: 为什么选择 Neo4j 而不是用 PostgreSQL 的递归 CTE 做图查询？**

A: 代码分析的核心需求是多跳关系遍历（调用链可达数十跳）。PostgreSQL 递归 CTE 在深度遍历时性能急剧下降（指数级开销），而 Neo4j 的原生索引邻接存储保证恒定的邻居访问时间。此外 Neo4j 5 原生支持向量索引，可以直接在图节点上存储嵌入向量，RAG 检索无需额外 Pinecone/Milvus。

**Q: 为什么用 PostgreSQL 做任务队列而不是 Redis/RabbitMQ？**

A: 代码分析任务吞吐量在百级/小时，不需要 Redis 的极高吞吐。`SELECT FOR UPDATE SKIP LOCKED` 提供了无锁竞争的原子领取，配合 `LISTEN/NOTIFY` 实现毫秒级任务通知。最大优势是减少基础设施依赖——任务状态和业务数据在同一数据库中，事务一致性天然保证。

**Q: Agent 的上下文窗口管理怎么做的？**

A: 四级渐进压缩策略：(1) Micro — 压缩工具输出为关键信息摘要；(2) Snip — 裁剪早期轮次的详细内容，保留结论；(3) Truncate — 截断最长的单条工具结果；(4) Summarize — 用 LLM 总结整段对话历史为精华。每轮开始前检查 token 用量，按需触发最小侵入性的压缩。保留 20K token 给输出生成。

**Q: 为什么不用微服务架构？什么时候该拆？**

A: 当前采用单体 API Server + 多 Worker 进程架构。不拆微服务有四个原因：(1) 团队规模小，微服务的首要驱动力是组织扩展，不存在多团队独立发布的需求；(2) 领域边界还在快速演进，Agent/Skill/Advisor 都是近期新增模块，跨服务重构成本远高于单体内重构；(3) 数据强耦合——一次 Agent 调用横跨 PostgreSQL + Neo4j + MinIO + LLM + FileSystem，拆了要么每个服务连所有存储（等于没拆），要么大量 RPC roundtrip；(4) 真实瓶颈（写入并发、LLM 延迟、运行时隔离）已通过 Advisory Lock、异步流式、Worker 容器化解决。如果未来需要拆分，第一刀最可能切的是 Neo4j 图谱查询层——它是 QA 和 Agent 共同的 IO 密集型依赖，独立后可以加缓存和独立扩容。

### 工程实践类

**Q: 多 Worker 之间如何避免 Neo4j 写入冲突？**

A: 使用 PostgreSQL Advisory Lock（`pg_try_advisory_lock(namespace, slot)`），而非 Neo4j 自身锁。原因是 Neo4j 的写事务在高并发时容易死锁。Advisory Lock 是轻量的、可轮询的、可配置并发度的。默认 max_concurrency=1 保证串行写入。选择 PostgreSQL 的 Advisory Lock 而非分布式锁（如 Redis），是因为 PostgreSQL 已经是基础设施之一，无需引入额外依赖。

**Q: SSE 流式传输在用户导航离开后如何处理？**

A: 两种场景不同处理。Agent 任务后端使用 `context.Background()` 独立运行，不受 SSE 连接断开影响——前端通过全局 Zustand Store 管理 SSE 连接，导航不触发 abort，返回后可重连。QA 任务的 SSE 连接本身就是计算的生命周期（POST 请求），必须保持连接——Store 在组件卸载后仍持有 fetch reader，消息持续累积到 Store 状态中。

**Q: RAG 的三路检索如何融合排序？**

A: 使用 RRF (Reciprocal Rank Fusion)，公式为 `score(d) = Σ 1/(k + rank_i(d))`，其中 k=60。三路检索（向量语义、全文关键词、图谱邻居扩展）各自返回 Top-K 候选，RRF 综合排序后取最终 Top-K。图谱扩展使用向量检索 Top 结果的 1-hop 邻居（CONTAINS、CALLS、IMPLEMENTS），补充结构上下文。

### 技术深度类

**Q: Go SSA 分析比 AST 分析强在哪里？**

A: SSA 形式将代码转化为静态单赋值中间表示，核心优势：(1) 调用图精度——通过 RTA/VTA 算法解析接口调用的实际目标，AST 只能看到静态类型；(2) 数据流分析——SSA 的 φ 节点显式表达控制流合并，可以精确追踪变量的读写流向；(3) 死代码消除——SSA 自然识别不可达代码块；(4) 闭包/goroutine 分析——SSA 显式建模 CAPTURES 和 LAUNCHES 关系。代价是分析时间更长（需要完整类型检查），所以对其他语言退回 Tree-sitter AST 级别。

**Q: 知识图谱的增量更新怎么实现的？**

A: 三阶段策略。Phase 1: MERGE 节点——使用 `MERGE ON (id, project_id)` 幂等写入，更新 `last_seen` 版本号。Phase 2: 重建边——删除上一版本的活跃边，创建新版本边（边不做 MERGE，因为边的变化率高于节点）。Phase 3: 标记删除——`last_seen < 当前版本` 的节点标记为 deleted 而非物理删除，保留历史追溯能力。快照系统记录每次分析的版本元数据。

**Q: 前端 Zustand Store 如何管理 SSE 连接生命周期？**

A: SSE 连接以 `AbortController` 形式存在于 Store 外部的 `Map<taskId, AbortController>` 中（不可序列化，不进入 Store state）。Store 的 `startQATask()` 启动 fetch + readSSE 循环，通过 `set()` 将事件数据写入 Store state。组件卸载时不调用 `abort()`——只有用户主动点击"停止"才触发 `cancelTask()` → `controller.abort()`。`cleanupCompleted()` 定期清理 30 分钟前的已完成任务，防止内存泄漏。
