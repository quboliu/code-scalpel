# Code Scalpel Backend

本目录是 Code Scalpel monorepo 的后端，包含 API、分析与生成 worker、CLI、基础设施及可观测性配置。项目总览与统一开发入口见[仓库根 README](../README.md)。

Code Scalpel 是一个面向工程师的多模块工作台：以代码语义分析与图谱为底，向上扩展出文档协同、图表创作、技能与代理、任务编排等能力，提供给团队一个统一的"读代码、写文档、做图、跑流程"的平台。

当前版本：**v1.0**（首个正式发布）。本地统一通过仓库根 `scripts/compose.sh` 拉起服务；不得
绕过路径门禁直接执行会创建容器的 `docker compose` 命令。

![Landing](../docs/assets/screenshots/readme-zh-CN/landing.png)

| 语义图谱（9k 节点 Graph Explorer） | 市场（社区资产货架） |
| --- | --- |
| ![Graph](../docs/assets/screenshots/readme-zh-CN/knowledge-graph.png) | ![Market](../docs/assets/screenshots/readme-zh-CN/market.png) |

| Codeset 列表 | Studio 创作台 | 任务观测 |
| --- | --- | --- |
| ![Codesets](../docs/assets/screenshots/readme-zh-CN/codesets.png) | ![Studio](../docs/assets/screenshots/readme-zh-CN/studio.png) | ![Monitor](../docs/assets/screenshots/readme-zh-CN/tasks.png) |

---

## 1) 模块速览

| 模块 | Web 入口 | 一句话 |
| --- | --- | --- |
| **Code（Codeset）** | `/codesets` | 上传项目 ZIP → 后台多语言 Worker（Go / Java / Rust）解析 → Neo4j 图谱 → 文件浏览 / Q&A / Agent Cards / Profile 等子页面 |
| **Space** | `/codesets/[id]/space` | Codeset 项目空间：查看 / 上传 / 删除项目文件，提供 Cody 项目上下文；编辑跳入 Studio 的项目空间上下文 |
| **Diagrams** | `/diagram-sets`、`/doc-collections` | 图集与文档集管理；后台支持 mermaid / d2 / graphviz / drawio / plantuml / excalidraw 六引擎统一渲染 |
| **Studio** | `/studio`（`/workbench` 为历史兼容重定向） | 正式全局创作工作台：个人草稿 + 项目 Space 切换 + Document / Diagram 类型化 Canvas + AI 协作；Draw 六引擎在 Studio 内提供 |
| **Skills & Tack** | `/tack`（Overview / Skills / Tools / Memory / Hooks / Models；`/skills` 为历史兼容重定向） | Agent 控制台：Skill / Tool / Memory / Hook / 模型配置 |
| **Tasks** | `/tasks`（`/all`、`/agent`、`/services`） | 全局任务观测中心，聚合分析任务、生成任务、Agent 会话等 |

完整页面、API、控制台地址清单：[docs/access-pages.md](docs/access-pages.md)。

---

## 2) 10 分钟 Quickstart

```bash
# 1. 克隆 monorepo + 启动后端栈
git clone git@github.com:quboliu/code-scalpel.git
cd code-scalpel
cp backend/deployments/.env.example backend/deployments/.env
scripts/compose.sh -f backend/deployments/docker-compose.yml up -d
# 等待 API 健康（约 30 秒）

# 2. 验证后端
curl http://localhost:8080/health

# 3. 启动 monorepo 内的前端（默认同源相对路径 /api/v1 调后端）
scripts/compose.sh -f frontend/docker-compose.yml up -d --build
# 开发环境推荐同源边缘反代（Caddy :8000 收敛前后端到单一 origin，天然免 CORS）：
#   deployments/reverse-proxy/dev/Caddyfile，浏览器只访问 http://<host>:8000

# 4. 体验 Code 模块（新用户完整旅程，已有 e2e 钉子）
# 浏览器：注册账号 → Codesets 列表点「New Codeset」弹窗建项目（语言选 rust/go/…）
# → 详情页出现「上传源码压缩包」引导卡 → 拖入任意小型仓库的 .zip（≤100MB）
# → 自动开始语义分析（小型仓库约 20 秒）→ 完成后解锁 Profile / 文件浏览
# → /codesets/[id]/graph 看图谱

# 5. 体验 Space 模块
# 浏览器：/codesets/[id]/space
# 查看 / 上传 / 删除项目文件；需要编辑时从 Space 跳入 /studio 的项目空间上下文

# 6. 体验 Studio / Draw 模块
# 浏览器：/studio 新建 Diagram 草稿（mermaid/d2/…），右侧 AI 面板描述一段流程看生成；
# 源码/Live 视图选中文本可「加入对话」（Cursor 式选区引用）
```

