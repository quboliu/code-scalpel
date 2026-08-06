# 02 - 现状分析（FU2 healthcheck 运行态修复）

- Task ID：202605241104-space-storage-followups
- 日期：2026-05-24
- 任务级别：A 级（部署阻塞修复，涉及 Dockerfile 与 compose 配置）

## 一、当前功能实现位置

- server runtime 镜像：`deployments/docker/Dockerfile.server`
- Docker Compose server 服务：`deployments/docker-compose.yml`
- server `/health` 路由：`pkg/api/router.go`
- hocuspocus 依赖 server healthy 状态：`deployments/docker-compose.yml`

## 二、关键代码路径

1. `deployments/docker-compose.yml` 构建 `code-scalpel-server:latest`。
2. `deployments/docker/Dockerfile.server` 用 `golang:1.25.5-alpine` 构建 `/server`，再复制到 `gcr.io/distroless/static-debian12:nonroot` runtime。
3. server 启动后在 `pkg/api/router.go` 注册 `GET /health`。
4. Docker daemon 按 compose healthcheck 执行 `wget -q --spider http://localhost:8080/health`。
5. 因 runtime 镜像没有 `wget`，healthcheck 命令无法 exec，容器被标记为 unhealthy。
6. hocuspocus 配置 `depends_on.server.condition: service_healthy`，因此 Docker Compose 中止依赖启动。

## 三、数据流 / 调用链

```text
Docker Compose
  -> server healthcheck command
  -> container runtime exec "wget"
  -> distroless image 查找 executable
  -> exec failed
  -> server unhealthy
  -> hocuspocus depends_on service_healthy 不满足
```

实际 API 数据面不是主要问题：用户提供的 server logs 显示 `auth/me`、`projects` 等接口返回 200；`pkg/api/router.go` 也已注册 `/health` endpoint。

## 四、已知问题

- 原 `04-verification.md` 记录“镜像里有 wget”，但当前 Dockerfile runtime 是 distroless，该结论不成立。
- healthcheck 依赖了 runtime 镜像里不存在的外部命令。
- 当前会话执行 `docker inspect`、`docker logs`、`docker exec` 时无法连接 Docker daemon，返回 `permission denied while trying to connect to the docker API at unix:///var/run/docker.sock`，因此不能在本会话直接复现运行态 inspect 证据。
- 当前会话 `curl http://localhost:8080/health` 返回连接失败，说明本会话看不到用户描述中的运行态 server。

## 五、相关模块、接口、配置

| 类型 | 路径 | 关系 |
|---|---|---|
| Dockerfile | `deployments/docker/Dockerfile.server` | 需要新增 healthcheck binary 构建和复制 |
| Compose | `deployments/docker-compose.yml` | 需要替换 server healthcheck test |
| API | `pkg/api/router.go` | 已有 `/health` endpoint，不需要改 API |
| 新命令 | `cmd/healthcheck/main.go` | 新增 distroless 可执行健康检查器 |

## 六、可能受影响的上下游

- 上游：Docker build cache、Go module build。
- 下游：server 健康状态、hocuspocus 启动顺序、依赖 `service_healthy` 的未来服务。
- 不影响：数据库结构、公共 API、鉴权、存储数据、前端 runtime 行为。

## 七、根因判断

根因高度确定：server healthcheck 使用 `wget`，但 server runtime 镜像为 distroless，没有 `wget`。这会使 Docker healthcheck 命令本身失败，即使 server 进程和 `/health` endpoint 正常，也会被 Docker 标记为 unhealthy。

本会话未能通过 Docker daemon 获取 `inspect` 原文，因为权限受限；该限制只影响运行态验证，不改变配置与镜像内容之间的直接矛盾。
