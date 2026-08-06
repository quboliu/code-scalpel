# 03 - 方案设计（FU2 healthcheck 运行态修复）

- Task ID：202605241104-space-storage-followups
- 日期：2026-05-24
- 任务级别：A 级

## 一、候选方案对比

| 方案 | 做法 | 优点 | 缺点 | 结论 |
|---|---|---|---|---|
| A | 移除 server healthcheck | 变更最少 | 破坏用户要求，hocuspocus 失去 `service_healthy` 语义 | 不采用 |
| B | runtime 镜像换成 alpine / debian 并安装 wget | 简单直接 | 破坏 distroless 安全决定，扩大镜像攻击面 | 不采用 |
| C | 改 hocuspocus `depends_on` 为 service_started | 避开 unhealthy 阻塞 | 破坏启动顺序语义，可能恢复 race | 不采用 |
| D | 新增 Go healthcheck binary，复制到 distroless，compose 执行 binary | 保留 distroless 和 healthcheck 语义，不新增依赖 | 需要多构建一个小 binary | 采用 |

## 二、最终方案与选择理由

采用方案 D：

1. 新增 `cmd/healthcheck/main.go`。
2. healthcheck binary 用 Go 标准库执行 `GET http://localhost:8080/health`。
3. HTTP 200 时 `exit 0`，非 200、请求失败或超时均 `exit 1`。
4. `deployments/docker/Dockerfile.server` builder 阶段一并构建 `/healthcheck`。
5. runtime 阶段复制 `/healthcheck` 到 `/app/healthcheck`。
6. `deployments/docker-compose.yml` 的 server healthcheck 改为 `["CMD", "/app/healthcheck"]`。

选择理由：Go binary 可以静态编译，适合 distroless；不需要 shell、wget、curl 或包管理器；保持现有 `/health` endpoint 和 hocuspocus `service_healthy` 语义。

## 三、变更点清单

- 新增：`cmd/healthcheck/main.go`
- 修改：`deployments/docker/Dockerfile.server`
- 修改：`deployments/docker-compose.yml`
- 补充：`tasks/202605241104-space-storage-followups/01-requirements.md`
- 新增：`tasks/202605241104-space-storage-followups/02-current-state.md`
- 新增：`tasks/202605241104-space-storage-followups/03-design.md`
- 更新：`tasks/202605241104-space-storage-followups/04-verification.md`
- 更新：`tasks/202605241104-space-storage-followups/05-delivery.md`
- 更新：`tasks/202605241104-space-storage-followups/commands.md`

## 四、接口 / 数据结构 / 配置变更

- 公共 API：无变更，继续使用既有 `GET /health`。
- 数据结构：无变更。
- 数据库：无变更。
- 配置：compose server healthcheck 命令从 `wget` 改为 `/app/healthcheck`。
- 镜像内容：server runtime 镜像新增 `/app/healthcheck` 可执行文件。

## 五、兼容性影响

- 对外行为不变。
- 如果 `/health` 返回 200，Docker healthcheck 应判定 healthy。
- 如果 server 未启动、监听失败或 `/health` 非 200，healthcheck 仍会失败，符合预期。

## 六、回滚方案

- 首选回滚：`git revert <本次提交>`。
- 临时回滚：把 `deployments/docker-compose.yml` 的 server healthcheck test 改回旧命令或暂时移除 healthcheck。但移除 healthcheck 不符合长期要求，只能作为应急手段。

## 七、验证方案

1. `go build ./cmd/healthcheck`
2. `go build ./cmd/server`
3. `docker compose -f deployments/docker-compose.yml config`
4. 如 Docker daemon 可用，执行 `cd deployments && docker compose up -d --build server hocuspocus`
5. 如 Docker daemon 可用，执行 `docker inspect --format '{{json .State.Health}}' codescalpel-server` 确认 `Status` 为 `healthy`
6. 如 Docker daemon 可用，执行 `docker ps --filter name=codescalpel-hocuspocus` 确认 hocuspocus 正常运行

当前会话 Docker daemon 权限受限时，第 4 到 6 项必须记录为未执行，并交由有 Docker 权限的环境补验。
