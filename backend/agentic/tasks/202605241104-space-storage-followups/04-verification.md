# 04 - 验证（Follow-ups）

- Task ID：202605241104-space-storage-followups
- 日期：2026-05-24

## 改动文件

| FU | 文件 |
|---|---|
| FU1 cache wire | service.go / service_test.go / upload_presigned.go / router.go / cmd/server/main.go |
| FU2 healthcheck | deployments/docker-compose.yml / deployments/docker/Dockerfile.server / cmd/healthcheck/main.go |
| FU3 前端 Yjs（codex） | web/app/package.json + use-space-collab.ts (新) + MarkdownEditor.tsx + SpaceShell.tsx + SpaceEditorHost.tsx + SpaceToolbar.tsx + codex 子目录 tasks/202605241113-fu3-plate-yjs-collab/ |
| FU4 seeder | benchmarks/space/seed_1m.go |

## 自动验证

| 项 | 命令 | 结果 |
|---|---|---|
| Go build | `go build ./...` | ✅ 全包过 |
| Go 单测 | `go test ./pkg/api/space/... ./pkg/cache/... ./internal/...` | ✅ |
| 前端 typecheck | `cd web/app && npx tsc --noEmit` | ✅（services-i18n.test 历史 type debt 与 FU3 无关） |
| 前端单测 | `cd web/app && npx vitest run` | ✅ 14 文件 / 100 case |
| docker-compose | `docker compose config` | ✅ 解析通过 |

## 关键设计 / 边界

- **FU1 cache key 策略**：tree 用 `space:tree:{project_id}` + 写后 DEL（不带 version；rollback-safe）；revision 用 `space:content:{rev_id}` + 5 min TTL（revision 不可变）
- **FU1 singleflight**：tree miss 用 `c.DoOnce(key, ...)` 包，5 000 并发只回源 1 次
- **FU2 healthcheck 原记录更正**：旧记录写“镜像里有 wget”，但 server runtime 为 distroless，实际不提供 wget/curl/shell。本次改为复制 Go healthcheck binary 到 `/app/healthcheck`，compose healthcheck 直接执行该 binary；interval 10s / start_period 30s / retries 5 保持不变。
- **FU3 lazy require**：`require('@hocuspocus/provider')` 在函数体内，toggle 默认 OFF；node_modules 未必有包但 typecheck 过
- **FU3 默认关闭**：SpaceToolbar 有 toggle，需要用户主动开启协作模式
- **FU4 seeder 不跑**：用户授权才执行；脚本支持 `-count` 参数

## 待用户实测（合并 main 后）

| P | 项 |
|---|---|
| P0 | `docker compose up -d --build server hocuspocus` 启动看 server healthcheck → hocuspocus 不再 flap |
| P0 | 浏览器开 space 模块编辑 markdown；保存后再开 → cache 命中（看 Redis） |
| P1 | 协作模式 toggle 开启 → 拉 token 200 + 连 Hocuspocus |
| P1 | 跑 seeder：`go run benchmarks/space/seed_1m.go -project ... -owner ... -count 1000000` |
| P1 | 跑 k6：`k6 run benchmarks/space/k6_tree_and_content.js`（需要 BASE_URL / TOKEN / PROJECT_ID env） |

## 回滚

| 影响 | 步骤 |
|---|---|
| 全 FU 回滚 | `git revert e247926 + <FU3 commit>` |
| 仅关 cache | 不设 REDIS_ENDPOINT，noop fallback |
| 仅关协作 toggle | 默认就是 OFF |
| 仅关 healthcheck | 删 docker-compose healthcheck 段 |

## FU2 运行态修复补充验证（2026-05-24）

### 根因验证

| 项 | 命令 | 结果 |
|---|---|---|
| 运行态 health inspect | `docker inspect --format '{{json .State.Health}}' codescalpel-server` | ❌ 当前会话 Docker API 权限不足：`permission denied while trying to connect to the docker API at unix:///var/run/docker.sock` |
| server 日志 | `docker logs --tail 80 codescalpel-server` | ❌ 当前会话 Docker API 权限不足 |
| 容器内执行旧 healthcheck | `docker exec codescalpel-server wget -q --spider http://localhost:8080/health` | ❌ 当前会话 Docker API 权限不足 |
| 宿主机访问 `/health` | `curl -i --max-time 5 http://localhost:8080/health` | ❌ 当前会话连接不到 `localhost:8080` |
| 静态配置核对 | `rg -n "distroless|healthcheck|/health|Dockerfile.server|codescalpel-server|wget" ...` | ✅ 确认 server runtime 为 distroless，compose 旧 healthcheck 依赖 wget，`/health` 已注册 |

结论：本会话无法读取用户运行中的 Docker 容器状态；但仓库内 Dockerfile 与 compose 配置已经足以确认根因：distroless runtime 中不存在旧 healthcheck 依赖的 `wget`。

### 修复后自动验证

| 项 | 命令 | 结果 |
|---|---|---|
| Compose 配置解析 | `docker compose -f deployments/docker-compose.yml config` | ✅ 通过 |
| Compose healthcheck 展开 | `docker compose -f deployments/docker-compose.yml config \| rg -n "healthcheck\|/app/healthcheck\|codescalpel-server\|depends_on" -C 3` | ✅ server healthcheck 已展开为 `CMD /app/healthcheck`；hocuspocus 仍为 `condition: service_healthy` |
| Go 格式化 | `gofmt -w cmd/healthcheck/main.go` | ❌ 当前环境没有 `gofmt`：`command not found` |
| Go 工具链 | `go version` | ❌ 当前环境没有 `go`：`command not found` |
| Docker build | `cd deployments && docker compose build server` | ❌ 当前环境 Docker buildx activity 目录在只读 `$HOME/.docker` 下，且后续 Docker daemon 不可访问 |
| Docker up | `cd deployments && docker compose up -d --build server hocuspocus` | ❌ 当前环境 Docker daemon socket 不可访问 |
| Diff 空白检查 | `git diff --check` | ✅ 通过 |

### 症状级验证状态

当前会话因为 Docker daemon 权限不足，无法完成以下症状级验证：

- `codescalpel-server` rebuild 后 health 状态变为 `healthy`
- `codescalpel-hocuspocus` 在 `service_healthy` 条件满足后正常启动

代码已按根因完成最小修复；发布前建议在有 Docker 权限的部署机上补跑：

```bash
cd deployments
docker compose up -d --build server hocuspocus
docker inspect --format '{{json .State.Health}}' codescalpel-server
docker ps --filter name=codescalpel-hocuspocus
```
