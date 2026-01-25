# 项目重构计划：Code Scalpel 语义分析平台

## 1. 执行摘要 (Executive Summary)
本计划旨在将现有的本地 CLI 命令行 Go 分析工具 (`code-scalpel`) 转变为一个可扩展的、基于 Web 的 SaaS 平台。新系统将具备以下核心能力：
- 支持 **多用户** 访问，并提供权限控制（公开/私有项目）。
- 具备 **高扩展性**，易于集成其他编程语言的分析能力。
- 提供 **可视化知识图谱** 及智能查询系统。
- 支持 **Git URL** 或 **Zip 压缩包** 作为输入源。
同时，方案明确强调工业级落地必需的 **安全隔离、可靠性、可观测性与治理**，并采用 **阶段化演进** 降低早期复杂度与运维成本。

## 2. 架构设计 (Architecture Design)

### 2.1 架构定义：模块化单体 + 异步 Worker (Hybrid)

**这是一个“中心化的模块化单体 (Web Core) + 分布式的计算微服务 (Workers)”。**

1.  **管理平面（单体）**: 所有的业务逻辑（用户、权限、项目管理、CRUD）都集中在一个 **Core API Server** 中。这部分是单体的，易于开发、部署和维护数据一致性。
2.  **计算平面（微服务化）**: 所有的 **代码分析器**（Go 分析器、Java 分析器等）都是独立的 **Worker 服务**。
    *   **为什么这么做？**
        *   **环境隔离**: Java 分析器需要 JDK 环境，Go 需要 Go 环境，Python 需要 Pip 环境。如果在同一个单体里，镜像会巨大无比且依赖冲突。
        *   **安全隔离**: 分析用户上传的未知代码有安全风险，必须隔离在独立的容器/沙箱中运行，崩了也不影响主站。
        *   **独立扩容**: 分析任务由于 CPU 密集，比 Web 请求更消耗资源，可以单独给 Worker 集群扩容。

因此，即使我们引入了消息队列和多个服务，在业务逻辑层面上，它依然保持了单体的简单性；但在计算层面上，利用了微服务的隔离性。

### 2.2 系统架构图

> 下图代表**成熟阶段**的全量形态；MVP/成长阶段精简拓扑见 2.9。

```mermaid
graph TD
    User[用户 / Web 前端] -->|HTTPS| GL[全局负载均衡]
    GL -->|API Rest/GraphQL| API[核心 API 服务器 (Go)]
    
    subgraph 数据层 (Data Layer - Mature)
        DB[(PostgreSQL)] -->|用户/项目数据| API
        Cache[(Redis)] -->|队列 & 缓存| API
        GraphDB[(Neo4j/Dgraph)] -->|知识图谱数据| API
        Vec[(VectorDB)] -->|Embedding| API
        Doc[(DocumentDB/ES)] -->|日志/原始JSON| API
        MinIO[(对象存储)] -->|源代码 & 制品| API
    end

    subgraph 分析工作节点 (Analysis Workers)
        API -->|派发任务| Queue[消息队列]
        Queue -->|消费| W_Go[Go 分析 Worker]
        Queue -->|消费| W_Java[Java 分析 Worker]
        Queue -->|消费| W_Py[Python 分析 Worker]
    end

    W_Go -->|保存图数据| GraphDB
    W_Go -->|更新状态| DB
    W_Go -->|读写源码| MinIO
```
### 2.3 组件通信协议 (Component Communication)

为了保证系统的高性能和解耦，我们为不同的通信链路选择最适合的协议：

| 链路 (Path) | 通信需求 | 推荐协议/方案 | 理由 |
| :--- | :--- | :--- | :--- |
| **Frontend ↔ Core API** | 用户操作、元数据查询 | **HTTP/1.1 (REST)** | 标准、兼容性好，适合 CRUD 操作。 |
| **Frontend ↔ GraphDB** | 复杂图查询 | **禁止直连；经 Core API / Graph Query Gateway** | 多租户权限与查询限流是硬要求，前端直连会带来越权与性能雪崩风险。 |
| **Core API → Workers** | 任务派发 (如 "分析 Repo A") | **Redis List / RabbitMQ** | **异步解耦**。API 只负责“投递”，不等待结果，避免 HTTP 长连接超时。 |
| **Workers → Core API** | 任务状态更新 (Progress) | **gRPC / Internal HTTP** | Worker 需要频繁上报进度 (如 10%...50%)，gRPC 性能更好。 |
| **Workers ↔ Object Storage** | 下载源码、上传大文件 | **Presigned URL (HTTP)** | **关键优化**。不要让大文件流经 Core API。API 生成签名的 S3 URL 给 Worker，Worker 直接与 MinIO 传输数据。 |
| **Workers → GraphDB** | 写入分析结果 | **Bolt (Neo4j) / gRPC** | 批量写入大量节点/边，需要高性能的长连接协议。 |

**通信流程示例 (Job Lifecycle)**:
1.  用户上传 Zip -> Core API 返回 S3 Presigned URL -> 前端直传 S3。
2.  Core API 写入 Job (Status=Pending) -> 推送消息到 Redis 队列。
3.  Go-Worker 抢占任务 -> 更新 Job (Status=Processing)。
4.  Go-Worker 使用 Presigned URL 从 S3 下载源码。
5.  Go-Worker 分析 -> 批量写入 Neo4j -> 更新 Job (Status=Done)。

### 2.4 安全边界与隔离 (Security & Isolation)
分析不受信任代码是高风险场景，必须在设计上“默认不信任”：
1. **Worker 沙箱**：建议采用容器 + 沙箱（gVisor/Firecracker/Kata）组合，**非 root** 运行，开启 seccomp/apparmor，文件系统尽可能只读。
2. **资源配额**：CPU/内存/磁盘/进程数限制，超限终止任务，防止恶意代码拖垮宿主机。
3. **网络隔离**：Worker 默认无外网，仅允许访问 Object Storage/GraphDB 等必要内网服务（白名单）。
4. **输入安全**：Zip 解压必须防 zip-slip 和压缩炸弹；Git clone 限制子模块、LFS 和最大仓库体积。
5. **密钥与凭证**：Worker 通过短时令牌/临时凭证访问存储，避免长期密钥落盘。

### 2.5 任务语义与可靠性 (Job Semantics & Reliability)
必须明确任务系统的工业语义，避免“任务丢失/重复执行”：
1. **幂等性**：`JobKey = ProjectID + CommitHash + AnalyzerVersion`，重复提交自动去重。
2. **状态机**：`Pending → Processing → Success/Failed/Timeout`，并记录 `attempts`。
3. **重试/超时/死信**：失败重试采用指数退避；超过阈值进入死信队列人工处理。
4. **结果一致性**：GraphDB 写入采用批量事务；失败时必须回滚并标记 Job Failed。
5. **任务可见性**：保证任务锁（例如数据库行锁或消息确认机制），避免并发重复消费。

**任务队列实现参考 (Queue Implementation Notes)**  
- **MVP（基于 PostgreSQL）**：使用 `FOR UPDATE SKIP LOCKED` 提供任务抢占与可见性超时。
  ```sql
  -- 取任务
  WITH cte AS (
    SELECT id FROM jobs
    WHERE status = 'pending'
    ORDER BY created_at
    FOR UPDATE SKIP LOCKED
    LIMIT 1
  )
  UPDATE jobs SET status = 'processing', locked_at = now(), attempts = attempts + 1
  FROM cte WHERE jobs.id = cte.id
  RETURNING jobs.*;
  ```
  定期清理 `locked_at` 超时的任务并回到 `pending`，形成“可见性超时”。
- **成长阶段（Redis/RabbitMQ）**：  
  - Redis List/Stream：靠消费者 ack/ack timeout + 任务重入队；需配合幂等键避免重复写入 GraphDB。  
  - RabbitMQ：利用死信队列、重试队列实现退避重试。  
- **一致性策略**：Worker 写 GraphDB 失败时必须回滚或补偿；状态更新和结果写入保持顺序（先写结果，后置状态）。  
- **心跳与租约**：Processing 期间 Worker 定期心跳，超时后任务自动回收，避免 Worker 崩溃导致任务悬挂。  
- **去重与速率限制**：提交侧用幂等键去重；消费侧对同一 ProjectID/CommitHash 做并发限制，防止热点任务雪崩。

### 2.6 可观测性 (Observability)
工业级系统必须“可测量、可追踪、可审计”：
1. **指标**：吞吐、延迟、失败率、队列积压、Worker 利用率。
2. **日志**：结构化日志 + 关联 JobID/ProjectID。
3. **Tracing**：从 API → Queue → Worker → DB 的全链路追踪。
4. **告警**：SLO/SLA + 关键错误告警（任务失败率、写入失败率、队列堆积）。

### 2.7 权限与多租户 (Multi-tenancy)
1. GraphDB 访问必须走 API 或 Gateway，提供 **鉴权、限流、查询模板**。
2. 所有产物与日志必须绑定租户/项目范围，避免跨租户可见。
3. 管理员访问需记录审计日志，满足合规追踪。

### 2.8 阶段化落地 (Phased Delivery)
降低早期系统复杂度，推荐分阶段引入组件：
1. **MVP**：PostgreSQL + Object Storage + GraphDB；任务队列可先用 **PostgreSQL + SKIP LOCKED** 或轻量消息队列。
2. **成长阶段**：引入 Redis 用于高 QPS 缓存/队列；引入 VectorDB 支持语义检索。
3. **成熟阶段**：引入 DocumentDB/Elastic 以承载海量日志与中间产物索引。

### 2.9 分阶段架构示意 (Phased Architecture Sketch)

**MVP：保持最小化依赖，先跑通闭环**
```mermaid
graph TD
    User -->|HTTPS| API[Core API]
    API --> DB[(PostgreSQL)]
    API --> GraphDB[(Neo4j/Dgraph)]
    API --> MinIO[(Object Storage)]
    API -->|SKIP LOCKED /轻量MQ| Queue[Task Queue]
    Queue --> W_Go[Go Worker]
    W_Go --> GraphDB
    W_Go --> MinIO
    W_Go --> DB
```

**成长阶段：引入性能组件与语义检索**
```mermaid
graph TD
    User -->|HTTPS| API[Core API]
    API --> DB[(PostgreSQL)]
    API --> Cache[(Redis: Cache/Queue)]
    API --> GraphDB[(Neo4j/Dgraph)]
    API --> Vec[(VectorDB)]
    API --> MinIO[(Object Storage)]
    Cache --> W_Go[Go Worker]
    Cache --> W_Java[Java Worker]
    W_Go --> GraphDB
    W_Go --> MinIO
    W_Go --> DB
```

**成熟阶段：日志索引与多语言横向扩展**
```mermaid
graph TD
    User -->|HTTPS| API[Core API]
    API --> DB[(PostgreSQL)]
    API --> Cache[(Redis / MQ)]
    API --> GraphDB[(Neo4j/Dgraph)]
    API --> Vec[(VectorDB)]
    API --> Doc[(DocumentDB/Elastic)]
    API --> MinIO[(Object Storage)]
    Cache --> W_Go[Go Worker]
    Cache --> W_Java[Java Worker]
    Cache --> W_Py[Python Worker]
    W_Go --> GraphDB
    W_Go --> MinIO
    W_Go --> DB
    W_Go --> Doc
```

## 3. 技术栈详情 (Technology Stack)

本节定义各模块的具体技术选型，包括开发语言、框架、核心依赖库及版本要求。

### 3.1 技术栈总览

