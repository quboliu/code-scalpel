# TODO-061A commands

- `sed /home/quboliu/.agents/skills/diagnose/SKILL.md`：读取 diagnose skill。
- `sed 深度整改TODO计划-20260708.md` / `tail commands.md`：确认 TODO-061 验收和既有命令日志格式。
- `go test -count=1 ./internal/bootstrap ./pkg/artifact ./pkg/hooks`：复现 schema drift，三个包稳定失败。
- `find CONTEXT.md docs/adr/*.md` / `sed CONTEXT.md` / `sed docs/adr/0019... docs/adr/0020...`：读取领域上下文和相关资产/产物 ADR。
- `rg latest_successful_run_id|CREATE TABLE projects|AutoMigrate...`：定位失败表结构来源。
- `sed internal/bootstrap/seed_assets_test.go internal/bootstrap/seed_test_helpers_test.go`：确认 demo seed 测试手写旧 `projects` 表。
- `sed pkg/artifact/orchestrator_test.go pkg/hooks/dispatcher_test.go`：确认 artifact/hooks 测试手写旧 `projects` 表。
- `apply_patch`：新增 `internal/testschema.RequireSQLiteProjectTable`，集中创建 SQLite `projects` 测试表并断言 sentinel 列。
- `apply_patch`：迁移 `internal/bootstrap`、`pkg/artifact`、`pkg/hooks` 三处失败测试到共享 helper，删除散落 `CREATE TABLE projects`。
- `gofmt -w internal/testschema/sqlite.go internal/bootstrap/seed_test_helpers_test.go pkg/artifact/orchestrator_test.go pkg/hooks/dispatcher_test.go && go test -count=1 ./internal/bootstrap ./pkg/artifact ./pkg/hooks`：最小失败循环通过。
- `rg -n "CREATE TABLE projects" internal/bootstrap pkg/artifact pkg/hooks`：无输出，确认三个目录不再散落手写 projects 表。
- `go test ./...`：全量后端测试通过。
- `git diff --check` / `git diff --cached --name-only` / `git diff --cached --check` / `git diff --cached --stat`：提交前检查通过；首次 cached check 发现任务文档末尾空白行，清理后通过。
- `git commit -m "test(schema): converge sqlite project schema"`：后端提交 `b88a8ea`。
- `git push`：推送后端 `feat/studio-nodes`，`2e7235f..b88a8ea`。
