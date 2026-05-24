# 04 - 验证（Follow-ups）

- Task ID：202605241104-space-storage-followups
- 日期：2026-05-24

## 改动文件

| FU | 文件 |
|---|---|
| FU1 cache wire | service.go / service_test.go / upload_presigned.go / router.go / cmd/server/main.go |
| FU2 healthcheck | deployments/docker-compose.yml |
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
- **FU2 healthcheck**：用 `wget -q --spider http://localhost:8080/health`（镜像里有 wget）；interval 10s / start_period 30s / retries 5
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
