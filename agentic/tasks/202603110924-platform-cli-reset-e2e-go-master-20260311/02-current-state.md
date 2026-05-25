# 202603110924-platform-cli-reset-e2e-go-master-20260311 现状分析

## 当前功能实现位置

- 平台 CLI 入口：
  - `cmd/cli/main.go`
  - `cmd/cli/platform.go`
- 旧版离线分析 CLI：
  - `cmd/cli/legacy_analysis.go`
- 本地部署编排：
  - `deployments/docker-compose.yml`
- CLI 文档：
  - `docs/cli.md`

## 关键代码路径

本次验证计划依赖以下平台 CLI 路径：

1. `auth login`
2. `projects create`
3. `projects upload`
4. `projects analyze --wait`
5. `projects jobs`
6. `jobs get`
7. `projects graph`
8. `projects files tree`
9. `projects files content`

## 数据流/调用链

计划中的运行链路为：

1. CLI 登录获取 token
2. CLI 创建项目
3. CLI 通过预签名 URL 上传 ZIP 并调用确认上传接口
4. CLI 触发分析任务
5. server 写入任务，worker 处理任务并写入 PostgreSQL / Neo4j / MinIO
6. CLI 查询任务状态
7. CLI 查询图谱与文件结果

## 已知问题

- 当前本地服务虽然正在运行，但用户明确要求先执行彻底重置，因此现状数据不可作为验证基线
- 历史 CLI 验证文档表明平台 CLI 已覆盖主路径，但仍可能存在“重复分析时缺少 force/confirm”之类的缺口
- 完全清空卷后，系统需要重新完成数据库迁移、对象存储桶初始化、演示管理员注入

## 与本次需求相关的模块、接口、配置、表结构

### 相关服务

- `postgres`
- `neo4j`
- `minio`
- `server`
- `generation-worker`
- `frontend`
- `cli`

### 相关接口

- `POST /api/v1/auth/login`
- `POST /api/v1/projects`
- `POST /api/v1/projects/:id/upload-url`
- `POST /api/v1/projects/:id/upload-complete`
- `POST /api/v1/projects/:id/analyze`
- `GET /api/v1/projects/:id/jobs`
- `GET /api/v1/jobs/:id`
- `GET /api/v1/projects/:id/graph`
- `GET /api/v1/projects/:id/files/tree`
- `GET /api/v1/projects/:id/files/content`

### 相关持久化

- PostgreSQL 数据卷
- Neo4j 数据卷
- MinIO 数据卷
- Prometheus / Grafana 数据卷也会受全量重置影响

## 可能受影响的上下游

- 上游：本地现有验证数据会被完全清空
- 下游：验证生成的新项目、任务、图谱、对象存储内容将成为新的唯一基线
- 若 CLI 存在缺口，可能影响后续平台自动化验收能力