| 模块 | 语言 | 框架/运行时 | 核心依赖 | 部署形态 |
|------|------|-------------|----------|----------|
| Web 前端 | TypeScript | Next.js 14+ | React 18, AntV G6, TailwindCSS | Vercel / Docker |
| Core API | Go 1.22+ | Gin | GORM, go-redis, neo4j-go-driver | Docker / K8s |
| Go Worker | Go 1.22+ | - | go/packages, go/ast, go/types | Docker / K8s |
| Java Worker | Java 21+ | - | Eclipse JDT Core, Gradle | Docker / K8s |
| Python Worker | Python 3.12+ | - | ast, tree-sitter, networkx | Docker / K8s |
| 关系数据库 | - | PostgreSQL 16 | - | Docker / Managed |
| 图数据库 | - | Neo4j 5.x CE / Nebula Graph 3.x | - | Docker / K3s |
| 对象存储 | - | MinIO / S3 | - | Docker / Cloud |
| 缓存/队列 | - | Redis 7.2+ | - | Docker / Managed |

### 3.2 前端技术栈

```
框架层:
├── Next.js 14.x (App Router)          # React 全栈框架，支持 SSR/SSG
├── React 18.x                          # UI 组件库
└── TypeScript 5.x                      # 类型安全

状态管理:
├── Zustand 4.x                         # 轻量级全局状态管理
├── TanStack Query (React Query) 5.x    # 服务端状态缓存与同步
└── Jotai 2.x                           # 原子化状态（可选，用于细粒度响应式）

UI 组件与样式:
├── TailwindCSS 3.x                     # 原子化 CSS
├── shadcn/ui                           # 基于 Radix 的无头组件集
├── Radix UI                            # 无障碍基础组件
└── Lucide React                        # 图标库

图可视化:
├── @antv/g6 5.x                        # 核心图渲染引擎（WebGL）
├── @antv/layout                        # 布局算法（Dagre, ForceAtlas2）
└── @antv/algorithm                     # 图算法（最短路径、社区发现）

代码展示:
├── Monaco Editor                       # 代码编辑器（VSCode 同款）
├── Shiki                               # 语法高亮（支持所有 VSCode 主题）
└── react-syntax-highlighter            # 轻量语法高亮备选

工具链:
├── pnpm 8.x                            # 包管理器
├── Biome                               # Lint + Format（替代 ESLint + Prettier）
├── Vitest                              # 单元测试
└── Playwright                          # E2E 测试
```

**关键依赖版本锁定 (package.json 片段)**:
```json
{
  "dependencies": {
    "next": "^14.2.0",
    "react": "^18.3.0",
    "@tanstack/react-query": "^5.28.0",
    "zustand": "^4.5.0",
    "@antv/g6": "^5.0.0",
    "@monaco-editor/react": "^4.6.0",
    "zod": "^3.22.0"
  }
}
```

### 3.3 后端 Core API 技术栈

```
框架与核心:
├── Go 1.22+                            # 语言版本（泛型、slog）
├── github.com/gin-gonic/gin            # HTTP 框架
├── gorm.io/gorm                        # ORM
└── gorm.io/driver/postgres             # PostgreSQL 驱动

认证与安全:
├── github.com/golang-jwt/jwt/v5        # JWT 处理
├── golang.org/x/crypto                 # 密码哈希（bcrypt/argon2）
└── github.com/go-playground/validator  # 请求参数校验

数据库客户端:
├── github.com/redis/go-redis/v9        # Redis 客户端
├── github.com/neo4j/neo4j-go-driver/v5 # Neo4j Bolt 驱动
└── github.com/minio/minio-go/v7        # S3/MinIO 客户端

可观测性:
├── log/slog                            # 结构化日志（标准库）
├── go.opentelemetry.io/otel            # OpenTelemetry SDK
├── go.opentelemetry.io/otel/exporters/otlp # OTLP Exporter
└── github.com/prometheus/client_golang # Prometheus 指标

工具链:
├── github.com/swaggo/swag              # OpenAPI 文档生成
├── github.com/golang-migrate/migrate   # 数据库迁移
└── github.com/stretchr/testify         # 测试断言
```

**go.mod 核心依赖**:
```go
module github.com/org/code-scalpel

go 1.22

require (
    github.com/gin-gonic/gin v1.9.1
    gorm.io/gorm v1.25.7
    gorm.io/driver/postgres v1.5.7
    github.com/golang-jwt/jwt/v5 v5.2.1
    github.com/redis/go-redis/v9 v9.5.1
    github.com/neo4j/neo4j-go-driver/v5 v5.18.0
    github.com/minio/minio-go/v7 v7.0.69
    go.opentelemetry.io/otel v1.24.0
)
```

### 3.4 Go 分析 Worker 技术栈

```
核心分析:
├── go/packages                         # 包加载与类型检查
├── go/ast                              # AST 遍历
├── go/types                            # 类型信息
├── golang.org/x/tools/go/callgraph     # 调用图构建
├── golang.org/x/tools/go/ssa           # SSA 中间表示
└── golang.org/x/tools/go/pointer       # 指针分析（用于精确调用图）

图数据输出:
├── github.com/neo4j/neo4j-go-driver/v5 # 批量写入 Neo4j
└── encoding/json                       # 标准 IR 输出

存储交互:
├── github.com/minio/minio-go/v7        # 下载源码包
└── archive/zip                         # Zip 解压

并发控制:
├── golang.org/x/sync/errgroup          # 并发任务编排
└── golang.org/x/sync/semaphore         # 并发数限制
```

### 3.5 Java 分析 Worker 技术栈

```
基础环境:
├── OpenJDK 21 (LTS)                    # 运行时
├── Gradle 8.x                          # 构建工具

核心分析:
├── org.eclipse.jdt.core                # Eclipse JDT 核心（AST、类型解析）
├── com.github.javaparser:javaparser-core # 轻量 AST 解析（备选）
└── org.apache.bcel                     # 字节码分析（可选）

图数据输出:
├── org.neo4j.driver:neo4j-java-driver  # Neo4j 驱动
└── com.google.code.gson:gson           # JSON 序列化

存储交互:
├── software.amazon.awssdk:s3           # S3 客户端
└── java.util.zip                       # Zip 处理
```

**build.gradle 核心依赖**:
```groovy
dependencies {
    implementation 'org.eclipse.jdt:org.eclipse.jdt.core:3.37.0'
    implementation 'org.neo4j.driver:neo4j-java-driver:5.18.0'
    implementation 'software.amazon.awssdk:s3:2.25.0'
    implementation 'com.google.code.gson:gson:2.10.1'
}
```

### 3.6 Python 分析 Worker 技术栈

```
基础环境:
├── Python 3.12+                        # 运行时
├── uv / pip                            # 包管理

核心分析:
├── ast (stdlib)                        # 内置 AST 模块
├── tree-sitter                         # 通用解析器（支持增量解析）
├── tree-sitter-python                  # Python 语法定义
└── jedi                                # 静态分析与类型推断

图数据处理:
├── networkx                            # 图数据结构与算法
└── neo4j                               # Neo4j Python 驱动

存储交互:
├── boto3                               # S3 客户端
└── zipfile (stdlib)                    # Zip 处理

工具链:
├── ruff                                # Lint + Format
└── pytest                              # 测试框架
```

**pyproject.toml 核心依赖**:
```toml
[project]
dependencies = [
    "tree-sitter>=0.21.0",
    "tree-sitter-python>=0.21.0",
    "neo4j>=5.18.0",
    "boto3>=1.34.0",
    "networkx>=3.2.0",
    "jedi>=0.19.0",
]
```

### 3.7 基础设施与 DevOps 技术栈

```
容器化:
├── Docker 25.x                         # 容器运行时
├── Docker Compose 2.x                  # 本地开发编排
└── Buildpacks / Dockerfile             # 镜像构建

编排与调度:
├── Kubernetes 1.29+                    # 容器编排
├── Helm 3.x                            # K8s 包管理
└── Kustomize                           # 配置管理

CI/CD:
├── GitHub Actions                      # CI/CD 流水线
├── ArgoCD                              # GitOps 部署
└── Trivy                               # 容器安全扫描

可观测性:
├── Prometheus + Grafana                # 指标监控
├── Loki                                # 日志聚合
├── Tempo / Jaeger                      # 分布式追踪
└── Alertmanager                        # 告警管理

安全与网络:
├── Traefik / NGINX Ingress             # 入口网关
├── cert-manager                        # TLS 证书管理
├── External Secrets Operator           # 密钥管理
└── Gvisor / Kata Containers            # Worker 沙箱（可选）

本地开发:
├── Tilt / Skaffold                     # K8s 本地开发
├── k3d / kind                          # 本地 K8s 集群
└── Taskfile                            # 任务自动化（替代 Makefile）
```

### 3.8 图数据库抽象层 (Graph Database Abstraction Layer)

为了实现图数据库的松耦合设计,使其无论是单节点还是集群部署都不会影响其他组件,系统采用**适配器模式**进行抽象。

#### 3.8.1 设计原则

```
核心设计原则:
├── 接口抽象: 定义统一的 GraphDB 接口,隐藏底层实现
├── 零侵入性: 业务代码仅依赖接口,不依赖具体数据库
├── 可切换性: 通过配置切换 Neo4j/Nebula,无需修改代码
└── 集群透明: 单节点或集群部署对上层完全透明
```

#### 3.8.2 接口定义

```go
// pkg/graph/interface.go

package graph

import (
    "context"
    "github.com/org/code-scalpel/proto/ir/v1"
)

// GraphDB 是图数据库的统一接口
type GraphDB interface {
    // 节点与边操作
    BatchWriteNodes(ctx context.Context, nodes []*ir.Node) error
    BatchWriteEdges(ctx context.Context, edges []*ir.Edge) error
    
    // 查询操作
    ExecuteQuery(ctx context.Context, template QueryTemplate, params map[string]any) (QueryResult, error)
    
    // 事务控制
    BeginTx(ctx context.Context) (Transaction, error)
    
    // 连接管理
    Ping(ctx context.Context) error
    Close() error
}

// Transaction 事务接口
type Transaction interface {
    Commit(ctx context.Context) error
    Rollback(ctx context.Context) error
}

// QueryResult 查询结果抽象
type QueryResult interface {
    Nodes() []Node
    Edges() []Edge
    Raw() interface{} // 原始结果,供调试使用
}
```

#### 3.8.3 适配器实现

**Neo4j 适配器**:
```go
// pkg/graph/neo4j/adapter.go

package neo4j

import (
    "github.com/neo4j/neo4j-go-driver/v5/neo4j"
    "github.com/org/code-scalpel/pkg/graph"
)

type Neo4jAdapter struct {
    driver neo4j.DriverWithContext
    config *Config
}

func NewNeo4jAdapter(uri string, config *Config) (graph.GraphDB, error) {
    driver, err := neo4j.NewDriverWithContext(uri, neo4j.BasicAuth(config.Username, config.Password, ""))
    if err != nil {
        return nil, err
    }
    return &Neo4jAdapter{driver: driver, config: config}, nil
}

func (a *Neo4jAdapter) BatchWriteNodes(ctx context.Context, nodes []*ir.Node) error {
    // 实现 Neo4j 批量写入逻辑
}
```

**Nebula 适配器**:
```go
// pkg/graph/nebula/adapter.go

package nebula

import (
    nebula "github.com/vesoft-inc/nebula-go/v3"
    "github.com/org/code-scalpel/pkg/graph"
)

type NebulaAdapter struct {
    pool   *nebula.ConnectionPool
    config *Config
}

func NewNebulaAdapter(addresses []string, config *Config) (graph.GraphDB, error) {
    pool, err := nebula.NewConnectionPool(addresses, nebula.PoolConfig{
        TimeOut:         config.Timeout,
        IdleTime:        config.IdleTime,
        MaxConnPoolSize: config.PoolSize,
    }, nebula.DefaultLogger{})
    if err != nil {
        return nil, err
    }
    return &NebulaAdapter{pool: pool, config: config}, nil
}

func (a *NebulaAdapter) BatchWriteNodes(ctx context.Context, nodes []*ir.Node) error {
    // 实现 Nebula 批量写入逻辑
}
```

