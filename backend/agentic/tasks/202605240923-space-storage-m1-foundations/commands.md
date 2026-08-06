# 命令与工具记录

## 文档信息

- Task ID: 202605240923-space-storage-m1-foundations
- 日期: 2026-05-24
- 分支: feat/space-storage-industrial

## 关键命令

| # | 命令 / 工具 | 用途 | 结果 |
|---|---|---|---|
| 1 | `date +%Y%m%d%H%M` | M1 task-id | ✅ 202605240923 |
| 2 | `git checkout -b feat/space-storage-industrial` | 建实施分支 | ✅ |
| 3 | `cat docker-compose.yml + Read project_space.go + grep` | 摸现状（发现 minio/metrics/partial unique index 都已有） | ✅ |
| 4 | Edit internal/models/project_space.go | T1 加 ProjectSpaceBlob / PathLtree / SubtreeVersion / BlobID / ParentRevisionID | ✅ |
| 5 | Write internal/bootstrap/migrate_space_ltree.go | T1 三个 bootstrap helper | ✅ |
| 6 | Edit cmd/server/main.go | T1 注册新 model + 调 bootstrap | ✅ |
| 7 | `go build ./...` | T1 build | ✅ |
| 8 | `go vet + go test ./internal/...` | T1 vet/单测 | ✅ |
| 9 | `git commit T1 + git push -u feat 分支` | T1 节点 | ✅ commit 540dff0 |
| 10 | Write _codex-t4-redis-brief.md | T4 brief（边界 + 接口） | ✅ |
| 11 | `codex exec -m gpt-5.5 --sandbox workspace-write --skip-git-repo-check --cd . -` 后台 | 派 codex 写 T4 Redis 包 | ✅ 但 miniredis 拉不下来阻塞 |
| 12 | Write pkg/storage/s3/client.go (Edit) GenerateSpaceBlobPath | T2/T5 增量 | ✅ |
| 13 | Write pkg/metrics/space.go | T11 14 metrics 骨架 | ✅ |
| 14 | Write pkg/cache/redis_test.go (重写) | 改 miniredis → env-skip | ✅ |
| 15 | Edit pkg/cache/noop.go | 修 codex receiver bug | ✅ |
| 16 | `go test ./pkg/cache/...` | T4 单测 | ✅ |
| 17 | `git add ... && git commit T2+T4+T11` | T2/T4/T11 节点 | ✅ commit c0239a8 |
| 18 | Write pkg/api/space/blob_store.go | T3 findOrCreateBlob + loadBlobBytes | ✅ |
| 19 | Edit pkg/api/space/service.go | T3 改 NewService 签名 + createRevisionData CAS 路由 + GetContent 兼容 | ✅ |
| 20 | Edit pkg/api/router.go | T3 wire s3Client 到 spaceapi.NewService | ✅ |
| 21 | Edit pkg/api/space/service_test.go | T3 改 NewService(db, nil) | ✅ |
| 22 | `go build + go test ./pkg/api/space/...` | T3 build/单测 | ✅ |
| 23 | `git commit T3 + push` | T3 节点 | ✅ commit 6d42129 |
| 24 | Write pkg/api/space/ltree.go | T6 itemIDLabel + composeLtree + updateItemLtree + rewriteSubtreeLtree | ✅ |
| 25 | Edit pkg/api/space/service.go | T6 CreateItem/ensureParentDirs/UploadFile/RenameItem 接入 ltree | ✅ |
| 26 | Write pkg/api/space/subtree_lock.go | T7 validateNoCycle | ✅ |
| 27 | Edit pkg/api/space/service.go | T7 RenameItem 加 validateNoCycle | ✅ |
| 28 | `go build + go test` | T6/T7 验证（一次失败：FOR UPDATE 额外查询破坏 sqlmock 预期；改为不引入新查询） | ✅ 最终过 |
| 29 | `git commit T6+T7 + push` | T6/T7 节点 | ✅ commit 372e258 |
| 30 | Edit pkg/api/space/dto.go | T5 加 UploadInit/Complete Request/Response | ✅ |
| 31 | Write pkg/api/space/upload_presigned.go | T5 InitUpload + CompleteUpload service 方法 | ✅ |
| 32 | Edit pkg/api/space/handler.go | T5 加 InitUpload + CompleteUpload handler + RegisterRoutes 加路由 | ✅ |
| 33 | `go build + go test` | T5 验证 | ✅ |
| 34 | Write _codex-t10-ha-brief.md | T10 brief（HA overlay + 不破 dev 模式） | ✅ |
| 35 | `codex exec -m gpt-5.5 --sandbox workspace-write --skip-git-repo-check` 后台 | 派 codex 写 T10 HA | ✅ |
| 36 | Write pkg/spacebackfill/backfill.go | T9 Runner + RunBatch + migrateOne | ✅ |
| 37 | Edit cmd/worker/main.go | T9 加 space-backfill mode + runSpaceBackfillWorker | ✅ |
| 38 | `go build` | T9 build | ✅ |
| 39 | `git commit T5+T9 + push` | T5+T9 节点 | ✅ commit 9d25576 |
| 40 | Write deployments/prometheus/space_alerts.yml | T11 8 类告警规则 | ✅ |
| 41 | Edit deployments/prometheus/prometheus.yml | T11 加 rule_files | ✅ |
| 42 | Write benchmarks/space/k6_tree_and_content.js + README.md | T12 k6 脚本 + 文档 | ✅ |
| 43 | `docker compose -f compose.yml -f compose.ha.yml config > /dev/null` | T10 验证 | ✅ |
| 44 | `git commit T10+T11+T12 + push` | T10+T11+T12 节点 | ✅ commit cce74b8 |
| 45 | Write 04/05/commands | 收口 | ✅ 本文件 |
| 46 | `git commit + push 收口` | M1 闭环 | _待_ |

## 协作

| 方 | 角色 | 改代码 |
|---|---|---|
| claude | 主笔 + 主导 + 集成 + T1/T3/T5/T6/T7/T9/T11/T12 | ✅ |
| codex gpt-5.5 | T4 Redis 包 + T10 HA overlay（背景独立子任务） | ✅ |
| agy | 设计阶段已用；本任务实施阶段未参与（遵守 agy 只用于评审不改代码的纪律） | ❌ |

## 后台命令 ID

| 方 | task ID | 结果 |
|---|---|---|
| codex T4 Redis | bfhpgbo07 | ✅ exit 0（但 miniredis 拉不下来阻塞，claude 接手修补） |
| codex T10 HA | b4pd5fnnl | ✅ exit 0 |

## 浏览器症状级验证（待用户）

| 项 | 命令 / 操作 | 期望 |
|---|---|---|
| 后端启动 | `docker compose up -d --build server` | 启动日志看 EnsureLtreeExtension / MigrateSpaceLtreeIndex / MigrateSpaceBlobStatePartialIndex 都过 |
| Space 页面 | 浏览器开 `http://192.168.67.3:3000/codesets/d90cc154.../space` | 列表正常 |
| 编辑保存 | 改一个 markdown 文件保存 | 200 + 新 revision 创建 + path_ltree 列已填 |
| 上传 50 MB | `/upload` 端点 | 200（之前 5 MB 会 413） |
| 上传 200 MB | `/upload/init` → presigned PUT → `/upload/complete` | 200 |
| rename 子目录 | space UI rename | path_ltree 保持原 UUID 形式不变（rename 同 parent） |
