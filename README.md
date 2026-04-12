# Code Scalpel - Semantic Code Knowledge Graph

Code Scalpel 是一个面向多语言项目的语义分析平台。它支持上传项目源码（ZIP），在后台生成语义图谱，并通过 Web 界面浏览项目、文件和知识图谱。

当前版本已支持：**Go + Java + Rust**（通过多语言 Worker 运行时）。

## 项目承接关系

本仓库承接自原始项目 [`quboliu/code-scalpel`](https://github.com/quboliu/code-scalpel)。

- 历史层面：原始仓库提交历史已合并接入当前仓库，旧历史可在 Git 提交图中追溯。
- 代码基线：当前默认代码基线以本仓库 `code-scalpel` 的实现为准，并未回退到原始项目旧版本。

---

## 1) 架构概览

**核心组件**

- **Frontend (Next.js)**: 用户界面（项目管理 / 上传 / 文件浏览 / 知识图谱）
- **API Server (Go / Gin)**: 认证、项目、上传、图谱接口
- **Worker (Go)**: 多语言分析执行器（LANGUAGE=go/java/rust）
- **PostgreSQL**: 任务队列与业务数据存储
- **Neo4j**: 图谱存储
- **S3/MinIO**: 源码 ZIP 的对象存储
- **Prometheus/Grafana**: 监控（可选）

**部署方式**

- 使用 `docker compose` 一键启动全套服务
- 容器内 Go 版本已统一到 **go1.25.5**

---

## 2) 执行流（Execution Flow）

```text
用户操作
  └─> 前端创建项目 / 上传源码
      └─> API Server 生成上传地址
          └─> 客户端直传 ZIP 到 S3/MinIO
              └─> API Server 确认上传完成
                  └─> 用户点击 “Run Analysis”
                      └─> API Server 创建任务
                          └─> Worker 拉取任务 & 下载 ZIP
                              └─> 解析源码 -> IR
                                  └─> 写入 Neo4j
                                      └─> 前端展示图谱与文件树
```

### 系统时序图（Mermaid）

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant Web as Frontend (Next.js)
    participant API as API Server (Go/Gin)
    participant S3 as Object Storage (S3/MinIO)
    participant DB as PostgreSQL
    participant W as Worker (Go)
    participant N4J as Neo4j

    User->>Web: 登录 / 创建项目
    Web->>API: POST /auth/login /projects
    API->>DB: 写入用户/项目
    API-->>Web: 返回项目ID

    User->>Web: 上传 ZIP
    Web->>API: POST /projects/:id/upload-url
    API->>S3: 生成预签名 URL
    API-->>Web: 返回 upload_url
    Web->>S3: PUT ZIP 文件
    Web->>API: POST /projects/:id/upload-complete

    User->>Web: Run Analysis
    Web->>API: POST /projects/:id/analyze
    API->>DB: 写入任务
    W->>DB: 轮询任务
    W->>S3: 下载 ZIP
    W->>W: 解析源码 -> IR
    W->>N4J: 写入图谱
    API-->>Web: 图谱/文件数据查询
```

---

## 3) 数据流（Data Flow）

**上传与存储**

1. 前端请求 `POST /api/v1/projects/:id/upload-url`
2. API 返回预签名 URL
3. 前端直传 ZIP 至对象存储 (S3/MinIO)
4. 前端通知 `POST /api/v1/projects/:id/upload-complete`

**分析与图谱**

- Worker 下载 ZIP -> 解压 -> 解析 -> 输出 IR
- 写入 Neo4j：节点（Package/Function/Struct/Method/Interface）、边（CALLS/DEFINES/IMPLEMENTS）

**前端展示**

- `/graph` 页面从 API 取图谱数据并使用 G6 可视化
- `/files` 页面从 API 取 ZIP 内文件树 + 文件内容

---

## 4) 页面与地址

完整页面地址、默认管理员凭据和用途总表见：

- [docs/access-pages.md](docs/access-pages.md)

### 4.1 业务页面（Web UI）

默认 Web 地址：`http://localhost:3000`

```
/                         首页
/login                    登录
/register                 注册
/projects                 项目列表
/projects/new             新建项目
/observability            可观测中心
/projects/:id             项目详情
/projects/:id/upload      上传源码
/projects/:id/graph       知识图谱
/projects/:id/files       文件浏览 (File Browser)
```

### 4.1.1 内置管理员账号

本地通过 `docker compose -f deployments/docker-compose.yml up -d` 启动后，API Server 会自动确保以下管理员账号存在：

- 邮箱: `admin@codescalpel.local`
- 密码: `Admin123456!`

说明：

- 该账号由 `DEMO_USER_*` 环境变量控制，默认仅在当前 `docker-compose` 本地部署中启用。
- 每次服务重启都会刷新该账号的密码和显示名，避免环境重建后凭据漂移。
- 不建议在生产环境启用这组默认凭据。

### 4.2 管理与可视化页面（可登录/可访问）

以下是项目中**所有可登录或可直接访问的管理页面**（来自 docker-compose 配置）：\n

- **Code Scalpel Web**: `http://localhost:3000`  \n  作用：项目管理、上传、分析、图谱与文件浏览（需登录）。

- **Neo4j Browser**: `http://localhost:7474`  \n  作用：图数据库管理与查询（默认账号 `neo4j` / `Admin123456!`）。

- **MinIO Console**: `http://localhost:9001`  \n  作用：对象存储管理（默认账号 `admin` / `Admin123456!`）。\n  备注：如果你使用云对象存储，MinIO 可能不会用到。

- **Prometheus UI**: `http://localhost:9090`  \n  作用：监控数据查询与告警（默认无登录）。

- **Grafana**: `http://localhost:3001`  \n  作用：监控仪表盘展示（默认账号 `admin` / `Admin123456!`）。

- **中间产物可视化控制台（静态）**: `http://localhost:8000`  \n  作用：加载 CSV/JSON/RDF 等中间产物并进行可视化检查。  \n  启动方式：在项目根目录执行 `make serve-visualizer`（或 `cd web/visualizer && python3 -m http.server 8000`）。

### 4.3 API 与监控端点（可访问）

- API Base: `http://localhost:8080/api/v1`\n- 健康检查: `http://localhost:8080/health`\n- 就绪检查: `http://localhost:8080/ready`\n- Metrics: `http://localhost:8080/metrics`

---

## 5) API 基础地址

默认 API 地址：`http://localhost:8080/api/v1`

主要接口示例（简要）：

- `POST /auth/register`
- `POST /auth/login`
- `GET /projects`
- `POST /projects`
- `POST /projects/:id/upload-url`
- `POST /projects/:id/upload-complete`
- `POST /projects/:id/analyze`
- `GET /projects/:id/graph`
- `GET /projects/:id/files/tree`
- `GET /projects/:id/files/content?path=...`

---

## 6) 目录结构

```
.
├── cmd/                     可执行入口
│   ├── server/              API Server
│   ├── worker/              多语言 Worker
│   └── cli/                 CLI 工具
├── internal/                配置/模型/数据库
├── pkg/                     业务逻辑
│   ├── api/                 REST API
│   ├── analyzer/            多语言分析器
│   ├── graph/               Neo4j 客户端
│   ├── storage/             S3/MinIO 客户端
│   └── worker/              任务处理逻辑
├── web/                     前端应用
├── deployments/             Docker 与部署配置
├── example/                 示例数据与输出
│   ├── sample_project/
│   ├── testdata/
│   └── output/
└── verification_docs/       验证记录
```

---

## 7) 本地构建与运行

**构建镜像**

```bash
docker compose -f deployments/docker-compose.yml build
```

**启动全套服务**

```bash
docker compose -f deployments/docker-compose.yml up -d
```

启动完成后可直接使用内置管理员账号登录：

- 邮箱: `admin@codescalpel.local`
- 密码: `Admin123456!`

---

## 9) CLI（覆盖 Web 核心操作）

项目现在提供一套类似 `gh` 的平台 CLI，覆盖 Web 端核心操作：

- 认证：登录 / 注册 / 查看当前用户 / 退出
- 项目：创建 / 列表 / 查询 / 更新 / 删除
- 上传：申请预签名地址 + 上传 ZIP + 确认上传
- 分析：触发任务 / 查询任务
- 浏览：图谱查询 / 文件树 / 文件内容

CLI 文档见：

- [docs/cli.md](docs/cli.md)

快速示例：

```bash
make build-cli
./bin/code-scalpel auth login --email admin@codescalpel.local --password Admin123456!
./bin/code-scalpel projects list
./bin/code-scalpel projects upload <project-id> --file ./source.zip
./bin/code-scalpel projects analyze <project-id> --language go --wait
```

---

## 10) 配置说明（S3 / MinIO）

- 默认支持 **云对象存储** 或 **MinIO**
- 配置放在 `.env`，优先使用 `S3_*`

示例（云对象存储）：
```
S3_ENDPOINT=...
S3_PUBLIC_ENDPOINT=...
S3_REGION=...
S3_BUCKET=...
S3_ACCESS_KEY=...
S3_SECRET_KEY=...
S3_USE_SSL=true
```

示例（MinIO）：
```
MINIO_ENDPOINT=minio:9000
MINIO_PUBLIC_ENDPOINT=http://localhost:9000
MINIO_BUCKET=codescalpel
MINIO_ACCESS_KEY=admin
MINIO_SECRET_KEY=Admin123456!
MINIO_USE_SSL=false
```

---

## 11) 说明

- 图谱可视化采用 G6，并支持搜索、包过滤、节点展开、详情侧栏等功能。
- Worker 通过 `LANGUAGE` 环境变量切换语言运行时。
- 文件浏览（File Browser）直接读取对象存储中的 ZIP 并解析结构。

---

如需扩展语言支持、增加图谱导出或权限控制，请继续提出需求。
