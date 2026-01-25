# 项目重构任务清单

根据 REFACTORING_PLAN.md 的 M1, M2, M3 里程碑，将现有 CLI 工具重构为可扩展的包结构，支持多语言分析、标准 IR 和容器化部署。

## 命名规范

遵循企业级 Go 项目命名惯例（参考 Kubernetes、Prometheus、Grafana）：
- `pkg/exporter/` - 输出导出器
- `pkg/analyzer/golang/` - Go 语言分析器
- `pkg/analyzer/java/` - Java 语言分析器
- `pkg/ir/` - 标准 IR 转换器
- `deployments/docker/` - 容器化配置

---

## 阶段一：M1 - 项目结构重组 ✅ (已完成)

[所有任务已完成]

---

## 阶段二：M2 - 标准 IR 定义 ✅ (已完成)

[所有任务已完成]

---

## 阶段三：M3 - 容器化 ✅ (已完成)

### Dockerfiles
- [x] 创建 `deployments/docker/Dockerfile.cli` - CLI 工具
- [x] 创建 `deployments/docker/Dockerfile.worker-go` - Go 分析 Worker (含 Go 工具链)
- [x] 创建 `deployments/docker/Dockerfile.worker-java` - Java 分析 Worker (基于 Debian)

### Worker 服务化
- [x] 改造 `cmd/worker-go` 支持 `TARGET_DIR` 环境变量
- [x] 改造 `cmd/worker-java` 支持 `TARGET_DIR` 环境变量
- [x] 验证 Worker 本地运行正常

### 编排
- [x] 创建 `deployments/docker-compose.yml`
- [x] 定义 `cli`, `worker-go`, `worker-java` 服务
- [x] 配置 volume 挂载和环境变量

---

## 阶段四：M4 - Core API 骨架 ✅ (已完成)

### 基础设施层
- [x] 创建 `internal/config/` - 配置管理
- [x] 创建 `internal/database/` - PostgreSQL 连接
- [x] 创建 `internal/models/` - GORM 数据模型 (User, Project, Job)
- [x] 创建 `scripts/migrations/` - SQL 迁移脚本

### 存储客户端
- [x] 创建 `pkg/graph/neo4j/client.go` - Neo4j 客户端
- [x] 创建 `pkg/storage/s3/client.go` - MinIO/S3 客户端

### API 模块
- [x] 创建 `pkg/api/middleware/` - 日志、CORS、JWT 中间件
- [x] 创建 `pkg/api/auth/` - 注册/登录/JWT
- [x] 创建 `pkg/api/project/` - 项目 CRUD
- [x] 创建 `pkg/api/job/` - 任务提交与查询
- [x] 创建 `pkg/api/upload/` - S3 预签名 URL
- [x] 创建 `pkg/api/graph/` - 图数据查询

### 服务入口
- [x] 创建 `pkg/api/router.go` - 路由注册
- [x] 重写 `cmd/server/main.go` - Gin 服务启动
- [x] 健康检查端点 `/health`, `/ready`

### Docker 更新
- [x] 更新 `deployments/docker-compose.yml` - 添加 PostgreSQL, Neo4j, MinIO
- [x] 创建 `deployments/docker/Dockerfile.server`
- [x] 更新 `Makefile` - 添加 docker-up, run-server 命令

### 验证
- [x] 代码编译通过 (`go build ./...`)
- [x] 集成测试通过 (注册→登录→创建项目)

---

## 阶段五：M5 - 前端 MVP ✅ (已完成)

### 项目初始化
- [x] Next.js 14 项目 (`web/app/`)
- [x] TailwindCSS 配置
- [x] 核心依赖 (G6, Zustand, React Query)

### 认证流程
- [x] API 客户端 `lib/api.ts`
- [x] Zustand 认证状态 `stores/useAuthStore.ts`
- [x] 登录/注册页面

### 项目管理
- [x] 项目列表、创建、详情页面
- [x] Dashboard 布局 (Header, 路由保护)

### 文件上传与分析
- [x] S3 预签名上传页面
- [x] 任务状态轮询

### 图可视化
- [x] G6 图渲染页面
- [x] 缩放/拖拽/图例

### 验证
- [x] TypeScript + Next.js 构建通过

---

## 阶段六：M6 - 端到端集成 ✅ (已完成)

### PostgreSQL 任务队列
- [x] `pkg/queue/postgres_queue.go` - SKIP LOCKED 模式

### Neo4j 图写入
- [x] `pkg/graph/neo4j/writer.go` - IR 结果写入

### Worker 服务化
- [x] `pkg/worker/worker.go` - 轮询任务处理
- [x] `pkg/worker/analyzer_go.go` - Go 分析器
- [x] `cmd/worker-go/main.go` - 服务入口

### 端到端验证 ✅
- [x] 完整流程: 注册 → 登录 → 创建项目 → 上传 → 分析 → 查看图
- [x] 图数据查询: 3 节点, 2 边

---

## 阶段七：M7 - Worker 沙箱化 ✅ (已完成)

### 沙箱接口与配置
- [x] `internal/config/config.go` - 添加 SandboxConfig
- [x] `pkg/sandbox/sandbox.go` - 沙箱接口定义

### Phase 1: Go 资源限制
- [x] `pkg/sandbox/process_linux.go` - rlimit 限制
- [x] `pkg/sandbox/process_other.go` - 非 Linux 回退

### Phase 2: Docker seccomp
- [x] `pkg/sandbox/container.go` - 容器沙箱
- [x] `deployments/seccomp/worker-seccomp.json` - seccomp profile
- [x] `docker-compose.yml` - security_opt 配置

### 验证 ✅
- [x] Go 编译通过
- [x] `SANDBOX_MODE=process` 测试通过

---

## 阶段八：M9 - 可观测性 ✅ (已完成)

### Prometheus 指标
- [x] `pkg/metrics/metrics.go` - 指标定义
- [x] `pkg/api/middleware/metrics.go` - HTTP 中间件
- [x] Worker 任务指标埋点

### Docker 基础设施
- [x] `deployments/prometheus/prometheus.yml`
- [x] `deployments/grafana/provisioning/...`
- [x] `deployments/grafana/dashboards/code-scalpel.json`

### 验证 ✅
- [x] /metrics 端点返回 codescalpel_* 指标

---

## 阶段九：M8 - 多语言支持 ✅ (已完成)

### 分析器框架
- [x] `pkg/analyzer/analyzer.go` - 接口定义
- [x] `pkg/analyzer/registry.go` - 分析器注册表
- [x] `pkg/analyzer/treesitter/parser.go` - Tree-sitter 封装

### 语言分析器 (6种语言)
- [x] Go (`treesitter/go.go`)
- [x] Java (`treesitter/java.go`)
- [x] Python (`treesitter/python.go`)
- [x] C (`treesitter/c.go`)
- [x] C++ (`treesitter/cpp.go`)
- [x] Rust (`treesitter/rust.go`)

### 验证 ✅
- [x] 使用官方 tree-sitter 绑定
- [x] Go 编译通过

---

## 阶段十：部署与验证 ✅ (进行中)

- [x] 创建 Frontend Dockerfile
- [x] 创建 Generic Worker (`cmd/worker`)
- [x] 更新 `docker-compose.yml` (Generic Worker + Frontend)
- [ ] 服务启动 (API, Worker, Frontend, Database, Neo4j, MinIO, Prometheus, Grafana)
- [ ] 端到端验证

---

## 后续规划
- **M10**: 语义补全 (调用关系分析)
- **M11**: 向量化 + RAG

