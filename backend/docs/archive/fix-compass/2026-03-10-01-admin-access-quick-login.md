# 管理员访问罗盘

## 目的

为本地排查和重复部署提供一套固定、可重复的管理员访问方式，避免每次重部署后重新注册或翻查源码配置。

## 统一策略

- Code Scalpel Web 在服务启动时自动创建并刷新本地管理员账号。
- 登录页默认预填管理员邮箱和密码，重部署后可直接登录。
- 需要账号密码的基础设施页面统一收敛到固定凭据，便于排查。

## 管理页面与账号

| 页面 | 地址 | 用户名/邮箱 | 密码 | 说明 |
| --- | --- | --- | --- | --- |
| Code Scalpel Web | `http://localhost:3000/login` | `admin@codescalpel.local` | `Admin123456!` | API Server 启动时自动创建/刷新 |
| Neo4j Browser | `http://localhost:7474` | `neo4j` | `Admin123456!` | 图数据库管理页 |
| MinIO Console | `http://localhost:9001` | `admin` | `Admin123456!` | 对象存储管理页 |
| Grafana | `http://localhost:3001` | `admin` | `Admin123456!` | 监控仪表盘 |

补充：

- Prometheus `http://localhost:9090` 默认不要求登录。

## 代码落点

- 启动时自动创建管理员账号：
  [internal/bootstrap/demo_user.go](/home/quboliu/WorkSpace/code-scalpel/internal/bootstrap/demo_user.go)
- 管理员默认配置：
  [internal/config/config.go](/home/quboliu/WorkSpace/code-scalpel/internal/config/config.go)
- 登录页预填：
  [web/app/src/app/login/page.tsx](/home/quboliu/WorkSpace/code-scalpel/web/app/src/app/login/page.tsx)
- 前端预填环境变量：
  [deployments/docker-compose.yml](/home/quboliu/WorkSpace/code-scalpel/deployments/docker-compose.yml)

## 重部署命令

```bash
docker compose -f deployments/docker-compose.yml up -d --build
```

## 验证步骤

1. 打开 `http://localhost:3000/login`，确认邮箱和密码已预填。
2. 直接提交登录表单，确认可进入项目页。
3. 分别访问 Neo4j、MinIO、Grafana，确认凭据可用。
