# 页面访问总表

## 说明

本文档集中维护项目所有可访问 Web 页面、控制台、API 与诊断端点，
以及默认管理员凭据。

适用范围：

- 本地 `docker compose` 部署
- 当前默认地址与默认凭据

**漂移控制**：本文档与 `web/app/src/app/**/page.tsx` 真实路由必须保持一致。
任何新增/删除/重命名前端路由必须同步更新本文档；可用
`scripts/check-routes-drift.sh` 本地校验。

---

## 默认管理员凭据

### Code Scalpel Web

- 登录地址：`http://localhost:3000/login`
- 邮箱：`admin@codescalpel.local`
- 密码：`Admin123456!`
- 由 API Server 启动时通过 `DEMO_USER_*` 环境变量自动创建/刷新

### 基础设施控制台

| 系统 | 地址 | 用户名 | 密码 |
| --- | --- | --- | --- |
| Neo4j Browser | `http://localhost:7474` | `neo4j` | `Admin123456!` |
| MinIO Console | `http://localhost:9001` | `admin` | `Admin123456!` |
| Grafana | `http://localhost:3001` | `admin` | `Admin123456!` |

补充：

- Prometheus `http://localhost:9090` 默认无登录
- 中间产物可视化页 `http://localhost:8000` 默认无登录，需手动
  `make serve-visualizer`

---

## 一、业务页面

默认站点：`http://localhost:3000`

**状态枚举**：`alive` 正常使用；`redirect →` 永久重定向到另一路径；
`deleted` 已删除（保留行用于历史回溯）。所有 `alive` 行的"作用"列同时是
该页面的功能简述。

### 1.1 公共

| 页面 | 地址 | 状态 | 需登录 | 作用 |
| --- | --- | --- | --- | --- |
| 首页 | `/` | alive | 否 | 平台概览与入口（Code / Diagrams / Tack / Workbench / Agent） |
| 登录 | `/login` | alive | 否 | 默认预填管理员账号 |
| 注册 | `/register` | alive | 否 | 创建普通账号 |

### 1.2 Code（Codeset）

| 页面 | 地址 | 状态 | 需登录 | 作用 |
| --- | --- | --- | --- | --- |
| Codeset 列表 | `/codesets` | alive | 是 | 项目列表 / 筛选 / 进入 |
| 新建 Codeset | `/codesets/new` | alive | 是 | 创建新代码分析项目 |
| Codeset 概览 | `/codesets/[id]` | alive | 是 | 概览 + 上传弹窗 + 任务统计 |
| Codeset 分析 | `/codesets/[id]/analysis` | alive | 是 | 分析任务详情 |
| Codeset 图谱 | `/codesets/[id]/graph` | alive | 是 | 知识图谱可视化（G6） |
| Codeset 图谱地图 | `/codesets/[id]/graph/map` | alive | 是 | MapLibre 真地图视图 |
| 图谱 Catalog | `/codesets/[id]/graph/catalog` | alive | 是 | 图谱节点/边的目录视图 |
| Codeset Catalog | `/codesets/[id]/catalog` | alive | 是 | 项目目录 |
| Codeset Explorer | `/codesets/[id]/explorer` | alive | 是 | 项目浏览器 |
| Codeset Insights | `/codesets/[id]/insights` | alive | 是 | 数据洞察 |
| Codeset 术语册 | `/codesets/[id]/lexicon` | alive | 是 | 术语册与符号册浏览 / 导出 |
| Codeset Query | `/codesets/[id]/query` | alive | 是 | 查询入口 |
| 文件浏览 | `/codesets/[id]/files` | alive | 是 | ZIP 内文件树 + 内容 |
| Q&A | `/codesets/[id]/qa` | alive | 是 | 对项目提问 |
| Agent | `/codesets/[id]/agent` | alive | 是 | Agent 入口（卡片视图） |
| Agent Decks | `/codesets/[id]/agent/decks` | alive | 是 | Agent 卡组管理 |
| Agent Run | `/codesets/[id]/agent/run/[slug]` | alive | 是 | 触发某个 Agent 运行 |
| Profile | `/codesets/[id]/profile` | alive | 是 | Profile Card 视图 |
| Artifacts | `/codesets/[id]/artifacts/[artifactId]` | alive | 是 | 生成物详情 |
| Runs | `/codesets/[id]/runs/[runId]` | alive | 是 | 运行/任务详情 |
| Space | `/codesets/[id]/space` | alive | 是 | Markdown 三模式编辑器 + 大纲 + 协同 |
| 上传源码 | `/codesets/[id]/upload` | redirect → `/codesets/[id]` | 是 | 历史路径，上传能力已并入概览页弹窗 |