#### 3.8.4 工厂模式初始化

```go
// pkg/graph/factory.go

package graph

import (
    "fmt"
    "github.com/org/code-scalpel/pkg/graph/neo4j"
    "github.com/org/code-scalpel/pkg/graph/nebula"
)

type Config struct {
    Type     string // "neo4j" 或 "nebula"
    URI      string
    Username string
    Password string
    // 通用配置
    Timeout    int
    PoolSize   int
}

func NewGraphDB(cfg *Config) (GraphDB, error) {
    switch cfg.Type {
    case "neo4j":
        return neo4j.NewNeo4jAdapter(cfg.URI, &neo4j.Config{
            Username: cfg.Username,
            Password: cfg.Password,
            Timeout:  cfg.Timeout,
        })
    case "nebula":
        return nebula.NewNebulaAdapter([]string{cfg.URI}, &nebula.Config{
            Username: cfg.Username,
            Password: cfg.Password,
            Timeout:  cfg.Timeout,
            PoolSize: cfg.PoolSize,
        })
    default:
        return nil, fmt.Errorf("unsupported graph database type: %s", cfg.Type)
    }
}
```

#### 3.8.5 配置管理

```yaml
# config/graph.yaml

graph:
  # 当前使用的图数据库类型: neo4j | nebula
  type: neo4j
  
  # Neo4j 配置
  neo4j:
    uri: bolt://localhost:7687
    username: neo4j
    password: password
    database: neo4j
    # 集群模式配置(可选)
    cluster:
      enabled: false
      uris:
        - bolt://neo4j-1:7687
        - bolt://neo4j-2:7687
        - bolt://neo4j-3:7687
  
  # Nebula Graph 配置
  nebula:
    addresses:
      - 127.0.0.1:9669
    username: root
    password: nebula
    space: code_scalpel
    # 集群模式配置(可选)
    cluster:
      enabled: false
      graph_addresses:
        - 192.168.1.1:9669
        - 192.168.1.2:9669
        - 192.168.1.3:9669
  
  # 通用配置
  timeout: 30s
  max_connections: 50
  batch_size: 5000
```

#### 3.8.6 查询模板转换

由于 Neo4j 使用 Cypher,Nebula 使用 nGQL,需要提供查询模板转换机制:

```go
// pkg/graph/query_translator.go

package graph

type QueryTranslator interface {
    Translate(template QueryTemplate) (string, error)
}

// 每个适配器实现自己的翻译器
type Neo4jTranslator struct{}
type NebulaTranslator struct{}

// 示例: 包依赖查询
// Neo4j Cypher:
// MATCH (p:Package {project_id: $projectId})-[r:IMPORTS]->(dep:Package)
// RETURN p.path AS source, dep.path AS target

// Nebula nGQL:
// USE code_scalpel;
// GO FROM $packageId OVER imports
// YIELD $^.Package.path AS source, $$.Package.path AS target
```

#### 3.8.7 部署架构

**MVP 阶段(单节点)**:
```mermaid
graph LR
    API[Core API] --> GDB[GraphDB Interface]
    Worker[Go Worker] --> GDB
    GDB --> Neo4j[Neo4j 单节点]
    GDB -.可切换.-> Nebula[Nebula 单节点]
```

**生产环境(集群)**:
```mermaid
graph LR
    API[Core API] --> GDB[GraphDB Interface]
    Worker[Go Worker] --> GDB
    GDB --> Cluster{负载均衡}
    Cluster --> N1[Neo4j Core 1]
    Cluster --> N2[Neo4j Core 2]
    Cluster --> N3[Neo4j Core 3]
```

> **关键点**: 无论底层是单节点还是集群,`Core API` 和 `Worker` 的代码完全不变,仅通过配置文件切换。

#### 3.8.8 默认选型

**MVP 版本默认**: Neo4j Community Edition (单节点)
- **理由**: 生态成熟、文档完善、社区活跃
- **部署**: Docker 单容器,资源需求 4C8G

**可选切换到 Nebula 的场景**:
- 需要原生分布式架构
- 数据规模超过 1000 万节点
- 对写入吞吐有极高要求 (> 10万 QPS)

## 4. 组件详情 (Detailed Components)

### 3.1 前端 (Web)
- **技术栈**: Next.js (React) + Tailwind CSS。
- **功能**:
    - **仪表盘**: 展示用户项目列表（公开/私有标记）。
    - **源码浏览器 (Source Explorer)**: 类似 GitHub 的文件树与代码查看体验。支持语法高亮、行号锚点 (L10-L20) 以及与知识图谱的联动（点击图上的函数节点跳转到源码定义处）。
    - **上传**: 输入 Github URL 或上传 Zip 文件的表单（建议通过预签名 URL 直接上传到 S3/MinIO）。
    - **可视化**: 集成 `kg-visualizer` 的逻辑，使用成熟的图库如 **AntV G6** 或 **Cytoscape.js**。
    - **知识查询**: 提供 Cypher/Gremlin 查询接口，或针对图谱的预定义模板查询界面。

### 3.2 后端 (核心 API)
- **技术栈**: Go (Gin 或 Echo 框架)。
- **职责**:
    - **认证**: 基于 JWT 的用户认证。
    - **项目管理**: 项目的增删改查 (CRUD)。处理公开/私有可见性逻辑。
    - **源码读取服务**: 提供高效的 `GetFileContent` 接口（需支持从 S3 的 Zip 包中流式读取指定文件，或预解压），支持大文件分页读取。
    - **Git 克隆服务**: 一个临时服务或内部逻辑，用于将仓库克隆到存储中。
    - **Graph Query API**: 对图查询做鉴权、限流、查询模板化，防止越权与滥用。
    - **审计与安全**: 记录敏感操作审计日志，提供管理员排障入口。

### 3.3 扩展性设计 ("手术刀" 接口)
为了支持未来的语言，我们需要一个标准的输出格式。每个分析器必须生成标准化的 **中间表示 (IR)** 或 **知识图谱三元组**。

**多语言实现策略 (Polyglot Implementation Strategy)**:
我们 **强烈建议** 使用目标语言本身来编写该语言的分析器，以利用其最成熟的生态系统：
*   **Go**: 使用 Go 编写，利用 `go/packages` (当前实现)。
*   **Java**: 使用 Java 编写，利用 `Eclipse JDT` 或 `JavaParser`。
*   **TypeScript/JS**: 使用 Node.js 编写，利用 `TypeScript Compiler API`。
*   **Python**: 使用 Python 编写，利用 `ast` 模块或 `Tree-sitter`。

由于每个 Worker 都是独立的 Docker 容器，且通过下述标准接口交互，**Worker 内部可以使用任何语言、任何框架**。

**建议的标准接口 (JSON/Protobuf):**
1.  **节点 (Nodes)**: `id`, `type` (Function, Class, Interface, Variable), `name`, `location` (file, line).
2.  **边 (Edges)**: `source`, `target`, `type` (CALLS, INHERITS, IMPORTS, REFERENCES).
3.  **元数据 (Metadata)**: `language`, `analyzer_version`.

**插件流程**:
1.  新语言支持 = 一个新的 Docker 镜像。
2.  核心 API 推送任务: `{"repo_path": "...", "language": "python"}`。
3.  消息队列将其路由到 `python-worker` 队列。
4.  Worker 处理任务并将标准图数据写入图数据库。

### 3.4 存储策略 (Polyglot Persistence)
**理念：混合持久化。不同的数据类型使用最适合的数据库。**

1.  **PostgreSQL (关系型数据库)**:
    *   **用途**: 用户账户、项目元数据、权限管理、计费记录、Job 状态追踪。
    *   **理由**: 数据强一致性，丰富的事务支持。
2.  **Object Storage (MinIO/S3)**:
    *   **用途**: 原始 Zip 包、Cloned Git Repos、生成的二进制 Artifacts、大型报告文件 (PDF/PPT)。
    *   **理由**: 廉价、高吞吐、适合非结构化大文件。
3.  **Graph Database (Neo4j/Dgraph)**:
    *   **用途**: **核心知识图谱**（节点：函数/类/包，边：调用/继承/引用）。
    *   **理由**: 原生支持多跳查询（Multi-hop queries），解决 SQL 无法高效处理的递归关系。
4.  **Vector Database (Milvus/Chroma/pgvector)**:
    *   **用途**: **语义搜索与 RAG**。存储代码片段、注释、文档的 Embedding 向量。
    *   **理由**: 允许用户通过自然语言搜索代码（例如 "查找所有处理认证的函数"）。
5.  **Document Database (MongoDB/Elasticsearch)**:
    *   **用途**: **日志与原始分析结果**。存储分析器输出的原始 JSON（AST Dump、Token List）或灵活的构建日志。
    *   **理由**: Schema-less，方便存储结构多变的中间产物。

**阶段化建议 (Pragmatic MVP)**:
* **MVP**: 仅引入 PostgreSQL + Object Storage + GraphDB；任务队列优先使用 PostgreSQL 的行锁机制（`SKIP LOCKED`）或轻量队列。
* **Redis 的位置**: Redis 是高性能系统的常见组件，但不是“硬性必需”。当出现 **高 QPS 缓存需求**、**任务队列吞吐瓶颈** 或 **分布式锁** 等场景，再引入 Redis 会更经济可控。
* **向量/文档数据库**: 可在具备稳定用户需求后再引入，避免早期运维负担过重。

### 3.5 知识图谱可视化技术栈 (Visualization Stack)

可视化是本项目“让代码可被理解”的核心窗口，这部分不仅要“能看”，还要“好看且流畅”。

1.  **核心图形引擎 (Graph Engine)**:
    *   **推荐方案**: **AntV G6 5.0** (基于 WebGL/Canvas)
    *   **备选方案**: **Cytoscape.js**
    *   **理由**: 项目生成的函数调用图 (Call Graph) 节点数量轻易破万。AntV G6 在 v5 版本对大量节点的渲染性能（基于 GPU）有显著优势。且 G6 提供了内置的 **Combo（组合）** 机制，非常适合展示 `Package -> Struct -> Function` 这种层级嵌套结构。

2.  **关键交互设计**:
    *   **布局算法 (Layouts)**: 必须支持 **Dagre** (层次布局，用于展示清晰的依赖流向) 和 **Force Atlas 2** (力导向布局，用于展示宏观聚类)。
    *   **渐进式加载 (Progressive Loading)**: 初始只加载 Package 级别的节点，用户双击 Package 后再动态展开内部的 Struct 和 Function。这需要前端与 GraphDB 进行实时查询交互。
    *   **路径分析 (Path Finding)**: 在图上直接支持“最短路径”高亮，帮助用户分析两个模块间的调用链路。

### 3.6 可插拔报告系统 (Pluggable Reporting System)

除了输入端的代码分析需要扩展性，**输出端**同样需要高度的灵活性。用户可能需要 Markdown 报告、PDF 文档、PPT 演示文稿，甚至 Excel 统计表。

**设计方案：管道与过滤器 (Pipes and Filters) 或 策略模式**

1.  **数据源 (Context)**: 所有的报告生成器都共享同一个 **DataSourceManager** 接口，它聚合了 GraphDB, RelationalDB, VectorDB 的查询能力。
2.  **生成器接口 (Generator Interface)**:
    ```go
    type ReportGenerator interface {
        Name() string
        Generate(projectID string, graphData Graph, config UserConfig) (ArtifactURL, error)
    }
    ```
