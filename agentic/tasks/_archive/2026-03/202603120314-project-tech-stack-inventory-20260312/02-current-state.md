# 现状分析

## 当前功能实现位置

- 后端 API Server 入口：`cmd/server/main.go`
- CLI 入口：`cmd/cli/main.go`
- 分析 Worker 入口：`cmd/worker/main.go`
- HTTP 路由装配：`pkg/api/router.go`
- 前端应用：`web/app/`
- 图数据库访问：`pkg/graph/neo4j/`
- 对象存储访问：`pkg/storage/s3/`
- PostgreSQL 连接：`internal/database/postgres.go`
- 多语言分析器：`pkg/analyzer/`
- 生成式能力：`pkg/generation/`
- 容器与本地部署：`deployments/`、`Makefile`

## 关键代码路径

### 后端运行链路

1. `cmd/server/main.go` 负责加载环境配置、连接 PostgreSQL、执行 GORM AutoMigrate、初始化演示账号、连接 Neo4j 与 S3/MinIO。
2. `pkg/api/router.go` 基于 Gin 组装 API 路由、中间件、Prometheus 指标、鉴权和各业务模块服务。
3. `pkg/api/*` 下分别承载认证、项目、上传、图谱、文件、模板、生成、制品、观测等 REST API。

### Worker 运行链路

1. `cmd/worker/main.go` 负责根据 `WORKER_MODE` 和 `LANGUAGE` 启动分析 Worker 或生成 Worker。
2. 分析 Worker 连接 PostgreSQL、Neo4j、S3/MinIO，并通过 `pkg/queue` 拉取任务。
3. 具体分析由 `pkg/analyzer` 注册表派发；Go 语言使用 `pkg/analyzer/golang`，其他语言主要经 `pkg/analyzer/treesitter`。
4. 图谱写入走 `pkg/graph/neo4j`，并受 `pkg/coordination/graph_write_limiter.go` 控制并发。

### 前端运行链路

1. `web/app/package.json` 显示前端基于 Next.js 14、React 18、TypeScript。
2. 路由采用 App Router 目录结构：`web/app/src/app/...`
3. 组件层使用 Tailwind CSS、Radix UI、Zustand、TanStack Query、G6 等。

## 数据流/调用链

### 业务数据

- PostgreSQL 负责用户、项目、任务、模板、生成运行、反馈等业务数据存储。
- ORM 为 GORM，驱动为 `gorm.io/driver/postgres`。

### 图数据

- Neo4j 负责语义图谱存储与查询。
- Go 驱动为 `github.com/neo4j/neo4j-go-driver/v5`。

### 源码与制品对象

- 对象存储通过 MinIO Go SDK 对接，兼容 S3 与 MinIO。
- 源码 ZIP 上传、下载、预签名 URL 均通过 `pkg/storage/s3/client.go` 实现。

### 生成式能力

- `pkg/generation/deepseek.go` 显示已集成 DeepSeek Chat Completions API。
- 相关配置在 `internal/config/config.go` 的 `GenerationConfig` 中定义。

## 已知问题

- 工作区当前存在与本任务无关的脏改动与未跟踪文件，需要避免混入本次交付。
- `.env` 中存在真实 S3 凭据，不适合在最终摘要中原样披露。
- 仓库中无独立后端测试目录，技术栈盘点的验证主要依赖配置与入口文件交叉核对。

## 与本次需求相关的模块、接口、配置、表结构

### 相关模块

- `internal/config/`：环境变量与运行配置
- `internal/models/`：GORM 模型
- `pkg/api/`：HTTP API
- `pkg/analyzer/`：语义分析能力
- `pkg/worker/`：任务消费与执行
- `pkg/graph/neo4j/`：图谱读写
- `pkg/storage/s3/`：对象存储
- `pkg/generation/`：生成式能力
- `web/app/`：Web UI

### 相关配置

- `go.mod`：Go 依赖
- `web/app/package.json`：前端依赖
- `deployments/docker-compose.yml`：运行依赖与服务编排
- `Makefile`：构建、测试与开发命令
- `web/app/next.config.js`、`tailwind.config.js`、`postcss.config.js`、`tsconfig.json`

## 可能受影响的上下游

- 上游：用户对项目架构与技术选型的理解。
- 下游：后续方案评审、环境准备、招聘/交接、二次开发与故障排查。

## 当前技术栈事实归纳

### 语言与运行时

- 后端/CLI/Worker 主语言：Go 1.24（`go.mod`）
- 容器说明文档中提及统一 Go 1.25.5 运行环境（`README.md`）
- 前端：TypeScript、React 18、Next.js 14
- 辅助脚本：Node.js 脚本、少量 Python HTTP Server 用于静态可视化

### 后端框架与库

- HTTP 框架：Gin
- 配置加载：caarlos0/env
- 认证：JWT v5
- ORM：GORM
- 监控：Prometheus Go Client
- 图数据库驱动：Neo4j Go Driver v5
- 对象存储：MinIO Go SDK

### 前端框架与库

- Next.js App Router
- React 18
- TypeScript 5
- Tailwind CSS + PostCSS + Autoprefixer
- Radix UI
- TanStack Query
- Zustand
- Zod
- Lucide React
- Sonner
- AntV G6

### 基础设施

- PostgreSQL 16
- Neo4j 5 Community + APOC
- MinIO
- Prometheus
- Grafana
- Docker Compose