---

## 3) 架构与依赖服务

**核心组件**

- **Frontend (Next.js 14)**：位于 [`../frontend`](../frontend)，单 SPA 容纳全部模块
- **API Server (Go / Gin)**：认证 / Codeset / Space / Diagram / Skills / Agent / Generation / 任务观测 等 15+ 模块
- **Worker (Go)**：多语言代码分析执行器（`LANGUAGE=go|java|rust` 切换运行时）
- **Generation Worker (Go)**：异步生成任务（Profile Card / 文档汇总等），独立 metrics 端口 9094
- **Hocuspocus (Node)**：Space 模块的 Yjs 协同 WebSocket 服务
- **图表渲染 sidecar**：PlantUML / D2 / Mermaid 三个独立渲染容器，Draw V3 统一调度

**存储与基础设施**

| 服务 | 用途 | 默认端口 |
| --- | --- | --- |
| PostgreSQL | 任务队列、业务数据、Space 持久化 | 5433（外） |
| Neo4j | 图谱存储 | 7474（Browser）/ 7687（Bolt） |
| Redis | 缓存与轻量队列 | 6379 |
| MinIO | 源码 ZIP / 上传文件对象存储（可替换为云 S3） | 9000（API）/ 9001（Console） |
| Prometheus | 指标采集 | 9090 |
| Grafana | 监控仪表盘 | 3001 |

**容器内 Go 版本**：统一 `go1.25.5`（go.mod 声明 `go 1.25.0`）。

完整后端 compose 服务清单见 `deployments/docker-compose.yml`。

---

## 4) 术语与命名

- 用户界面统一称 **codeset**（如 `/codesets/...`）
- 后端 API 出于历史兼容仍叫 **project**（如 `POST /api/v1/projects/:id/analyze`）
- 两者指同一对象：codeset = project = 一个代码仓的语义分析项目
- CLI 当前同样使用 `projects` 命令名，未来可能新增 `codesets` 别名
- 仓库根 `skills/` 是本项目**产品内置 skill** —— 由 server 启动时 seed 到 DB，对应 `/skills` 页面给最终用户使用。**不是** Claude Code / Codex 等 dev-time agent 用的 skill（那些走各自的 `.claude/skills/` 等专用路径）。详见 [CLAUDE.md](CLAUDE.md) "关于 skills/ 目录的语义"节

---

## 5) 页面、API 与 CLI 入口

### 5.1 页面入口

按模块速览（第 1 节）找入口；完整列表（含状态：`alive` / `redirect` / `deleted`）：

- [docs/access-pages.md](docs/access-pages.md)
- 路由漂移检测：`scripts/check-routes-drift.sh`

### 5.2 API

API Base: `http://localhost:8080/api/v1`

主要模块及源码位置（每个模块下若干 endpoint）：

| 模块 | URL 前缀 | 源码 |
| --- | --- | --- |
| 认证 | `/auth` | `pkg/api/auth/` |
| Codeset | `/projects`（向用户呈现为 codeset） | `pkg/api/project/` |
| 任务 / 观测 | `/projects/:id/jobs`、`/observability/*` | `pkg/api/job/`、`pkg/api/observability/` |
| 文件 / 图谱 / 上传 | `/projects/:id/files`、`/graph`、`/upload-url` | `pkg/api/files/`、`pkg/api/graph/`、`pkg/api/upload/` |
| Space 协同 | `/projects/:id/workspace/*`、`/projects/:id/space/*` | `pkg/api/space/`、`pkg/api/workspace/` |
| Diagrams | `/diagrams`、`/draw-agent` | `pkg/api/diagramset/`、`pkg/api/drawchat/` |
| Documents | `/document-collections`、`/documents` | `pkg/api/doccollection/` |
| Generation | `/generation` | `pkg/api/generation/` |
| Agent / Skills | `/agent/sessions`、`/agent/skills`、`/projects/:id/agent` | `pkg/api/agent/` |
| Profile / Profile Card | `/projects/:id/profile`、`/projects/:id/space/profile-card/*` | `pkg/api/profile/`、`pkg/api/profilecard/` |
| Artifact / Advisor | `/artifacts`、`/advisor` | `pkg/api/artifact/`、`pkg/api/advisor/` |

路由总注册：`pkg/api/router.go:498` 起。

健康与可观测：

- `http://localhost:8080/health` / `/ready` / `/metrics`

### 5.3 CLI

平台 CLI（位于 `cmd/cli/`）当前**仅覆盖代码分析主链路**：

- `auth`：登录 / 注册 / 当前用户 / 退出
- `projects`：项目 CRUD / 上传 ZIP / 触发分析 / 查询图谱 / 文件树
- `jobs`：查询分析任务
- `config`：CLI 本地配置