3.  **插件注册 (Registry)**:
    核心服务维护一个注册表。新增一个“PPT 生成器”只需实现接口并注册，通过配置即可启用。
    *   *示例场景*: 营销团队需要一个关于 "Technical Debt" 的 PPT。
    *   *实现*: 创建 `PPTGenerator`，读取代码复杂度 metrics，使用 `unidoc/unioffice` 或类似库生成 Slide，自动填入图表。

### 3.7 Redis 引入阈值与容量规划 (Redis Adoption & Capacity Planning)
**何时引入 Redis（触发条件）**
- API 层读写 QPS 持续 > 2-5k/s，数据库成为瓶颈，需要热点数据缓存。
- 任务队列需要亚秒级吞吐/延迟，PostgreSQL 队列出现堆积。
- 需要分布式锁/速率限制（如项目级并发限制）且对延迟敏感。

**容量与架构规划**
- **模式**：优先单机主从 + Sentinel，需水平扩容时再切 Cluster（避免过早复杂化）。
- **持久化**：任务/锁/计数等关键数据开启 AOF everysec；纯缓存可禁持久化。
- **内存估算**：`峰值并发连接 * 平均 value 大小 * 1.3`（元数据开销），预留 30% 余量。
- **淘汰策略**：缓存使用 `allkeys-lru`/`volatile-lru`；队列/锁使用 `noeviction` 并单独实例/DB 分区。
- **键设计与隔离**：统一前缀 `env:project:{id}:...`，不同用途（缓存/队列/锁）分库或分实例，避免互相干扰。
- **监控**：必须接入内存使用、命中率、QPS、延迟、eviction、AOF 重写时间等指标，设置告警阈值。

**不宜使用的场景**
- 存放大对象/长尾冷数据（应走对象存储或数据库）。
- 需要强一致或事务跨键的场景（仍应落 PostgreSQL）。

### 4.8 Graph Query Gateway 详细设计

Graph Query Gateway 是保护 GraphDB 的关键安全层，承担鉴权、限流、查询模板化三大职责。

#### 4.8.1 架构定位

```
┌─────────────┐     ┌────────────────────────┐     ┌─────────────┐
│   Frontend  │────▶│   Graph Query Gateway  │────▶│    Neo4j    │
└─────────────┘     │  (Core API 内置模块)    │     └─────────────┘
                    │                        │
                    │  • 鉴权 (AuthZ)        │
                    │  • 查询模板化          │
                    │  • 复杂度评估          │
                    │  • 限流/熔断           │
                    │  • 结果缓存            │
                    └────────────────────────┘
```

**设计决策**: Gateway 作为 Core API 的内置模块而非独立服务，原因：
- MVP 阶段减少服务数量
- 共享 Core API 的认证上下文
- 单一部署简化运维

#### 4.8.2 查询模板化机制

**禁止**前端直接提交原始 Cypher，所有查询必须通过预定义模板：

```go
// pkg/graph/templates.go

type QueryTemplate struct {
    ID          string            `json:"id"`
    Name        string            `json:"name"`
    Description string            `json:"description"`
    Cypher      string            `json:"-"`  // 不暴露给前端
    Parameters  []ParameterDef    `json:"parameters"`
    Complexity  int               `json:"complexity"`  // 1-10
    CacheTTL    time.Duration     `json:"-"`
}

type ParameterDef struct {
    Name     string `json:"name"`
    Type     string `json:"type"`  // string, int, []string
    Required bool   `json:"required"`
}

// 预定义模板注册
var Templates = map[string]QueryTemplate{
    "package_dependencies": {
        ID:          "package_dependencies",
        Name:        "包依赖关系",
        Description: "获取项目中所有包之间的导入依赖",
        Cypher: `
            MATCH (p:Package {project_id: $projectId})-[r:IMPORTS]->(dep:Package)
            RETURN p.path AS source, dep.path AS target, r.is_used AS used
            LIMIT $limit
        `,
        Parameters: []ParameterDef{
            {Name: "projectId", Type: "string", Required: true},
            {Name: "limit", Type: "int", Required: false},
        },
        Complexity: 3,
        CacheTTL:   5 * time.Minute,
    },
    "function_callchain": {
        ID:          "function_callchain",
        Name:        "函数调用链",
        Description: "获取指定函数的调用链路",
        Cypher: `
            MATCH path = (f:Function {id: $functionId})-[:CALLS*1..$depth]->(callee:Function)
            WHERE callee.project_id = $projectId
            RETURN path
            LIMIT $limit
        `,
        Parameters: []ParameterDef{
            {Name: "functionId", Type: "string", Required: true},
            {Name: "projectId", Type: "string", Required: true},
            {Name: "depth", Type: "int", Required: false},
            {Name: "limit", Type: "int", Required: false},
        },
        Complexity: 7,
        CacheTTL:   2 * time.Minute,
    },
    "expand_package": {
        ID:          "expand_package",
        Name:        "展开包内容",
        Description: "获取包内的结构体、接口和函数",
        Cypher: `
            MATCH (pkg:Package {id: $packageId})
            OPTIONAL MATCH (pkg)-[:CONTAINS]->(s:Struct)
            OPTIONAL MATCH (pkg)-[:CONTAINS]->(i:Interface)
            OPTIONAL MATCH (pkg)-[:CONTAINS]->(f:Function)
            WHERE f.receiver IS NULL  // 只返回顶层函数
            RETURN pkg,
                   collect(DISTINCT s) AS structs,
                   collect(DISTINCT i) AS interfaces,
                   collect(DISTINCT f) AS functions
        `,
        Parameters: []ParameterDef{
            {Name: "packageId", Type: "string", Required: true},
        },
        Complexity: 4,
        CacheTTL:   10 * time.Minute,
    },
}
```

#### 4.8.3 查询复杂度评估与限制

```go
// pkg/graph/limiter.go

type QueryLimiter struct {
    maxComplexity     int           // 单次查询最大复杂度
    rateLimit         rate.Limiter  // 每用户 QPS 限制
    concurrentLimit   int           // 并发查询数限制
    timeoutByComplexity map[int]time.Duration
}

func NewQueryLimiter() *QueryLimiter {
    return &QueryLimiter{
        maxComplexity:   8,  // 复杂度 > 8 的查询需要管理员权限
        concurrentLimit: 5,  // 每用户最多 5 个并发图查询
        timeoutByComplexity: map[int]time.Duration{
            1: 5 * time.Second,
            3: 10 * time.Second,
            5: 20 * time.Second,
            7: 30 * time.Second,
            10: 60 * time.Second,
        },
    }
}

// 根据复杂度和用户角色决定是否允许执行
func (l *QueryLimiter) CheckPermission(template QueryTemplate, user User) error {
    if template.Complexity > l.maxComplexity && user.Role != "admin" {
        return ErrQueryTooComplex
    }
    if !l.rateLimit.Allow() {
        return ErrRateLimited
    }
    return nil
}
```

#### 4.8.4 鉴权与多租户隔离

```go
// pkg/graph/authz.go

func (gw *Gateway) AuthorizeQuery(ctx context.Context, req QueryRequest) error {
    user := auth.UserFromContext(ctx)

    // 1. 验证项目访问权限
    project, err := gw.projectRepo.GetByID(ctx, req.ProjectID)
    if err != nil {
        return ErrProjectNotFound
    }

    // 2. 公开项目：允许所有人查询
    if project.Visibility == "public" {
        return nil
    }

    // 3. 私有项目：必须是 Owner 或 Member
    if project.OwnerID != user.ID {
        isMember, _ := gw.projectRepo.IsMember(ctx, project.ID, user.ID)
        if !isMember {
            return ErrForbidden
        }
    }

    // 4. 强制注入 project_id 参数，防止跨租户查询
    req.Parameters["projectId"] = req.ProjectID

    return nil
}
```

#### 4.8.5 结果缓存策略

```go
// 缓存 Key 生成
func CacheKey(templateID string, params map[string]any) string {
    h := sha256.New()
    h.Write([]byte(templateID))
    for k, v := range params {
        h.Write([]byte(fmt.Sprintf("%s=%v", k, v)))
    }
    return fmt.Sprintf("graph:cache:%x", h.Sum(nil))
}

// 缓存穿透保护：空结果也缓存（短 TTL）
// 缓存更新：分析任务完成后主动失效相关项目的缓存
```

### 4.9 前端 API 契约 (API Contracts)

#### 4.9.1 RESTful API 端点

```yaml
openapi: 3.0.3
info:
  title: Code Scalpel API
  version: 1.0.0

paths:
  # ===== 认证 =====
  /api/v1/auth/register:
    post:
      summary: 用户注册
      requestBody:
        content:
          application/json:
            schema:
              type: object
              required: [email, password]
              properties:
                email: { type: string, format: email }
                password: { type: string, minLength: 8 }
                display_name: { type: string }

  /api/v1/auth/login:
    post:
      summary: 用户登录
      responses:
        200:
          content:
            application/json:
              schema:
                type: object
                properties:
                  access_token: { type: string }
                  refresh_token: { type: string }
                  expires_in: { type: integer }

  # ===== 项目管理 =====
  /api/v1/projects:
    get:
      summary: 获取项目列表
      parameters:
        - name: visibility
          in: query
          schema: { type: string, enum: [public, private, all] }
        - name: page
          in: query
          schema: { type: integer, default: 1 }
        - name: limit
          in: query
          schema: { type: integer, default: 20, maximum: 100 }
    post:
      summary: 创建项目
      requestBody:
        content:
          application/json:
            schema:
              $ref: '#/components/schemas/CreateProjectRequest'

  /api/v1/projects/{projectId}:
    get:
      summary: 获取项目详情
    delete:
      summary: 删除项目

  # ===== 上传与分析 =====
  /api/v1/projects/{projectId}/upload-url:
    post:
      summary: 获取源码上传预签名 URL
      responses:
        200:
          content:
            application/json:
              schema:
                type: object
                properties:
                  upload_url: { type: string, format: uri }
                  expires_at: { type: string, format: date-time }

  /api/v1/projects/{projectId}/analyze:
    post:
      summary: 触发分析任务
      requestBody:
        content:
          application/json:
            schema:
              type: object
              properties:
                commit_hash: { type: string }
                language: { type: string, enum: [go, java, python] }

  /api/v1/jobs/{jobId}:
    get:
      summary: 获取任务状态
      responses:
        200:
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/Job'

  /api/v1/jobs/{jobId}/cancel:
    post:
      summary: 取消任务

  # ===== 图查询 =====
  /api/v1/graph/templates:
    get:
      summary: 获取可用查询模板列表

  /api/v1/graph/query:
    post:
      summary: 执行图查询
      requestBody:
        content:
          application/json:
            schema:
              type: object
              required: [template_id, project_id]
              properties:
                template_id: { type: string }
                project_id: { type: string, format: uuid }
                parameters: { type: object }
      responses:
        200:
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/GraphQueryResult'

  # ===== 渐进式加载专用端点 =====
  /api/v1/graph/projects/{projectId}/overview:
    get:
      summary: 获取项目图概览（仅 Package 级别）
      description: 初始加载时使用，返回所有包节点和包间依赖边
      responses:
        200:
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/GraphData'

  /api/v1/graph/packages/{packageId}/expand:
    get:
      summary: 展开包内容
      description: 双击包节点时调用，返回包内的结构体、接口、函数
      parameters:
        - name: include_methods
          in: query
          schema: { type: boolean, default: false }
      responses:
        200:
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/GraphData'

  /api/v1/graph/structs/{structId}/expand:
    get:
      summary: 展开结构体内容
      description: 双击结构体节点时调用，返回字段和方法
      responses:
        200:
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/GraphData'

  /api/v1/graph/path:
    post:
      summary: 计算两节点间路径
      requestBody:
        content:
          application/json:
            schema:
              type: object
              required: [project_id, source_id, target_id]
              properties:
                project_id: { type: string }
                source_id: { type: string }
                target_id: { type: string }
                max_depth: { type: integer, default: 5, maximum: 10 }

  # ===== 源码浏览 =====
  /api/v1/projects/{projectId}/files:
    get:
      summary: 获取文件树
      parameters:
        - name: commit_hash
          in: query
          schema: { type: string }

  /api/v1/projects/{projectId}/files/{filePath}:
    get:
      summary: 获取文件内容
      parameters:
        - name: commit_hash
          in: query
          schema: { type: string }
        - name: start_line
          in: query
          schema: { type: integer }
        - name: end_line
          in: query
          schema: { type: integer }

components:
  schemas:
    CreateProjectRequest:
      type: object
      required: [name, source_type]
      properties:
        name: { type: string, maxLength: 200 }
        description: { type: string }
        visibility: { type: string, enum: [public, private], default: private }
        source_type: { type: string, enum: [git_url, zip_upload] }
        source_url: { type: string, format: uri }

    Job:
      type: object
      properties:
        id: { type: string, format: uuid }
        project_id: { type: string, format: uuid }
        status: { type: string, enum: [pending, processing, success, failed, timeout, cancelled] }
        progress: { type: integer, minimum: 0, maximum: 100 }
        error_message: { type: string }
        metrics:
          type: object
          properties:
            nodes_count: { type: integer }
            edges_count: { type: integer }
            duration_ms: { type: integer }
        created_at: { type: string, format: date-time }
        completed_at: { type: string, format: date-time }

    GraphData:
      type: object
      properties:
        nodes:
          type: array
          items:
            $ref: '#/components/schemas/GraphNode'
        edges:
          type: array
          items:
            $ref: '#/components/schemas/GraphEdge'
        metadata:
          type: object
          properties:
            total_nodes: { type: integer }
            total_edges: { type: integer }
            has_more: { type: boolean }

    GraphNode:
      type: object
      properties:
        id: { type: string }
        type: { type: string, enum: [package, file, struct, interface, function, variable] }
        label: { type: string }
        properties:
          type: object
          additionalProperties: true
        location:
          type: object
          properties:
            file_path: { type: string }
            start_line: { type: integer }
            end_line: { type: integer }
        expandable: { type: boolean }  # 前端根据此字段显示展开按钮

    GraphEdge:
      type: object
      properties:
        id: { type: string }
        source: { type: string }
        target: { type: string }
        type: { type: string }
        properties:
          type: object
          additionalProperties: true

    GraphQueryResult:
      type: object
      properties:
        data: { $ref: '#/components/schemas/GraphData' }
        execution_time_ms: { type: integer }
        cached: { type: boolean }
```

