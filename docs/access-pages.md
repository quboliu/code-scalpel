# 页面访问总表

## 说明

本文档集中维护当前项目所有可访问页面、默认管理员账号密码以及页面作用。

适用范围：

- 本地 `docker compose` 部署
- 当前默认地址与默认凭据

## 默认管理员凭据

### Code Scalpel Web

- 登录地址：`http://localhost:3000/login`
- 邮箱：`admin@codescalpel.local`
- 密码：`Admin123456!`
- 说明：由 API Server 启动时自动创建或刷新

### 基础设施控制台

| 系统 | 地址 | 用户名 | 密码 |
| --- | --- | --- | --- |
| Neo4j Browser | `http://localhost:7474` | `neo4j` | `Admin123456!` |
| MinIO Console | `http://localhost:9001` | `admin` | `Admin123456!` |
| Grafana | `http://localhost:3001` | `admin` | `Admin123456!` |

补充：

- Prometheus `http://localhost:9090` 默认无需登录。
- 中间产物可视化页 `http://localhost:8000` 默认无需登录，需手动执行 `make serve-visualizer` 启动。

## 一、业务页面

默认站点：`http://localhost:3000`

| 页面 | 完整地址 | 是否需要登录 | 默认管理员凭据 | 作用 |
| --- | --- | --- | --- | --- |
| 首页 | `http://localhost:3000/` | 否 | 无 | 平台概览与入口页 |
| 登录页 | `http://localhost:3000/login` | 否 | `admin@codescalpel.local / Admin123456!` | 登录进入工作台，页面默认预填管理员账号 |
| 注册页 | `http://localhost:3000/register` | 否 | 无 | 新建普通账号 |
| 项目列表 | `http://localhost:3000/projects` | 是 | `admin@codescalpel.local / Admin123456!` | 查看、筛选和进入项目 |
| 新建项目 | `http://localhost:3000/projects/new` | 是 | `admin@codescalpel.local / Admin123456!` | 创建新的分析项目 |
| 可观测中心 | `http://localhost:3000/observability` | 是 | `admin@codescalpel.local / Admin123456!` | 聚合服务健康、任务分布、最近任务、疑似卡住任务和运维入口 |
| 项目详情 | `http://localhost:3000/projects/:id` | 是 | `admin@codescalpel.local / Admin123456!` | 查看项目概览、任务统计和入口操作 |
| 上传源码 | `http://localhost:3000/projects/:id/upload` | 是 | `admin@codescalpel.local / Admin123456!` | 上传 ZIP 源码包 |
| 知识图谱 | `http://localhost:3000/projects/:id/graph` | 是 | `admin@codescalpel.local / Admin123456!` | 浏览分析生成的图谱数据 |
| 文件浏览 | `http://localhost:3000/projects/:id/files` | 是 | `admin@codescalpel.local / Admin123456!` | 浏览 ZIP 内文件树与文件内容 |

说明：

- `:id` 为项目 ID，需要先登录并创建项目后访问。

## 二、基础设施与管理页面

| 页面 | 完整地址 | 是否需要登录 | 默认管理员凭据 | 作用 |
| --- | --- | --- | --- | --- |
| Neo4j Browser | `http://localhost:7474` | 是 | `neo4j / Admin123456!` | 图数据库查询、调试和数据校验 |
| MinIO Console | `http://localhost:9001` | 是 | `admin / Admin123456!` | 对象存储桶、对象和访问配置管理 |
| Grafana | `http://localhost:3001` | 是 | `admin / Admin123456!` | 查看监控仪表盘 |
| Prometheus UI | `http://localhost:9090` | 否 | 无 | 查询指标和目标状态 |
| 中间产物可视化页 | `http://localhost:8000` | 否 | 无 | 查看 CSV、JSON、RDF 等中间产物，需手动启动静态服务 |

## 三、API 与诊断端点

| 端点 | 完整地址 | 是否需要登录 | 默认管理员凭据 | 作用 |
| --- | --- | --- | --- | --- |
| API Base | `http://localhost:8080/api/v1` | 部分接口需要 | `admin@codescalpel.local / Admin123456!` | 业务 API 基础路径 |
| 健康检查 | `http://localhost:8080/health` | 否 | 无 | 进程健康状态 |
| 就绪检查 | `http://localhost:8080/ready` | 否 | 无 | 检查 PostgreSQL 和 Neo4j 可用性 |
| Metrics | `http://localhost:8080/metrics` | 否 | 无 | Prometheus 抓取指标 |
| Go Worker Metrics | `http://localhost:9091/metrics` | 否 | 无 | Go worker Prometheus 指标 |
| Go Worker Ready | `http://localhost:9091/ready` | 否 | 无 | Go worker 就绪检查 |
| Java Worker Metrics | `http://localhost:9092/metrics` | 否 | 无 | Java worker Prometheus 指标 |
| Java Worker Ready | `http://localhost:9092/ready` | 否 | 无 | Java worker 就绪检查 |
| Rust Worker Metrics | `http://localhost:9093/metrics` | 否 | 无 | Rust worker Prometheus 指标 |
| Rust Worker Ready | `http://localhost:9093/ready` | 否 | 无 | Rust worker 就绪检查 |

## 四、快速验证

1. 打开 `http://localhost:3000/login`，确认邮箱和密码已默认填入。
2. 使用 `admin@codescalpel.local / Admin123456!` 登录 Web。
3. 分别访问 Neo4j、MinIO、Grafana，确认控制台凭据可用。
4. 访问 `http://localhost:8080/ready`，确认返回 `ready`。