**未覆盖** Space / Draw / Skills / Tack / Agent / Generation / Tasks / Doc Collections —— 这些模块目前只能通过 Web 操作。

```bash
make build-cli
./bin/code-scalpel auth login --email admin@codescalpel.local --password Admin123456!
./bin/code-scalpel projects list
./bin/code-scalpel projects upload <project-id> --file ./source.zip
./bin/code-scalpel projects analyze <project-id> --language go --wait
```

完整 CLI 命令：[docs/cli.md](docs/cli.md)。

---

## 6) 配置（S3 / MinIO / LLM）

默认配置走 MinIO，可替换为云对象存储；LLM/Embedding 默认未启用，相关 AI 能力会降级到"未配置 → 显示提示"。

**对象存储**（`.env` 优先 `S3_*`）

```env
# 云对象存储
S3_ENDPOINT=...
S3_PUBLIC_ENDPOINT=...
S3_REGION=...
S3_BUCKET=...
S3_ACCESS_KEY=...
S3_SECRET_KEY=...
S3_USE_SSL=true

# 或本地 MinIO（compose 默认即此配置）
MINIO_ENDPOINT=minio:9000
MINIO_PUBLIC_ENDPOINT=http://localhost:9000
MINIO_BUCKET=codescalpel
MINIO_ACCESS_KEY=admin
MINIO_SECRET_KEY=Admin123456!
MINIO_USE_SSL=false
```

**LLM / Embedding**（不配则关闭对应功能）

真源以 `internal/config/config.go` 的 env tag 为准（下列为常用项；旧文档曾写 `DRAW_AI_*`，代码中并不存在，已废弃勿用）：

```env
# 生成默认 provider / model
GENERATION_DEFAULT_PROVIDER=auto       # 默认 auto
GENERATION_DEFAULT_MODEL=deepseek-chat # 默认 deepseek-chat

# DeepSeek（OpenAI 兼容）
DEEPSEEK_BASE_URL=https://api.deepseek.com
DEEPSEEK_API_KEY=...                    # 或显式设置 DEEPSEEK_API_KEY_FILE；宿主文件放项目 BUILD/secrets

# 其它 provider（按需）：PROVIDER_OPENAI_* / PROVIDER_CLAUDE_* / PROVIDER_QWEN_*
#   / PROVIDER_GLM_* / PROVIDER_MINIMAX_* / CUSTOM_LLM_*（自建 OpenAI 兼容端点）
# Agent 各组件可分别绑定 provider：AGENT_LOOP_PROVIDER / AGENT_PLANNER_PROVIDER 等

# Embedding（RAG 向量；不配则关检索增强）
EMBEDDING_PROVIDER=siliconflow
EMBEDDING_MODEL=BAAI/bge-m3
EMBEDDING_DIMENSIONS=1024               # 代码默认 1024，范围 1..16000
EMBEDDING_SEND_DIMENSIONS=false         # 默认不向上游发送 dimensions；仅 OpenAI text-embedding-3 降维时开启
EMBEDDING_BASE_URL=https://api.siliconflow.cn/v1
EMBEDDING_API_KEY=...
```

未配置时：AI Chat / Skills 执行 / Agent 调用会降级为"模型未配置"提示，其他模块不受影响。

---

## 7) 本地开发与构建

```bash
# 以下命令从仓库根运行。
# 构建全部后端镜像
scripts/compose.sh -f backend/deployments/docker-compose.yml build

# 首次构建 C/C++/Python/Rust worker 会下载 Joern CLI v4.0.548（约 2GB）。
# 下载完成后由 BuildKit cache 复用，后续重建通常不再重新下载。

# 启动后端服务
scripts/compose.sh -f backend/deployments/docker-compose.yml up -d

# 前端部署（默认同源相对路径 /api/v1；跨 origin 场景用 CS_API_URL 运行时注入）
scripts/compose.sh -f frontend/docker-compose.yml up -d --build

# 仅构建 CLI 二进制
make -C backend build-cli

# 启动中间产物可视化页（独立静态站）
make -C backend serve-visualizer    # 或 cd backend/web/visualizer && python3 -m http.server 8000
```

---

## 8) 进一步阅读

- 完整页面 / 控制台 / 端口清单：[docs/access-pages.md](docs/access-pages.md)
- CLI 详细命令：[docs/cli.md](docs/cli.md)
- 项目工作流约定（必读）：[CLAUDE.md](CLAUDE.md)
- 任务级文档（设计 / 验证 / 闭环）：`agentic/tasks/<task-id>/`
- 路由漂移检测脚本：`scripts/check-routes-drift.sh`