#### 4.9.2 WebSocket 实时通知

```typescript
// 前端 WebSocket 消息类型
interface WSMessage {
  type: 'job_progress' | 'job_completed' | 'job_failed' | 'notification';
  payload: JobProgressPayload | JobCompletedPayload | NotificationPayload;
}

interface JobProgressPayload {
  job_id: string;
  progress: number;  // 0-100
  stage: 'downloading' | 'analyzing' | 'writing_graph' | 'finalizing';
  message: string;
}

interface JobCompletedPayload {
  job_id: string;
  project_id: string;
  metrics: {
    nodes_count: number;
    edges_count: number;
    duration_ms: number;
  };
}

// 连接端点: wss://api.example.com/ws?token=<jwt>
```

#### 4.9.3 错误响应格式

```json
{
  "error": {
    "code": "RATE_LIMITED",
    "message": "请求过于频繁，请稍后再试",
    "details": {
      "retry_after_seconds": 30
    }
  }
}
```

**标准错误码**:
| Code | HTTP Status | 描述 |
|------|-------------|------|
| `UNAUTHORIZED` | 401 | 未登录或 Token 过期 |
| `FORBIDDEN` | 403 | 无权访问此资源 |
| `NOT_FOUND` | 404 | 资源不存在 |
| `VALIDATION_ERROR` | 400 | 请求参数校验失败 |
| `RATE_LIMITED` | 429 | 请求频率超限 |
| `QUERY_TOO_COMPLEX` | 400 | 图查询复杂度超限 |
| `JOB_IN_PROGRESS` | 409 | 已有分析任务进行中 |
| `STORAGE_QUOTA_EXCEEDED` | 400 | 存储配额已满 |

## 5. 数据模型设计 (Data Model Design)

本节提供各存储层的具体数据模型定义，确保设计可直接落地为代码。

### 5.1 PostgreSQL 关系模型

#### 5.1.1 ER 图概览

```
┌─────────────┐       ┌─────────────────┐       ┌─────────────┐
│    users    │       │    projects     │       │    jobs     │
├─────────────┤       ├─────────────────┤       ├─────────────┤
│ id (PK)     │──┐    │ id (PK)         │──┐    │ id (PK)     │
│ email       │  │    │ owner_id (FK)───│──┘    │ project_id  │──┐
│ password    │  └────│ name            │       │ commit_hash │  │
│ role        │       │ visibility      │       │ status      │  │
│ created_at  │       │ source_type     │       │ attempts    │  │
│ updated_at  │       │ source_url      │       │ worker_id   │  │
└─────────────┘       │ created_at      │       │ locked_at   │  │
                      │ updated_at      │       │ created_at  │  │
                      └─────────────────┘       │ completed_at│  │
                                                └─────────────┘  │
                                                                 │
┌─────────────────┐       ┌─────────────────────┐               │
│   artifacts     │       │   project_members   │               │
├─────────────────┤       ├─────────────────────┤               │
│ id (PK)         │       │ project_id (FK)─────│───────────────┘
│ project_id (FK) │       │ user_id (FK)        │
│ job_id (FK)     │       │ role                │
│ type            │       │ created_at          │
│ storage_path    │       └─────────────────────┘
│ metadata (JSONB)│
│ created_at      │
└─────────────────┘
```

#### 5.1.2 DDL 定义

```sql
-- 用户表
CREATE TABLE users (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email           VARCHAR(255) NOT NULL UNIQUE,
    password_hash   VARCHAR(255) NOT NULL,
    display_name    VARCHAR(100),
    avatar_url      VARCHAR(500),
    role            VARCHAR(20) NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
    email_verified  BOOLEAN NOT NULL DEFAULT FALSE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_users_email ON users(email);

-- 项目表
CREATE TABLE projects (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id        UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name            VARCHAR(200) NOT NULL,
    description     TEXT,
    visibility      VARCHAR(20) NOT NULL DEFAULT 'private' CHECK (visibility IN ('public', 'private')),
    source_type     VARCHAR(20) NOT NULL CHECK (source_type IN ('git_url', 'zip_upload')),
    source_url      VARCHAR(1000),
    default_branch  VARCHAR(100) DEFAULT 'main',
    language        VARCHAR(50),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at      TIMESTAMPTZ  -- 软删除
);

CREATE INDEX idx_projects_owner ON projects(owner_id);
CREATE INDEX idx_projects_visibility ON projects(visibility) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX idx_projects_owner_name ON projects(owner_id, name) WHERE deleted_at IS NULL;

-- 项目成员表（协作权限）
CREATE TABLE project_members (
    project_id      UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role            VARCHAR(20) NOT NULL DEFAULT 'viewer' CHECK (role IN ('viewer', 'editor', 'admin')),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (project_id, user_id)
);

-- 分析任务表
CREATE TABLE jobs (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id      UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    commit_hash     VARCHAR(40) NOT NULL,
    analyzer_version VARCHAR(50) NOT NULL,
    language        VARCHAR(50) NOT NULL,
    status          VARCHAR(20) NOT NULL DEFAULT 'pending'
                    CHECK (status IN ('pending', 'processing', 'success', 'failed', 'timeout', 'cancelled')),
    priority        SMALLINT NOT NULL DEFAULT 0,
    attempts        SMALLINT NOT NULL DEFAULT 0,
    max_attempts    SMALLINT NOT NULL DEFAULT 3,
    worker_id       VARCHAR(100),
    locked_at       TIMESTAMPTZ,
    started_at      TIMESTAMPTZ,
    completed_at    TIMESTAMPTZ,
    error_message   TEXT,
    metrics         JSONB,  -- {"nodes_count": 1234, "edges_count": 5678, "duration_ms": 4500}
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    -- 幂等键：相同提交 + 相同分析器版本不重复分析
    CONSTRAINT uk_jobs_idempotent UNIQUE (project_id, commit_hash, analyzer_version)
);

CREATE INDEX idx_jobs_status ON jobs(status) WHERE status IN ('pending', 'processing');
CREATE INDEX idx_jobs_project ON jobs(project_id, created_at DESC);
CREATE INDEX idx_jobs_locked_timeout ON jobs(locked_at) WHERE status = 'processing';

-- 产物表
CREATE TABLE artifacts (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id      UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    job_id          UUID REFERENCES jobs(id) ON DELETE SET NULL,
    commit_hash     VARCHAR(40) NOT NULL,
    type            VARCHAR(50) NOT NULL
                    CHECK (type IN ('source_zip', 'graph_ir', 'ast_dump', 'report_pdf', 'report_pptx')),
    storage_path    VARCHAR(500) NOT NULL,  -- s3://bucket/path/to/file
    file_size       BIGINT,
    checksum_sha256 VARCHAR(64),
    metadata        JSONB,
    retention_tier  VARCHAR(20) DEFAULT 'hot' CHECK (retention_tier IN ('hot', 'warm', 'cold')),
    expires_at      TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_artifacts_project ON artifacts(project_id, type, created_at DESC);
CREATE INDEX idx_artifacts_expires ON artifacts(expires_at) WHERE expires_at IS NOT NULL;

-- 审计日志表
CREATE TABLE audit_logs (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID REFERENCES users(id) ON DELETE SET NULL,
    action          VARCHAR(50) NOT NULL,  -- 'project.delete', 'artifact.download', 'job.cancel'
    resource_type   VARCHAR(50) NOT NULL,
    resource_id     UUID,
    ip_address      INET,
    user_agent      VARCHAR(500),
    details         JSONB,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_audit_logs_user ON audit_logs(user_id, created_at DESC);
CREATE INDEX idx_audit_logs_resource ON audit_logs(resource_type, resource_id, created_at DESC);

-- 任务队列视图（简化 SKIP LOCKED 查询）
CREATE OR REPLACE VIEW pending_jobs AS
SELECT * FROM jobs
WHERE status = 'pending'
  AND attempts < max_attempts
ORDER BY priority DESC, created_at ASC;
```

#### 5.1.3 任务抢占存储过程

```sql
-- 原子性抢占任务
CREATE OR REPLACE FUNCTION claim_job(p_worker_id VARCHAR, p_language VARCHAR)
RETURNS SETOF jobs AS $$
DECLARE
    v_job jobs%ROWTYPE;
BEGIN
    SELECT * INTO v_job
    FROM jobs
    WHERE status = 'pending'
      AND language = p_language
      AND attempts < max_attempts
    ORDER BY priority DESC, created_at ASC
    FOR UPDATE SKIP LOCKED
    LIMIT 1;

    IF v_job.id IS NOT NULL THEN
        UPDATE jobs SET
            status = 'processing',
            worker_id = p_worker_id,
            locked_at = NOW(),
            started_at = NOW(),
            attempts = attempts + 1,
            updated_at = NOW()
        WHERE id = v_job.id;

        RETURN QUERY SELECT * FROM jobs WHERE id = v_job.id;
    END IF;
    RETURN;
END;
$$ LANGUAGE plpgsql;

-- 定时回收超时任务（由定时任务调用）
CREATE OR REPLACE FUNCTION reclaim_timeout_jobs(p_timeout_minutes INT DEFAULT 30)
RETURNS INT AS $$
DECLARE
    v_count INT;
BEGIN
    WITH timed_out AS (
        UPDATE jobs SET
            status = 'pending',
            worker_id = NULL,
            locked_at = NULL,
            updated_at = NOW()
        WHERE status = 'processing'
          AND locked_at < NOW() - (p_timeout_minutes || ' minutes')::INTERVAL
          AND attempts < max_attempts
        RETURNING id
    )
    SELECT COUNT(*) INTO v_count FROM timed_out;
    RETURN v_count;
END;
$$ LANGUAGE plpgsql;
```