### 1.3 Diagrams / Doc Collections

| 页面 | 地址 | 状态 | 需登录 | 作用 |
| --- | --- | --- | --- | --- |
| 图集列表 | `/diagram-sets` | alive | 是 | 多图集合管理 |
| 图集详情 | `/diagram-sets/[id]` | alive | 是 | 单图集的图条目 |
| 文档集列表 | `/doc-collections` | alive | 是 | 文档集合 |
| 文档详情 | `/doc-collections/[documentId]` | alive | 是 | 单文档浏览 |
| 社区 Market | `/market` | alive | 是 | 社区已发布资产聚合浏览（codeset/图/文/范式/skill） |
| Studio（Bucket 草稿盘） | `/studio` | alive | 是 | 我的草稿资产清单（type/status/label 筛选） |

### 1.4 Workbench

| 页面 | 地址 | 状态 | 需登录 | 作用 |
| --- | --- | --- | --- | --- |
| Workbench 总览 | `/workbench` | alive | 是 | 工作区入口 |
| Code 工作区 | `/workbench/code` | alive | 是 | 通用代码处理 |
| Doc 工作区 | `/workbench/doc` | alive | 是 | 通用文档处理 |
| Draw V3 | `/workbench/draw` | alive | 是 | 6 引擎统一作图 + AI Chat（mermaid / d2 / graphviz / drawio / plantuml / excalidraw） |

### 1.5 Skills / Tack

| 页面 | 地址 | 状态 | 需登录 | 作用 |
| --- | --- | --- | --- | --- |
| Skills | `/skills` | alive | 是 | Skill 注册中心 |
| Tack 总览 | `/tack` | alive | 是 | Tack 主页 |
| Tack LLM | `/tack/llm` | alive | 是 | LLM 配置 |
| Tack Memory | `/tack/memory` | alive | 是 | 记忆管理 |
| Tack Hooks | `/tack/hooks` | alive | 是 | 事件驱动 Agent 自动化入口 |
| Tack Skills | `/tack/skills` | alive | 是 | Tack 中的 Skill 视图 |
| Tack Tools | `/tack/tools` | alive | 是 | 工具注册 |
| Tack Workflows | `/tack/workflows` | alive | 是 | 工作流编排 |

### 1.6 Tasks（任务观测中心）

| 页面 | 地址 | 状态 | 需登录 | 作用 |
| --- | --- | --- | --- | --- |
| 任务总览 | `/tasks` | alive | 是 | 全局任务概览（KPI + Running + Stalled） |
| 全部任务 | `/tasks/all` | alive | 是 | 全部任务列表（kind/status/language 筛选 + 搜索） |
| Agent 任务 | `/tasks/agent` | alive | 是 | Agent 会话 / 执行统计 |
| 例程管理 | `/tasks/routines` | alive | 是 | 定时例程列表 / 启停 / 手动触发 |
| 例程详情 | `/tasks/routines/[id]` | alive | 是 | 单条例程配置与 Run 历史 |
| Services | `/tasks/services` | alive | 是 | 服务/Worker 健康（占位） |

### 1.7 Assistant

| 页面 | 地址 | 状态 | 需登录 | 作用 |
| --- | --- | --- | --- | --- |
| Assistant | `/assistant` | alive | 是 | AI 助手 |

### 1.8 已删除（历史回溯）

