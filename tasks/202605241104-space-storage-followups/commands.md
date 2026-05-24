# 命令记录（Follow-ups）

- Task ID: 202605241104-space-storage-followups
- 日期: 2026-05-24

| # | 命令 / 工具 | 用途 | 结果 |
|---|---|---|---|
| 1 | `date +%Y%m%d%H%M` | FU task-id | ✅ 202605241104 |
| 2 | Edit deployments/docker-compose.yml | FU2 加 server healthcheck (wget /health) | ✅ |
| 3 | Edit pkg/api/router.go + cmd/server/main.go | FU1 wire cache to Router | ✅ |
| 4 | Edit pkg/api/space/service.go | FU1 加 cache 字段 + ListTree singleflight + GetContent immutable cache + 6 处 invalidateProjectTreeCache | ✅ |
| 5 | Edit pkg/api/space/service_test.go + upload_presigned.go | FU1 nil cache 兼容 + CompleteUpload invalidate | ✅ |
| 6 | `gofmt -w` router.go | import 顺序 | ✅ |
| 7 | `go build ./...` + `go test ./pkg/api/space/...` | FU1 build/test | ✅ |
| 8 | Write benchmarks/space/seed_1m.go | FU4 1M COPY seeder | ✅ |
| 9 | Write _codex-fu3-yjs-brief.md | FU3 brief | ✅ |
| 10 | `codex exec -m gpt-5.5 --sandbox workspace-write` 后台 | 派 codex FU3 前端 Yjs | ✅ exit 0 (b0jwqskhu) |
| 11 | codex 写 use-space-collab.ts | FU3 hook | ✅ |
| 12 | codex 改 web/app/package.json | FU3 加 yjs / y-protocols / @hocuspocus/provider | ✅ |
| 13 | codex 改 SpaceShell / MarkdownEditor / SpaceEditorHost / SpaceToolbar | FU3 接入 + toggle | ✅ |
| 14 | `git commit FU1+FU2+FU4 + push` | 节点 | ✅ commit e247926 |
| 15 | `cd web/app && npx tsc --noEmit` | FU3 typecheck | ✅（无新增 type debt） |
| 16 | `cd web/app && npx vitest run` | FU3 单测 | ✅ 14/100 |
| 17 | Write 01/04/05/commands | 收口 | ✅ 本文件 |
| 18 | `git add ... && git commit FU3 + 收口 + push` | 收口 commit | _本步骤_ |
| 19 | `git checkout main && git merge --no-ff feat/space-storage-industrial` | merge | _本步骤_ |
| 20 | `git push origin main` | push main | _本步骤_ |

## 协作

| 方 | 角色 | 改代码 |
|---|---|---|
| claude | FU1 / FU2 / FU4 + 总集成 + merge main | ✅ |
| codex gpt-5.5 | FU3 前端 Yjs binding | ✅ |
| agy | 未参与 | ❌ |

## 后台命令 ID

| 方 | task ID | 结果 |
|---|---|---|
| codex FU3 | b0jwqskhu | ✅ exit 0 |