### 5.2 Neo4j 图模型

#### 5.2.1 节点类型定义

```cypher
// ===== 节点标签与属性 =====

// 项目根节点（用于多租户隔离）
(:Project {
    id: String,           // UUID，与 PostgreSQL 同步
    name: String,
    commit_hash: String,  // 分析的版本
    language: String,
    analyzed_at: DateTime
})

// 包/模块
(:Package {
    id: String,           // 唯一标识: {project_id}:{package_path}
    project_id: String,   // 关联项目
    name: String,         // 包名
    path: String,         // 完整路径 (e.g., "github.com/org/repo/pkg/api")
    doc: String           // 包文档注释
})

// 文件
(:File {
    id: String,           // {project_id}:{file_path}
    project_id: String,
    path: String,         // 相对路径
    language: String,
    lines_of_code: Integer
})

// 结构体/类
(:Struct {
    id: String,           // {project_id}:{package}:{name}
    project_id: String,
    name: String,
    qualified_name: String,
    visibility: String,   // 'public', 'private', 'protected'
    file_path: String,
    start_line: Integer,
    end_line: Integer,
    doc: String
})

// 接口
(:Interface {
    id: String,
    project_id: String,
    name: String,
    qualified_name: String,
    visibility: String,
    file_path: String,
    start_line: Integer,
    end_line: Integer,
    doc: String
})

// 函数/方法
(:Function {
    id: String,           // {project_id}:{package}:{receiver}:{name}:{signature_hash}
    project_id: String,
    name: String,
    qualified_name: String,
    signature: String,    // func(ctx context.Context, id string) (User, error)
    receiver: String,     // 方法接收者类型（如有）
    visibility: String,
    is_method: Boolean,
    is_exported: Boolean,
    complexity: Integer,  // 圈复杂度
    file_path: String,
    start_line: Integer,
    end_line: Integer,
    doc: String
})

// 变量/常量
(:Variable {
    id: String,
    project_id: String,
    name: String,
    type: String,
    kind: String,         // 'var', 'const', 'field'
    visibility: String,
    file_path: String,
    line: Integer
})
```

#### 5.2.2 边类型定义

```cypher
// ===== 边类型与属性 =====

// 包含关系
(:Project)-[:CONTAINS]->(:Package)
(:Package)-[:CONTAINS]->(:File)
(:Package)-[:CONTAINS]->(:Struct)
(:Package)-[:CONTAINS]->(:Interface)
(:Package)-[:CONTAINS]->(:Function)
(:File)-[:DEFINES]->(:Struct|Interface|Function)

// 调用关系
(:Function)-[:CALLS {
    call_site_file: String,
    call_site_line: Integer,
    is_direct: Boolean,       // 直接调用 vs 接口调用
    call_count: Integer       // 静态调用次数
}]->(:Function)

// 类型关系
(:Struct)-[:IMPLEMENTS]->(:Interface)
(:Struct)-[:EMBEDS]->(:Struct)           // Go 嵌入
(:Struct)-[:EXTENDS]->(:Struct)          // Java/Python 继承
(:Function)-[:RETURNS]->(:Struct|Interface)
(:Function)-[:ACCEPTS]->(:Struct|Interface)  // 参数类型

// 依赖关系
(:Package)-[:IMPORTS {
    alias: String,
    is_used: Boolean
}]->(:Package)

(:Function)-[:REFERENCES]->(:Variable)
(:Function)-[:READS]->(:Variable)
(:Function)-[:WRITES]->(:Variable)
```

#### 5.2.3 索引与约束

```cypher
// ===== 约束（唯一性 + 自动索引）=====
CREATE CONSTRAINT project_id IF NOT EXISTS FOR (p:Project) REQUIRE p.id IS UNIQUE;
CREATE CONSTRAINT package_id IF NOT EXISTS FOR (p:Package) REQUIRE p.id IS UNIQUE;
CREATE CONSTRAINT file_id IF NOT EXISTS FOR (f:File) REQUIRE f.id IS UNIQUE;
CREATE CONSTRAINT struct_id IF NOT EXISTS FOR (s:Struct) REQUIRE s.id IS UNIQUE;
CREATE CONSTRAINT interface_id IF NOT EXISTS FOR (i:Interface) REQUIRE i.id IS UNIQUE;
CREATE CONSTRAINT function_id IF NOT EXISTS FOR (f:Function) REQUIRE f.id IS UNIQUE;

// ===== 复合索引（加速过滤查询）=====
CREATE INDEX idx_package_project IF NOT EXISTS FOR (p:Package) ON (p.project_id);
CREATE INDEX idx_function_project IF NOT EXISTS FOR (f:Function) ON (f.project_id);
CREATE INDEX idx_function_name IF NOT EXISTS FOR (f:Function) ON (f.project_id, f.name);
CREATE INDEX idx_struct_project IF NOT EXISTS FOR (s:Struct) ON (s.project_id);

// ===== 全文索引（支持模糊搜索）=====
CREATE FULLTEXT INDEX function_search IF NOT EXISTS
FOR (f:Function) ON EACH [f.name, f.doc, f.signature];
```

#### 5.2.4 常用查询模板

```cypher
// 1. 获取项目的包依赖图
MATCH (p:Package {project_id: $projectId})-[r:IMPORTS]->(dep:Package)
RETURN p.path AS source, dep.path AS target, r.is_used AS used

// 2. 获取函数调用链（最多3层）
MATCH path = (f:Function {id: $functionId})-[:CALLS*1..3]->(callee:Function)
RETURN path

// 3. 查找未被调用的导出函数（Dead Code 检测）
MATCH (f:Function {project_id: $projectId, is_exported: true})
WHERE NOT ()-[:CALLS]->(f)
  AND NOT f.name IN ['main', 'init', 'TestMain']
RETURN f.qualified_name, f.file_path, f.start_line

// 4. 获取结构体的完整关系（实现、嵌入、方法）
MATCH (s:Struct {id: $structId})
OPTIONAL MATCH (s)-[:IMPLEMENTS]->(i:Interface)
OPTIONAL MATCH (s)-[:EMBEDS]->(embedded:Struct)
OPTIONAL MATCH (m:Function)-[:CALLS]->(:Function)<-[:DEFINES]-(s)
RETURN s, collect(DISTINCT i) AS interfaces,
       collect(DISTINCT embedded) AS embedded_structs,
       collect(DISTINCT m) AS methods

// 5. 包级别的扇入扇出分析
MATCH (p:Package {project_id: $projectId})
OPTIONAL MATCH (p)-[:IMPORTS]->(out:Package)
OPTIONAL MATCH (in:Package)-[:IMPORTS]->(p)
RETURN p.path, count(DISTINCT out) AS fan_out, count(DISTINCT in) AS fan_in
ORDER BY fan_in + fan_out DESC
LIMIT 20
```

### 5.3 标准图数据 IR 格式 (Protobuf)

所有语言分析器的输出必须遵循此统一格式：

```protobuf
syntax = "proto3";
package codescalpel.ir.v1;

import "google/protobuf/timestamp.proto";

// 分析结果根消息
message AnalysisResult {
    string project_id = 1;
    string commit_hash = 2;
    string language = 3;
    string analyzer_version = 4;
    google.protobuf.Timestamp analyzed_at = 5;

    repeated Node nodes = 10;
    repeated Edge edges = 11;
    AnalysisMetrics metrics = 12;
}

// 节点定义
message Node {
    string id = 1;                    // 全局唯一 ID
    NodeType type = 2;
    string name = 3;
    string qualified_name = 4;        // 完全限定名
    Location location = 5;
    map<string, string> properties = 6;  // 扩展属性
}

enum NodeType {
    NODE_TYPE_UNSPECIFIED = 0;
    NODE_TYPE_PACKAGE = 1;
    NODE_TYPE_FILE = 2;
    NODE_TYPE_CLASS = 3;              // Java/Python class
    NODE_TYPE_STRUCT = 4;             // Go struct
    NODE_TYPE_INTERFACE = 5;
    NODE_TYPE_FUNCTION = 6;
    NODE_TYPE_METHOD = 7;
    NODE_TYPE_VARIABLE = 8;
    NODE_TYPE_CONSTANT = 9;
    NODE_TYPE_ENUM = 10;
    NODE_TYPE_TYPE_ALIAS = 11;
}

message Location {
    string file_path = 1;
    int32 start_line = 2;
    int32 start_column = 3;
    int32 end_line = 4;
    int32 end_column = 5;
}

// 边定义
message Edge {
    string source_id = 1;
    string target_id = 2;
    EdgeType type = 3;
    map<string, string> properties = 4;
}

enum EdgeType {
    EDGE_TYPE_UNSPECIFIED = 0;
    EDGE_TYPE_CONTAINS = 1;           // 包含关系
    EDGE_TYPE_DEFINES = 2;            // 定义关系
    EDGE_TYPE_CALLS = 3;              // 函数调用
    EDGE_TYPE_IMPORTS = 4;            // 导入依赖
    EDGE_TYPE_IMPLEMENTS = 5;         // 接口实现
    EDGE_TYPE_EXTENDS = 6;            // 继承
    EDGE_TYPE_EMBEDS = 7;             // 嵌入（Go）
    EDGE_TYPE_REFERENCES = 8;         // 引用
    EDGE_TYPE_RETURNS = 9;            // 返回类型
    EDGE_TYPE_ACCEPTS = 10;           // 参数类型
    EDGE_TYPE_READS = 11;             // 读取变量
    EDGE_TYPE_WRITES = 12;            // 写入变量
}

// 分析指标
message AnalysisMetrics {
    int64 total_files = 1;
    int64 total_lines = 2;
    int64 total_nodes = 3;
    int64 total_edges = 4;
    int64 duration_ms = 5;
    map<string, int64> nodes_by_type = 6;
    map<string, int64> edges_by_type = 7;
}
```

### 5.4 Object Storage 路径规范

```
s3://{bucket}/
├── sources/
│   └── {project_id}/
│       └── {commit_hash}.zip           # 原始源码包
│
├── artifacts/
│   └── {project_id}/
│       └── {commit_hash}/
│           └── {analyzer_version}/
│               ├── graph_ir.pb          # Protobuf 格式图数据
│               ├── graph_ir.json        # JSON 格式（调试用）
│               ├── ast_dump.json.gz     # 压缩的 AST 原始输出
│               └── manifest.json        # 产物元数据与血缘
│
├── reports/
│   └── {project_id}/
│       └── {report_id}/
│           ├── architecture.pdf
│           ├── slides.pptx
│           └── metrics.xlsx
│
└── temp/
    └── {job_id}/                        # 临时工作目录（TTL 24h）
        └── ...
```

## 6. 输入与输出规范

### 4.1 输入
- **API 端点**: `POST /api/v1/projects`
- **Payload**:
  ```json
  {
    "name": "我的项目",
    "visibility": "public",  // 或 private
    "source_type": "git_url", // 或 "zip_upload"
    "url": "https://github.com/quboliu/code-scalpel"
  }
  ```

### 4.2 数据生命周期与产物管理 (Data Lifecycle & Artifact Management)

为了清晰管理数据流，我们将输出产物分为两个层级：