| 页面 | 旧地址 | 状态 | 说明 |
| --- | --- | --- | --- |
| 项目列表 | `/projects` | deleted | 已迁到 `/codesets` |
| 新建项目 | `/projects/new` | deleted | 已迁到 `/codesets/new` |
| 项目详情 | `/projects/:id` | deleted | 已迁到 `/codesets/[id]` |
| 知识图谱 | `/projects/:id/graph` | deleted | 已迁到 `/codesets/[id]/graph` |
| 分析模板 | `/analysis-templates` | deleted | 已并入 `/skills`，旧 redirect 兼容壳已删除 |
| 图谱模板列表 | `/graph-templates` | deleted | 已并入 `/diagram-sets`，旧 redirect 兼容壳已删除 |
| 图谱模板详情 | `/graph-templates/[templateId]` | deleted | 已并入 `/diagram-sets`，旧 redirect 兼容壳已删除 |
| Graph-DB 总览 | `/graph-db` | deleted | 已收敛到 `/codesets` 与 `/codesets/[id]/*` |
| Graph-DB Codeset | `/graph-db/[codesetId]` | deleted | 已收敛到 `/codesets/[id]/explorer` |
| Graph-DB Analysis | `/graph-db/[codesetId]/analysis` | deleted | 已收敛到 `/codesets/[id]/analysis` |
| Graph-DB Catalog | `/graph-db/[codesetId]/catalog` | deleted | 已收敛到 `/codesets/[id]/catalog` |
| Graph-DB Explorer | `/graph-db/[codesetId]/explorer` | deleted | 已收敛到 `/codesets/[id]/explorer` |
| Graph-DB Insights | `/graph-db/[codesetId]/insights` | deleted | 已收敛到 `/codesets/[id]/insights` |
| Graph-DB Q&A | `/graph-db/[codesetId]/qa` | deleted | 已收敛到 `/codesets/[id]/qa` |
| Graph-DB Query | `/graph-db/[codesetId]/query` | deleted | 已收敛到 `/codesets/[id]/query` |
| 文件浏览 | `/projects/:id/files` | deleted | 已迁到 `/codesets/[id]/files` |
| 可观测中心 | `/observability` | deleted | 能力拆到 `/tasks/services` 等任务中心 |

---

## 二、基础设施与管理页面

| 页面 | 地址 | 需登录 | 默认凭据 | 作用 |
| --- | --- | --- | --- | --- |
| Neo4j Browser | `http://localhost:7474` | 是 | `neo4j / Admin123456!` | 图数据库查询与调试 |
| MinIO Console | `http://localhost:9001` | 是 | `admin / Admin123456!` | 对象存储管理 |
| Grafana | `http://localhost:3001` | 是 | `admin / Admin123456!` | 监控仪表盘 |
| Prometheus UI | `http://localhost:9090` | 否 | 无 | 指标与目标状态 |
| 中间产物可视化页 | `http://localhost:8000` | 否 | 无 | CSV / JSON / RDF 中间产物查看（需 `make serve-visualizer`） |

---

## 三、API 与诊断端点

| 端点 | 地址 | 需登录 | 作用 |
| --- | --- | --- | --- |
| API Base | `http://localhost:8080/api/v1` | 部分需 | 业务 API 基础路径 |
| 健康检查 | `http://localhost:8080/health` | 否 | 进程健康状态 |
| 就绪检查 | `http://localhost:8080/ready` | 否 | PostgreSQL / Neo4j 可用性 |
| API Metrics | `http://localhost:8080/metrics` | 否 | Prometheus 抓取指标 |
| Go Worker Metrics | `http://localhost:9091/metrics` | 否 | Go worker 指标 |
| Go Worker Ready | `http://localhost:9091/ready` | 否 | Go worker 就绪 |
| Java Worker Metrics | `http://localhost:9092/metrics` | 否 | Java worker 指标 |
| Java Worker Ready | `http://localhost:9092/ready` | 否 | Java worker 就绪 |
| Rust Worker Metrics | `http://localhost:9093/metrics` | 否 | Rust worker 指标 |
| Rust Worker Ready | `http://localhost:9093/ready` | 否 | Rust worker 就绪 |
| Generation Worker Metrics | `http://localhost:9094/metrics` | 否 | Generation worker 指标（Profile Card / 文档生成等） |
| Hocuspocus | `ws://localhost:1234` | 否 | Space 模块 Yjs 协同 WS（非 HTTP，不可浏览器直接访问） |

---

## 四、快速验证

1. 打开 `http://localhost:3000/login`，确认邮箱密码已默认填入
2. 使用 `admin@codescalpel.local / Admin123456!` 登录 Web
3. 分别访问 Neo4j、MinIO、Grafana，确认凭据可用
4. 访问 `http://localhost:8080/ready`，确认返回 ready
5. 跑 `scripts/check-routes-drift.sh`，确认 `mismatch: 0`
