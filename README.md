# Code Scalpel

Code Scalpel 是一个面向工程师的代码理解与创作平台。它以多语言静态分析、知识图谱与检索为基础，把代码探索、文档协作、图表创作、AI 助手和任务观测收进同一个工作台。

本仓库采用 monorepo：

| 目录 | 技术栈 | 职责 |
| --- | --- | --- |
| [`backend/`](backend/) | Go、Gin、PostgreSQL、Neo4j、Redis、MinIO | API、代码分析 worker、生成任务、CLI 与部署设施 |
| [`frontend/`](frontend/) | Next.js 14、React、TypeScript | Web 工作台、Studio、图谱与各业务模块 |

## 快速开始

### 1. 获取代码与依赖

```bash
git clone git@github.com:quboliu/code-scalpel.git
cd code-scalpel
make setup
make hooks
```

### 2. 启动后端依赖与 API

```bash
cp backend/deployments/.env.example backend/deployments/.env
make backend-stack-up
```

后端 API 默认监听 `http://localhost:8080`，健康检查为：

```bash
curl http://localhost:8080/health
curl http://localhost:8080/ready
```

compose 内的示例密码只用于本机开发。对外部署前必须在 `backend/deployments/.env` 中覆盖数据库、对象存储、JWT、内部令牌和模型密钥。

### 3. 启动前端开发服务器

```bash
make frontend-dev
```

前端固定使用 `http://localhost:3000`。默认以同源相对路径访问 `/api/v1`；跨 origin 调试可参考 [`frontend/.env.example`](frontend/.env.example)。

## 常用命令

```bash
make check          # 两端快速静态检查与单元测试
make gate           # 本地完整质量门
make test           # 两端单元测试
make build          # 构建后端二进制与前端生产包
make backend-gate   # 仅运行 Go 完整质量门
make frontend-gate  # 仅运行 Web 完整质量门
```

`frontend-gate` 会在 Studio 相关代码变更时运行真实栈的 Studio ST 冒烟测试；依赖不可达时按 fail-closed 处理。测试矩阵见 [`frontend/e2e/studio-st/COVERAGE.md`](frontend/e2e/studio-st/COVERAGE.md)。

## 架构

```text
Browser (:3000)
    │
    ├── Next.js Web (frontend/)
    │
    └── /api/v1 → Gin API (:8080, backend/)
                         │
                         ├── PostgreSQL / Redis / MinIO
                         ├── Neo4j knowledge graph
                         ├── analysis and generation workers
                         └── collaboration and render sidecars
```

详细说明：

- 后端能力、API、CLI 与部署：[backend/README.md](backend/README.md)
- 前端模块与开发约定：[frontend/README.md](frontend/README.md)
- 第三方组件声明：[backend/THIRD_PARTY_NOTICES.md](backend/THIRD_PARTY_NOTICES.md)

## 安全

- 不要提交真实 `.env`、私钥、访问令牌或生产数据。
- 使用 Bearer token 调用 API；不要启用 cookie credentials 方式的跨域鉴权。
- 发现漏洞时请通过 GitHub Security Advisories 私下报告，不要在公开 Issue 中披露利用细节。

## 许可证

本项目采用 [Apache License 2.0](LICENSE)。第三方依赖仍适用各自许可证。