#### 层级 1：中间产物 (Intermediate Artifacts / Pre-processed Data)
这类数据是分析器运行的直接结果，也是构建上层应用的基础。用户不可直接读，但需要持久化以便深度挖掘。
*   **原始 AST Dump / Token Stream**:
    *   *存储*: **DocumentDB (MongoDB)** 或 **Object Storage**。
    *   *用途*: 调试分析器，或为未来的 AI 训练提供原始语料。
*   **标准化图数据 (Standard Graph IR)**:
    *   *存储*: **GraphDB (Neo4j)**。
    *   *用途*: 这是核心资产，所有的查询、可视化都基于此构建。
*   **向量索引 (Vector Index)**:
    *   *存储*: **VectorDB (Milvus)**。
    *   *用途*: 代码文本的 Embedding，支持语义搜索。

#### 层级 2：用户产物 (Final User Artifacts)
这类数据是面向最终用户的，通常是基于中间产物“按需生成”或“预生成”的报告。
*   **可视化视图 (Visualizations)**:
    *   用户在前端看到的交互式调用图。这是实时查询 GraphDB 渲染出来的。
*   **静态报告 (Static Reports)**:
    *   *类型*: PDF 架构文档, PPT 汇报胶片, Excel 统计表, Markdown 概览。
    *   *管理*: 生成后上传至 **Object Storage**，并在 PostgreSQL 的 `artifacts` 表中记录下载链接。

### 4.3 中间产物管理系统 (Intermediate Artifact Management System)

单纯的存储是不够的，我们需要一个专门的逻辑层来管理这些海量的中间数据。

**1. 版本控制 (Versioning Strategy)**
中间产物必须与源代码的版本严格绑定。
*   **标识符**: `ArtifactKey = {ProjectID} / {CommitHash} / {AnalyzerVersion} / {ArtifactType}`
*   **机制**: 如果用户重新分析同一个 Commit 但使用新版本的分析器，系统会生成新的 Artifact 版本，而不是直接覆盖，以便进行 A/B 对比。

**2. 生命周期与保留策略 (Retention Policy)**
中间产物的数据量通常是源码的 10-50 倍，不能无限期全量保存。
*   **Hot (最近 30 天)**: 全量保留所有 AST Dump 和 Token Stream，存放在 SSD 级的 DocumentDB 中，以便随时调试。
*   **Warm (关键节点)**: 对于 Git Tag 或 Release 分支的分析结果，永久保留 Graph IR (图数据)。
*   **Cold (历史 Commit)**: 非关键分支的 AST 数据在 30 天后自动清理，只保留轻量级的元数据 metrics。

**3. 血缘与溯源 (Provenance & Lineage)**
当发现分析结果错误时，我们需要知道是哪个环节出了问题。
*   系统记录每个产物的 **Manifest**:
    ```json
    {
      "artifact_id": "uuid",
      "source_commit": "abc1234",
      "analyzer_image": "code-scalpel/go-worker:v1.2.0",
      "created_at": "2023-10-01T12:00:00Z",
      "execution_time_ms": 4500
    }
    ```

**4. 可视化检查器与权限控制 (Visual Inspector & Access Control)**
为了便于开发人员调试和管理员审计，我们需要一个直接查看“中间产物”的后台界面。
*   **Artifact Browser**: 在项目设置页面的高级选项中，提供一个“构建产物浏览器”。
    *   *功能*: 允许查看某次分析生成的 raw JSON, AST 统计，甚至下载原始的 `.dot` 文件。
    *   *场景*: "为什么这次分析结果没有显示函数 A 调用函数 B？" -> 开发者查看 `callgraph.json` 发现解析器根本没识别出函数 B。
*   **严格的访问控制 (RBAC)**:
    *   **Public 项目**: 所有人（包括匿名用户）可以下载/查看中间产物。
    *   **Private 项目**:
        *   **Project Owner**: 可查看。
        *   **Platform Admin**: 可查看（用于排查系统故障）。
        *   **其他用户**: **拒绝访问 (403)**。中间产物的 API 必须复用 Core API 的统一鉴权逻辑，严禁越权访问。

### 4.4 用户原始数据管理 (User Source Code Management)
用户的源码是系统中**最敏感**的资产，必须在安全性与性能之间取得平衡。

**1. 存储布局 (Storage Layout)**
我们在 Object Storage 中采用完全隔离的路径结构：
*   路径模板: `s3://{bucket}/sources/{project_id}/{commit_hash}.zip`
*   **不可变性**: 一旦写入，该 Commit 的源码包即为**只读**。分析器永远只读取此 Zip 包，确保分析结果的可复现性 (Reproducibility)。

**2. 加密存储 (Encryption at Rest)**
*   对于 **Private** 项目，上传或克隆的源码在写入 S3 时，强制开启 **服务端加密 (SSE-S3 或 SSE-KMS)**。
*   这确保了即使底层存储介质泄露，攻击者也无法还原用户的私有代码。

**3. Git 仓库缓存策略 (Git Caching)**
*   针对 Git URL 输入，我们采用 **Cache-Aside** 策略：
    1.  Worker 拉取代码 (`git clone`)。
    2.  立即打包为标准 Zip 并上传至 S3 对应路径。
    3.  后续分析直接下载 S3 上的 Zip 包。
*   **理由**: 避免因频繁拉取大仓库触发 GitHub 限流，同时解决分支游标移动导致的代码不一致问题。

**4. 数据擦除 (Data Scrubbing)**
*   当用户“删除项目”时，系统执行**硬删除**逻辑。
*   **数据库**: 立即删除 Project 元数据。
*   **S3**: 触发异步清理任务（Garbage Collector），在 24 小时内物理删除该 Project ID 下的所有源码包和中间产物。
*   **备份与合规**: 若存在冷备份或快照，需定义删除传播策略（可延迟但必须可追踪）。

### 4.5 审计与合规 (Audit & Compliance)
1. **审计日志**：记录关键操作（项目删除、产物下载、权限变更）。
2. **数据分类**：私有源码与中间产物视为敏感数据，默认最小权限原则。
3. **合规要求**：预留 GDPR/企业内控等合规扩展点（数据导出、访问记录）。

## 7. 容量规划与成本预估 (Capacity Planning & Cost Estimation)

本节提供系统容量规划的参考基准，帮助团队进行资源预算和扩容决策。

### 7.1 单次分析资源消耗基准

基于对典型开源项目的分析测试，得出以下经验数据：

| 项目规模 | 代码行数 | 文件数 | 分析耗时 | CPU 峰值 | 内存峰值 | 图节点数 | 图边数 |
|---------|---------|-------|---------|---------|---------|---------|--------|
| 小型 | < 10K LoC | < 100 | 10-30s | 1 core | 512MB | ~1K | ~3K |
| 中型 | 10K-100K LoC | 100-500 | 1-5min | 2 cores | 2GB | ~10K | ~50K |
| 大型 | 100K-500K LoC | 500-2000 | 5-20min | 4 cores | 8GB | ~100K | ~500K |
| 超大型 | > 500K LoC | > 2000 | 20-60min | 8 cores | 16GB | ~500K | ~2M |

**关键指标公式（经验估算）**:
```
分析时间(s) ≈ 文件数 × 0.1 + 代码行数 / 5000
内存需求(GB) ≈ 代码行数 / 50000 + 0.5
图节点数 ≈ 代码行数 / 10
图边数 ≈ 图节点数 × 4
```

### 7.2 系统容量规划

#### 7.2.1 按 DAU 规模的资源配置

| 规模 | DAU | 日分析任务 | Core API | Go Worker | PostgreSQL | Neo4j | MinIO | Redis |
|-----|-----|-----------|----------|-----------|------------|-------|-------|-------|
| MVP | 100 | 50 | 1×2C4G | 2×2C4G | 1×2C4G | 1×4C8G | 1×2C4G 100GB | - |
| 成长期 | 1K | 500 | 2×4C8G | 5×4C8G | 1×4C16G | 1×8C32G | 1×4C8G 1TB | 1×2C4G |
| 成熟期 | 10K | 5000 | 4×8C16G | 20×4C8G | 2×8C32G (主从) | 3×16C64G (集群) | 分布式 10TB | 3×4C16G (哨兵) |

#### 7.2.2 存储容量增长预估

```
每个项目平均存储:
├── 源码包: 10MB (压缩后)
├── 图数据 IR: 源码 × 2
├── AST Dump: 源码 × 5 (仅保留 30 天)
└── 报告产物: 5MB

月度存储增长 = 新项目数 × 30MB + 分析次数 × 20MB

示例 (成长期):
- 月新增项目: 200
- 月分析次数: 15000
- 月存储增长: 200 × 30MB + 15000 × 20MB ≈ 306GB
- 年存储需求: ~4TB (含冷数据清理后)
```

### 7.3 Neo4j 性能调优指南

大型项目的图写入是常见瓶颈，以下是调优建议：

#### 7.3.1 批量写入优化

```cypher
// ❌ 错误：逐条写入
CREATE (f:Function {id: $id, name: $name, ...})

// ✅ 正确：UNWIND 批量写入
UNWIND $nodes AS node
CREATE (f:Function)
SET f = node

// 推荐批次大小: 1000-5000 节点/批
```

#### 7.3.2 索引与写入顺序

```
写入策略:
1. 首次导入时临时关闭约束 (非唯一索引)
2. 按依赖顺序写入: Package → File → Struct/Interface → Function → Edge
3. 写入完成后重建索引
4. 事务拆分: 每 10000 个操作一个事务，避免内存溢出
```

#### 7.3.3 内存配置

```
# neo4j.conf (8C32G 节点)
dbms.memory.heap.initial_size=16g
dbms.memory.heap.max_size=16g
dbms.memory.pagecache.size=12g
dbms.memory.transaction.total.max=8g
```

### 7.4 成本预估 (云服务)

以 AWS 为例，成长期（1K DAU）月度成本参考：

| 服务 | 规格 | 月成本 (USD) |
|-----|------|-------------|
| EKS (Kubernetes) | 2 节点 m5.xlarge | $280 |
| RDS PostgreSQL | db.r5.large (Multi-AZ) | $350 |
| Neo4j Aura | Professional 8GB | $650 |
| S3 | 1TB + 传输 | $50 |
| ElastiCache Redis | cache.r5.large | $180 |
| ALB | 标准负载均衡 | $40 |
| CloudWatch | 日志+指标 | $100 |
| **合计** | | **~$1,650/月** |

**成本优化建议**:
- MVP 阶段使用 Neo4j Community 自建，可节省 $650/月
- 冷数据迁移到 S3 Glacier，存储成本降低 70%
- 使用 Spot 实例运行 Worker，计算成本降低 60-70%

## 8. 高可用与灾备设计 (HA & Disaster Recovery)

### 8.1 可用性目标

| 服务层 | SLA 目标 | RTO | RPO |
|-------|---------|-----|-----|
| Core API | 99.9% | 5 min | 0 |
| 图查询 | 99.5% | 15 min | 1 hour |
| 分析任务 | 99% | 30 min | N/A (可重试) |
| 数据存储 | 99.99% | 1 hour | 5 min |

### 8.2 组件高可用设计

#### 8.2.1 Core API

```
架构: 无状态多副本 + 负载均衡
├── 最小副本数: 2 (跨 AZ)
├── HPA: CPU > 70% 自动扩容
├── PDB: maxUnavailable=1
├── 健康检查: /health (liveness) + /ready (readiness)
└── 优雅关闭: 30s 超时 + 连接排空
```

#### 8.2.2 PostgreSQL

