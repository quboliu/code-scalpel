| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `git status --short` | 查看任务开始时工作区状态，确认已有组长实现的 `internal/migrate/` 为未提交内容 | 成功；发现 `agentic/tasks/202607051745-versioned-migrations/` 与 `internal/migrate/` 未跟踪 |
| 2 | `rg -n "type Migration\|func NewRunner\|schema_migrations\|Migration\\{" internal/migrate` | 核对 runner / ledger 已有 API 与 ledger 表名 | 成功 |
| 3 | `find scripts/migrations -maxdepth 3 -type f -print` | 盘点将删除的死 SQL 迁移文件 | 成功；列出 16 组 up/down SQL |
| 4 | `rg -n "migrations\|scripts/migrations\|COPY .*migration\|integration-deps\|schema_migrations\|workflow_dispatch\|on:" deployments/docker/Dockerfile.server .github/workflows/ci.yml` | 查找 Dockerfile 与 CI 中迁移目录/集成 job 位置 | 成功 |
| 5 | `nl -ba cmd/server/main.go | sed -n '60,430p'` | 按行号核对迁移与 seed 边界 | 成功 |
| 6 | `rg -n "SetEventPublisher\|Publish\|EventPublisher\|events\\." internal/bootstrap internal/bootstrap/assetcore pkg/memory pkg/assets pkg/routine` | 确认 event publisher 初始化移到 runner 后不会影响 bootstrap 迁移 | 成功；bootstrap/assetcore/memory 未依赖全局 publisher |
| 7 | `rg -n "type Config\|type Embedding\|EmbeddingDimensions\|MemoryBasePath\|Dimensions" internal/config pkg/memory internal/models` | 核对迁移 registry 需要从 `main` 注入的配置字段 | 成功 |
| 8 | `sed -n '132,220p' cmd/server/main.go | rg -o '&models\\.[A-Za-z0-9_]+\\{\\}' | wc -l` | 机械统计当前 AutoMigrate 模型数 | 成功；当前清单为 70 个模型 |
| 9 | `find scripts/migrations -type f -delete && rmdir scripts/migrations` | 删除死代码 SQL 迁移目录 | 成功 |
| 10 | `gofmt -w cmd/server/main.go internal/migrate/registry.go` | 格式化新增 registry 与收敛后的 main | 成功 |
| 11 | `rg -n "EnsureLtreeExtension\|RenameBlobETagColumn\|MigrateTemplateColumnsToDiagramSet\|AutoMigrate\\(\|BackfillAdvisorToUnified\|MigrateSpaceArtifactFlatten\|ensureVectorDim\|assetcore\\.Run\|ImportLegacyGlobal" cmd/server/main.go internal/migrate` | 核对 Postgres 迁移调用已从 main 收敛到 registry | 成功；`cmd/server/main.go` 仅剩 Neo4j 独立 AutoMigrate |
| 12 | `git diff -- internal/migrate/runner.go internal/migrate/ledger.go internal/migrate/runner_test.go` | 确认没有改动组长实现的 runner / ledger / runner_test | 成功；diff 为空 |
| 13 | `GOCACHE=/tmp/codex-gocache go test ./internal/migrate/... -count=1` | 对目标迁移包做快速编译与单测验证 | 成功 |
| 14 | `comm -3 <(git show HEAD:cmd/server/main.go | rg -o '&models\\.[A-Za-z0-9_]+\\{\\}' | sort) <(rg -o '&models\\.[A-Za-z0-9_]+\\{\\}' internal/migrate/registry.go | sort)` | 对比旧 main 与新 registry 的 AutoMigrate 模型集合 | 成功；输出为空，集合一致 |
| 15 | `printf 'old='; git show HEAD:cmd/server/main.go | rg -o '&models\\.[A-Za-z0-9_]+\\{\\}' | wc -l; printf 'new='; rg -o '&models\\.[A-Za-z0-9_]+\\{\\}' internal/migrate/registry.go | wc -l` | 对比旧 main 与新 registry 的 AutoMigrate 模型数量 | 成功；old=70，new=70 |
| 16 | `GOCACHE=/tmp/codex-gocache go build ./... && GOCACHE=/tmp/codex-gocache go vet ./cmd/server ./internal/migrate && GOCACHE=/tmp/codex-gocache go test ./internal/migrate/... -count=1` | 执行用户指定的 build / vet / migrate 单测验证链 | 成功 |
| 17 | `rg -o 'ID: "[0-9]{4}_[^"]+"' internal/migrate/registry.go | wc -l` | 统计注册表迁移条目数量，供 CI 占位断言口径使用 | 成功；当前为 37 条 |
| 18 | `git status --short` | 收尾查看工作区状态 | 成功；仅本任务相关文件变更与删除 |
| 19 | `git diff --check` | 检查 diff whitespace 问题 | 成功；无输出 |
| 20 | `rg -n "scripts/migrations\|/app/migrations\|COPY --from=builder /app/scripts/migrations" .github deployments cmd internal agentic || true` | 初次残留引用搜索 | 成功；命中历史任务文档中的说明性引用 |
| 21 | `rg -n "scripts/migrations\|/app/migrations\|COPY --from=builder /app/scripts/migrations" .github deployments cmd internal scripts || true` | 限定 live code / CI / deploy 路径复查运行时引用 | 成功；无输出 |
| 22 | `apply_patch` | 新增 `internal/migrate/registry.go`，收敛 `cmd/server/main.go`，更新 Dockerfile / CI / 任务文档 | 成功 |

## 组长验证与修复（2026-07-05）
| # | 命令/工具 | 用途 | 结果 |
| --- | --- | --- | --- |
| V1 | 亲手实现 internal/migrate/{runner,ledger,runner_test}.go | 核心 runner（数据安全红线不下放） | 单测绿 |
| V2 | codex 派活：registry + main 收敛 + 删死代码 + CI 门禁 | 机械部分 | build/vet/migrate 测试绿 |
| V3 | 核对 registry 顺序 vs main.go、AutoMigrate 模型数 70=70、config 注入值 | 逐条对齐 | 一致 |
| V4 | docker run --rm pgvector 全新容器 + replay_integration_test | 全新 DB 从零回放 | **首次失败**：0005 在事务内被 25P02 poison |
| V5 | 修 runner.go：applyOne 去事务，裸跑+单独记 ledger | 根因修复（还原非事务语义） | — |
| V6 | 重跑全新 DB 回放（真实 RegistryOptions dim=1024） | 决定性验证 | PASS：37 应用、ledger=37、二次全跳 |
| V7 | DROP schema_migrations 后重跑 | 现有 DB 吸收路径 | PASS：ledger 补回 37、表 72 无损 |
| V8 | docker rm -f 验证容器 | 用完即焚 | 清理 |
