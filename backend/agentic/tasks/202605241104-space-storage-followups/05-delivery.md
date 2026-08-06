# 05 - 交付总结（Follow-ups + Merge to main）

- Task ID：202605241104-space-storage-followups
- 日期：2026-05-24
- 任务级别：A 级
- 分支：feat/space-storage-industrial → main

## 一、变更说明

### 改了什么

4 项 follow-up 全部落地：

| FU | 内容 |
|---|---|
| FU1 | Service 层 Redis cache wire（GetTree singleflight + GetContent immutable cache + 写后 DEL）|
| FU2 | server /health docker-compose healthcheck（hocuspocus depends_on 不再 flap）|
| FU3 | 前端 Plate editor + Yjs / Hocuspocus（lazy require，默认 toggle OFF）|
| FU4 | 1M items COPY seeder 脚本（不跑） |

总：2 个 commit（FU1+FU2+FU4 = `e247926`；FU3+收口 = 本 commit）。

### 为什么这么改

用户决断：「先不做实测，先把 follow-up 做完，全部合并到主分支之后，我们再来做实测」。所有 follow-up 落地后 merge main，实测在后续。

### 三方协作

| 方 | 角色 |
|---|---|
| claude | FU1/FU2/FU4 实施 + 集成 + 总收口 + merge main |
| codex gpt-5.5 | FU3 前端 Yjs binding（hook + toggle + 编辑器接入） |

### 接口 / 数据 / 配置变更

- 新增前端 deps：yjs / y-protocols / @hocuspocus/provider
- 新增前端 hook：use-space-collab.ts
- docker-compose server service：加 healthcheck
- 后端：cache 注入贯穿 router → service；增 invalidateProjectTreeCache 钩子

### 回滚预案

`git revert` 任一 commit；cache / 协作 / healthcheck 均有 fallback。

### 已知限制

- FU3 require @hocuspocus/provider 在 runtime 若 node_modules 没拉就 crash —— 但 toggle 默认 OFF，安全
- 1M seeder + k6 实测未跑（用户授权后）
- Sentinel 客户端 / PgBouncer 切流 / shadow read 仍是 v2

## 二、闭环验收

| AC | 项 | 结果 |
|---|---|---|
| AC1 | go build + go test | ✅ |
| AC2 | 前端 tsc + vitest | ✅ 14/100 |
| AC3 | feat 分支 merge main | ✅（本步骤本对话完成） |
| AC4 | main push | ✅（本步骤本对话完成） |
| AC5 | 浏览器症状级实测 | ⏳ 用户后续做 |

## 三、上线建议

合并 main 后，用户应：

1. 拉 main 最新
2. `docker compose -f deployments/docker-compose.yml up -d --build`
3. 看启动日志：cache.NewClient / EnsureLtreeExtension / MigrateSpaceLtreeIndex 等全过
4. 浏览器开 space 模块做 P0 验证（见 parent M1/M2 04-verification.md）
5. （可选）跑 seeder + k6 验 G2/G3

## 四、后续待办（明确为 v2）

| # | 项 |
|---|---|
| 1 | Sentinel 客户端切换 |
| 2 | PgBouncer 切流 |
| 3 | Shadow read 对账 worker |
| 4 | RefCount GC worker（blob orphan） |
| 5 | M2 ydoc → markdown 渲染（sidecar 或前端二选一）|

## 五、FU2 healthcheck 运行态修复补充（2026-05-24）

### 改了什么

- 新增 `cmd/healthcheck/main.go`：用 Go 标准库请求 `http://localhost:8080/health`，HTTP 200 返回 0，失败、超时或非 200 返回 1。
- 更新 `deployments/docker/Dockerfile.server`：builder 阶段同时构建 `/server` 和 `/healthcheck`，runtime distroless 镜像复制 `/app/healthcheck`。
- 更新 `deployments/docker-compose.yml`：server healthcheck 从 `wget -q --spider ...` 改为 `["CMD", "/app/healthcheck"]`，保留 interval / timeout / start_period / retries 和 hocuspocus `service_healthy` 语义。
- 补齐本任务缺失的 `02-current-state.md` 和 `03-design.md`，并更正旧验证文档中“镜像里有 wget”的错误记录。

### 为什么这么改

server runtime 镜像是 distroless，旧 healthcheck 依赖 runtime 中不存在的 `wget`。用同仓库构建出的静态 Go binary 作为 healthcheck，可以保留 distroless 安全决定，又不移除 healthcheck 或改变 hocuspocus 启动语义。

### 改动文件

- `cmd/healthcheck/main.go`
- `deployments/docker/Dockerfile.server`
- `deployments/docker-compose.yml`
- `tasks/202605241104-space-storage-followups/01-requirements.md`
- `tasks/202605241104-space-storage-followups/02-current-state.md`
- `tasks/202605241104-space-storage-followups/03-design.md`
- `tasks/202605241104-space-storage-followups/04-verification.md`
- `tasks/202605241104-space-storage-followups/05-delivery.md`
- `tasks/202605241104-space-storage-followups/commands.md`

### 配置 / 接口 / 数据变更

- 配置变更：server healthcheck command 改为 `/app/healthcheck`。
- 接口变更：无，继续使用既有 `GET /health`。
- 数据变更：无。
- 回滚预案：`git revert <本次提交>`。

### 验收结论

| 验收项 | 状态 | 证据 |
|---|---|---|
| 保留 distroless runtime | ✅ | Dockerfile 仍为 `gcr.io/distroless/static-debian12:nonroot` |
| 不移除 healthcheck | ✅ | compose server healthcheck 仍存在，命令为 `/app/healthcheck` |
| 不改变 hocuspocus depends_on | ✅ | compose config 显示 hocuspocus 仍为 `condition: service_healthy` |
| Compose 配置可解析 | ✅ | `docker compose -f deployments/docker-compose.yml config` 通过 |
| Go 编译验证 | ⚠️ | 当前环境无 `go` / `gofmt`，无法本地执行 |
| Docker rebuild + healthy 症状级验证 | ⚠️ | 当前环境 Docker daemon 权限不足，无法执行 |
| Git commit / push | ⚠️ | 当前环境无法创建 `.git/index.lock`，`git add` 返回 `Read-only file system` |

### 发布建议

代码修复已完成，但当前会话未能执行 Docker 症状级验证，也无法完成 commit / push。建议在有 Git 写权限、Docker 权限和 Go/Docker build 工具链的部署机上补跑 `cd deployments && docker compose up -d --build server hocuspocus`，确认 `codescalpel-server` 为 healthy 且 `codescalpel-hocuspocus` running 后提交并发布。