```
架构: 主从复制 + 自动故障转移
├── 主库: 1 实例 (写入)
├── 从库: 1-2 实例 (读取 + 热备)
├── 复制模式: 同步复制 (RPO=0)
├── 故障转移: Patroni / RDS Multi-AZ
└── 连接池: PgBouncer (transaction mode)

备份策略:
├── 全量备份: 每日 03:00 (pg_basebackup)
├── 增量备份: WAL 归档 (每 5 分钟)
├── 保留周期: 全量 7 天, WAL 30 天
└── 异地备份: S3 Cross-Region Replication
```

#### 8.2.3 Neo4j

```
MVP (单机):
├── 数据备份: neo4j-admin backup (每日)
├── 备份存储: S3
└── 恢复测试: 每月一次

成熟期 (集群):
├── 架构: 3 节点 Causal Cluster
├── Core 节点: 3 (写入法定人数)
├── Read Replica: 1-2 (读取扩展)
├── 故障转移: 自动 Leader 选举 (< 30s)
└── 备份: 从 Read Replica 执行，不影响主库

注意: Neo4j Community 不支持集群，
      生产环境需升级至 Enterprise 或使用 Neo4j Aura
```

#### 8.2.4 MinIO / S3

```
架构: 纠删码 + 多 AZ
├── 数据冗余: EC 4+2 (可容忍 2 节点故障)
├── 版本控制: 开启 (防误删)
├── 生命周期: 30 天后转 Glacier
└── 跨区复制: 关键数据开启 CRR

云托管 (S3):
├── 存储类: S3 Standard (热) + S3 IA (温) + Glacier (冷)
├── 持久性: 99.999999999% (11 个 9)
└── 可用性: 99.99%
```

#### 8.2.5 Worker 可靠性

```
设计原则: 任务可重试，Worker 可失败

机制:
├── 心跳超时: 5 分钟无心跳自动回收任务
├── 任务重试: 最多 3 次，指数退避
├── 死信队列: 失败 3 次后进入人工处理队列
├── 幂等写入: GraphDB 写入前检查 JobKey
└── 隔离策略: 每个 Worker Pod 限制 1 并发任务

K8s 配置:
  resources:
    requests:
      cpu: "2"
      memory: "4Gi"
    limits:
      cpu: "4"
      memory: "8Gi"
  securityContext:
    runAsNonRoot: true
    readOnlyRootFilesystem: true
```

### 8.3 灾备演练计划

| 场景 | 频率 | 步骤 | 验收标准 |
|-----|------|------|---------|
| PostgreSQL 主库故障 | 季度 | 强制切换从库为主 | 切换 < 5min, 数据无丢失 |
| Neo4j 数据恢复 | 季度 | 从备份恢复到新实例 | 恢复 < 1h, 数据完整 |
| 全区域故障 | 年度 | 切换到 DR 区域 | RTO < 4h, RPO < 1h |
| 任务队列堆积 | 月度 | 触发 Worker 紧急扩容 | 队列清空 < 30min |

### 8.4 监控告警配置

```yaml
# Prometheus AlertManager 规则示例
groups:
  - name: code-scalpel-critical
    rules:
      - alert: APIHighErrorRate
        expr: rate(http_requests_total{status=~"5.."}[5m]) / rate(http_requests_total[5m]) > 0.05
        for: 5m
        labels:
          severity: critical
        annotations:
          summary: "API 错误率超过 5%"

      - alert: JobQueueBacklog
        expr: pg_jobs_pending_count > 100
        for: 15m
        labels:
          severity: warning
        annotations:
          summary: "待处理任务积压超过 100"

      - alert: Neo4jMemoryPressure
        expr: neo4j_dbms_memory_heap_used_bytes / neo4j_dbms_memory_heap_max_bytes > 0.9
        for: 10m
        labels:
          severity: warning
        annotations:
          summary: "Neo4j 堆内存使用率超过 90%"

      - alert: PostgreSQLReplicationLag
        expr: pg_replication_lag_seconds > 30
        for: 5m
        labels:
          severity: critical
        annotations:
          summary: "PostgreSQL 复制延迟超过 30 秒"

      - alert: WorkerCrashLoop
        expr: rate(kube_pod_container_status_restarts_total{container="go-worker"}[1h]) > 5
        labels:
          severity: critical
        annotations:
          summary: "Go Worker 频繁重启"
```

## 9. 重构路线图 (Refactoring Roadmap)

### 9.1 里程碑总览

```mermaid
gantt
    title Code Scalpel 重构路线图
    dateFormat  YYYY-MM-DD
    section 基础设施
    M1-项目结构重组       :m1, 2024-01-01, 2w
    M2-标准 IR 定义       :m2, after m1, 1w
    M3-容器化             :m3, after m2, 1w
    section MVP
    M4-Core API 骨架      :m4, after m3, 3w
    M5-前端 MVP           :m5, after m4, 3w
    M6-端到端集成         :m6, after m5, 2w
    section 成长期
    M7-工程化补齐         :m7, after m6, 3w
    M8-多语言支持         :m8, after m7, 4w
```

### 9.2 里程碑详情与验收标准

---

#### **M1: 项目结构重组**

**目标**: 将单体 CLI 工具重构为可扩展的包结构

**产出**:
```text
/
├── cmd/
│   ├── server/           # Core API 入口
│   ├── worker/           # 多语言分析 Worker 入口
│   └── cli/              # 保留原 CLI 功能（可选）
├── pkg/
│   ├── analyzer/
│   │   └── golang/       # Go 语言分析器
│   ├── graph/
│   │   ├── model/        # 图数据结构定义
│   │   └── neo4j/        # Neo4j 客户端
│   ├── storage/
│   │   └── s3/           # S3/MinIO 客户端
│   ├── queue/            # 任务队列抽象
│   └── api/              # HTTP Handler
├── internal/             # 内部实现
├── proto/                # Protobuf 定义
├── web/                  # Next.js 前端
├── deployments/
│   ├── docker/
│   └── k8s/
├── scripts/              # 构建与部署脚本
└── docker-compose.yml
```

**验收标准**:
- [ ] 所有现有测试通过 (`go test ./...`)
- [ ] `cmd/cli` 保持原有 CLI 功能可用
- [ ] `pkg/analyzer/golang` 可独立导入使用
- [ ] 依赖关系清晰，无循环导入

**依赖**: 无

---

#### **M2: 标准图数据 IR 定义**

**目标**: 定义跨语言统一的分析结果格式

**产出**:
- `proto/ir/v1/analysis.proto` - Protobuf 定义
- `pkg/graph/model/ir.go` - Go 结构体
- `pkg/graph/model/ir_test.go` - 序列化/反序列化测试

**验收标准**:
- [ ] Protobuf 定义完成，包含所有节点/边类型
- [ ] Go 代码可编译生成 `.pb.go` 文件
- [ ] 现有 Go 分析器输出可转换为 IR 格式
- [ ] 提供 IR → Neo4j 的写入工具函数

**依赖**: M1

---

#### **M3: 容器化**

**目标**: 将各组件打包为可独立部署的容器

**产出**:
- `deployments/docker/Dockerfile.server` - Core API 镜像
- `deployments/docker/Dockerfile.worker` - 多语言 Worker 镜像
- `docker-compose.yml` - 本地开发环境编排
- `.github/workflows/build.yml` - CI 镜像构建

**验收标准**:
- [ ] `docker compose up` 可启动完整本地环境
- [ ] API 镜像大小 < 50MB (使用 distroless)
- [ ] Worker 镜像包含 Go 工具链 (约 200MB)
- [ ] 镜像安全扫描无高危漏洞

**依赖**: M2

---

#### **M4: Core API 骨架**

**目标**: 实现最小可用的后端 API

**产出**:
- 用户认证 (注册/登录/JWT)
- 项目 CRUD
- 文件上传 (S3 预签名 URL)
- 任务提交与状态查询
- 基础图查询接口

**验收标准**:
- [ ] API 文档生成 (OpenAPI 3.0)
- [ ] 单元测试覆盖率 > 60%
- [ ] 集成测试通过 (使用 Testcontainers)
- [ ] 可通过 Postman/curl 完成完整工作流:
  ```
  注册 → 登录 → 创建项目 → 上传代码 → 触发分析 → 查询状态 → 获取图数据
  ```

**依赖**: M3

---

#### **M5: 前端 MVP**

**目标**: 实现最小可用的 Web 界面

**产出**:
- 登录/注册页面
- 项目列表与创建
- 文件上传组件
- 任务状态展示
- 基础图可视化 (AntV G6)

**验收标准**:
- [ ] 响应式设计，支持桌面/平板
- [ ] 图可视化支持缩放、拖拽、节点点击
- [ ] 支持 1000 节点渲染无卡顿 (FPS > 30)
- [ ] E2E 测试覆盖核心流程 (Playwright)
- [ ] Lighthouse 性能评分 > 80

**依赖**: M4

---

#### **M6: 端到端集成**

**目标**: 完成 MVP 版本，可供内部测试使用

**产出**:
- Worker 与 Core API 通过队列连接
- 分析结果写入 Neo4j
- 前端展示完整分析图谱
- 部署到测试环境

**验收标准**:
- [ ] 完整用户故事可执行:
  ```
  用户上传 Zip → 系统分析 → 用户在页面查看调用图
  ```
- [ ] 分析任务失败可重试，状态正确更新
- [ ] 并发 5 个分析任务无冲突
- [ ] 测试环境稳定运行 48 小时无崩溃

**依赖**: M4, M5

---

#### **M7: 工程化补齐**

**目标**: 达到生产级别的安全性与可观测性

**产出**:
- Worker 沙箱化 (gVisor/seccomp)
- 资源配额与超时控制
- 任务重试与死信队列
- Prometheus 指标暴露
- Grafana 仪表盘
- 告警规则配置

**验收标准**:
- [ ] Worker 运行恶意代码不会影响宿主机
- [ ] 超大仓库 (> 100K LoC) 分析不会 OOM
- [ ] 失败任务自动重试，超限进入死信
- [ ] 关键指标仪表盘可用:
  - API 请求量/延迟/错误率
  - 任务队列深度
  - Worker 利用率
  - Neo4j 查询性能
- [ ] 告警规则触发后 5 分钟内通知

**依赖**: M6

---

#### **M8: 多语言支持 (Java/Python)**

**目标**: 扩展分析能力到 Java 和 Python

**产出**:
- 多语言 `worker` 容器镜像 (LANGUAGE=java/python/...)
- 语言自动检测逻辑
- 任务路由到对应 Worker

**验收标准**:
- [ ] Java 项目分析: Spring Boot 示例项目
- [ ] Python 项目分析: Django 示例项目
- [ ] 三种语言输出格式一致 (统一 IR)
- [ ] 混合语言项目支持分别分析

**依赖**: M7

---

### 9.3 里程碑依赖图

```
M1 (结构重组)
 │
 ▼
M2 (IR 定义)
 │
 ▼
M3 (容器化)
 │
 ├───────────────┐
 ▼               ▼
M4 (API)  ──▶  M5 (前端)
 │               │
 └───────┬───────┘
         ▼
       M6 (集成)
         │
         ▼
       M7 (工程化)
         │
         ▼
       M8 (多语言)
```

### 9.4 风险与缓解措施

| 风险 | 概率 | 影响 | 缓解措施 |
|-----|------|------|---------|
| Neo4j 写入性能不足 | 中 | 高 | 提前进行基准测试；准备批量写入优化方案 |
| AntV G6 大图渲染卡顿 | 中 | 中 | 实现渐进式加载；限制单次展示节点数 |
| Worker 沙箱兼容性问题 | 低 | 中 | 预留 Docker 原生隔离作为降级方案 |
| 团队 Go 经验不足 | 低 | 中 | 安排技术培训；代码审查严格把关 |
| 第三方依赖安全漏洞 | 中 | 高 | 启用 Dependabot；定期安全扫描 |
