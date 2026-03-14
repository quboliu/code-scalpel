# 现状分析：202603112302-project-overview-next-step-20260311

## 当前功能实现位置

### 1. 可执行入口

- API Server：`cmd/server/main.go`
- 分析 / 生成 Worker：`cmd/worker/main.go`
- CLI：`cmd/cli/main.go`

### 2. 核心后端模块

- HTTP 路由与聚合：`pkg/api/router.go`
- 认证、项目、上传、任务、图谱、文件、模板、生成、artifact、observability：`pkg/api/*`
- 任务执行：`pkg/worker/worker.go`
- 任务队列：`pkg/queue/postgres_queue.go`
- 图谱写入与查询：`pkg/graph/neo4j/*`
- 对象存储：`pkg/storage/s3/*`
- 生成编排：`pkg/generation/*`
- 多语言分析：`pkg/analyzer/*`

### 3. 前端模块

- Next.js App：`web/app`
- Dashboard 页面入口：`web/app/src/app/(dashboard)`
- Studio 页面：
  - `web/app/src/app/(dashboard)/projects/[id]/studio/page.tsx`
  - `web/app/src/app/(dashboard)/projects/[id]/studio/runs/[runId]/page.tsx`
  - `web/app/src/app/(dashboard)/projects/[id]/studio/artifacts/[artifactId]/page.tsx`

## 关键代码路径

### 1. 代码分析主链路

用户上传 ZIP -> API 创建上传地址 -> S3/MinIO 持久化 -> API 创建分析任务 -> Worker 轮询 PostgreSQL -> 下载 ZIP -> 分析器产出 IR -> Neo4j 写图 -> API/前端查询图谱与文件

### 2. 知识生成主链路

Studio 创建 generation run -> API 落库 -> generation worker 执行 -> 调用模型提供方 -> 生成 artifact/report -> Studio 展示 content/report/activity/lineage

### 3. 平台访问与部署路径

- 本地编排：`deployments/docker-compose.yml`
- 构建：`Makefile`
- README 已给出本地访问入口、默认凭据与服务清单

## 数据流 / 调用链

### 1. API 进程

`cmd/server/main.go` 负责：

- 读取配置
- 连接 PostgreSQL
- AutoMigrate 业务模型
- 连接 Neo4j 与 MinIO
- 初始化 Router
- 启动图谱与生成背景任务

### 2. Worker 进程

`cmd/worker/main.go` 负责：

- 加载配置并判断 analysis / generation 模式
- 连接 PostgreSQL / Neo4j / MinIO
- 初始化 queue、graph write limiter、metrics server
- 创建 `pkg/worker.Worker` 并执行轮询处理

### 3. 前端鉴权路径

`web/app/src/app/(dashboard)/layout.tsx` 通过 `useAuthStore.checkAuth()` 在 Dashboard 层做登录态校验与重定向。历史文档显示该路径曾出现深链接守卫竞态，后续已通过浏览器 smoke 覆盖主路径验证。

## 已知问题

### 1. 自动化测试薄弱

- 业务代码目录下几乎没有项目自身的 Go `_test.go`
- 当前测试保障主要依赖：
  - `go build ./...`
  - 前端 `next build`
  - 局部浏览器 smoke
  - 人工 API-first / 页面冒烟

### 2. 关键主链路 smoke 覆盖仍不完整

根据已有闭环文档：

- `202603111000-studio-browser-smoke-automation-20260311` 已覆盖登录、未登录拦截、Studio 主路径与详情页可达
- `202603111010-studio-information-architecture-refactor-20260311` 明确指出 artifact 详情页关键动作尚未逐个纳入 smoke：
  - feedback submit
  - revision submit
  - download click

### 3. 文档存在一定漂移

- 旧 handoff/compass 中“下一步建议”与较新的 API-first / Studio 验证结果存在时间差
- 说明功能推进速度较快，但主线说明文档没有同步完全刷新

### 4. 当前工作区已有无关脏改动

`git status --short --branch` 显示：

- `cmd/cli/platform.go`
- `docs/cli.md`
- `docs/change/202603112048-cli-analyze-force-unchanged-phase1/*`
- `bin/code-scalpel`

这些改动不属于本次总览任务，不应混入提交

## 与本次需求相关的模块、接口、配置、表结构

### 模块

- `cmd/server`
- `cmd/worker`
- `cmd/cli`
- `pkg/api`
- `pkg/worker`
- `pkg/generation`
- `web/app`
- `deployments/docker-compose.yml`

### 关键配置

- `internal/config/config.go`
- 数据库、Neo4j、MinIO、JWT、Sandbox、Worker Pool、Graph Insights、Generation Provider、Observability URL 等均由环境变量驱动

### 表结构

从 `cmd/server/main.go` 的 `AutoMigrate` 可见，当前至少包含：

- `users`
- `projects`
- `jobs`
- `graph_insight_snapshots`
- `template_categories`
- `templates`
- `template_versions`
- `generation_runs`
- `generation_context_items`
- `generation_artifacts`
- `generation_feedback`

## 可能受影响的上下游

如果下一步继续推进 Studio / Generation 主线：

- 上游：模板、run、artifact、feedback、revision API
- 下游：前端 Studio 页面、浏览器 smoke、发布验收流程
- 支撑侧：可观测性、部署脚本、验证文档

## 现状结论

项目已经不是“从 0 到 1”阶段，而是“多条主线已可用，但验证体系明显滞后于功能宽度”的阶段。当前最突出的问题不是功能空白，而是缺少对已上线主链路关键动作的稳定回归保护。
