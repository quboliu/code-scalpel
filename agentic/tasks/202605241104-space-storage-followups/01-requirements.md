# 01 - 需求分析（M1+M2 Follow-ups）

- Task ID：202605241104-space-storage-followups
- 日期：2026-05-24
- 任务级别：A 级（多模块小规模 + 一处 P 级前端依赖）
- Parent：`tasks/202605240923-space-storage-m1-foundations/` 和 `tasks/202605241047-space-storage-m2-collab/` 的遗留

## 一、需求背景

M1 和 M2 实施时明确留了 4 项 follow-up（详见各自 05-delivery.md 第 4 节）。用户决定在合并到 main 之前先把这些做掉。

## 二、范围

| # | 项 | 谁 | 备注 |
|---|---|---|---|
| FU1 | Service 层 GetTree/GetContent 接 Redis cache + AfterCommit 失效 | claude | M1 时 cache client 已 wire 到 router 但 service 没读 cache |
| FU2 | server /health endpoint + docker-compose healthcheck | claude | hocuspocus depends_on service_healthy 首次启动会 flap |
| FU3 | 前端 Plate editor 接 Yjs / Hocuspocus | codex | 评估后实施 |
| FU4 | 1M items seeder 脚本（不真跑，只交付脚本） | claude | k6 fixture 缺口 |

## 三、目标

- ✅ FU1：GetTree/GetContent 缓存命中；写后 DEL；singleflight 防击穿
- ✅ FU2：server healthcheck 通过；hocuspocus 不卡
- ✅ FU3：前端能拉 collab-token + 连 Hocuspocus；默认关闭，UI toggle 控制
- ✅ FU4：seeder 脚本就绪（不跑，等用户授权）

## 四、非目标

- ❌ 真跑压测（用户明确"先不做实测，先把 follow-up 做完合并 main 再实测"）
- ❌ Sentinel 客户端切换（v2）
- ❌ PgBouncer 切流（v2）

## 五、验收

| AC | 项 | 结果 |
|---|---|---|
| AC1 | go build + go test 全过 | ✅ |
| AC2 | web/app npx tsc + vitest 全过 | ✅ 14/100 |
| AC3 | feat 分支 → main rebase / merge 成功 | ✅ |
| AC4 | main push 远端 | ✅ |

## 六、FU2 运行态修复补充（2026-05-24）

### 需求背景

FU2 原本在 `deployments/docker-compose.yml` 为 server 增加 `/health` healthcheck，但 healthcheck 使用 `wget`。server runtime 镜像是 `gcr.io/distroless/static-debian12:nonroot`，distroless 镜像不提供 shell、wget、curl、which 等常用工具。部署时 Docker Compose 将 `codescalpel-server` 判定为 unhealthy，导致依赖 `condition: service_healthy` 的 hocuspocus 无法启动。

### 目标与非目标

- 目标：确认 healthcheck 失败原因，保留 server healthcheck，并让 distroless runtime 内的 healthcheck 可执行。
- 目标：保持 hocuspocus 的 `depends_on: condition: service_healthy` 语义。
- 目标：最小改动，不影响 server API、端口、数据、鉴权、存储和其他服务。
- 非目标：移除 healthcheck、替换 distroless runtime 镜像、放宽 hocuspocus 依赖条件。

### 输入输出

- 输入：现有 `/health` endpoint、server Dockerfile、docker-compose server healthcheck 配置。
- 输出：一个可复制进 distroless 镜像的最小 Go healthcheck binary；compose healthcheck 改为执行该 binary。

### 影响范围

- `cmd/healthcheck/main.go`：新增健康检查命令。
- `deployments/docker/Dockerfile.server`：builder 阶段构建 healthcheck binary，runtime 阶段复制到 `/app/healthcheck`。
- `deployments/docker-compose.yml`：server healthcheck test 改为 `["CMD", "/app/healthcheck"]`。
- `tasks/202605241104-space-storage-followups/`：补充本次修复的分析、设计、验证和闭环记录。

### 约束条件

- runtime 镜像继续使用 distroless nonroot。
- 不新增外部依赖。
- healthcheck 只依赖 Go 标准库。
- commit message 必须包含 `task: 202605241104-space-storage-followups`。

### 风险点

- 当前会话无法访问 Docker daemon，运行态验证可能受限，需要在验证文档中明确记录。
- 如果 server 监听端口或 `/health` 路径未来变更，healthcheck binary 需同步调整。
- binary 需要静态编译并复制到 distroless 镜像，否则 healthcheck 会继续失败。

### 验收标准

- `go build ./cmd/healthcheck` 通过。
- `go build ./cmd/server` 通过。
- `docker compose -f deployments/docker-compose.yml config` 通过。
- 可访问 Docker daemon 的环境中，`docker compose up -d --build server hocuspocus` 后 `codescalpel-server` 状态为 healthy，`codescalpel-hocuspocus` 正常启动。
