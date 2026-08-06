# TODO-061A 验证记录

## 最小失败循环

修复前：

```bash
go test -count=1 ./internal/bootstrap ./pkg/artifact ./pkg/hooks
```

稳定失败，三个包均指向 `projects.latest_successful_run_id` 缺列。

修复后：

```bash
go test -count=1 ./internal/bootstrap ./pkg/artifact ./pkg/hooks
```

通过：

- `internal/bootstrap`
- `pkg/artifact`
- `pkg/hooks`

## 全量验证

```bash
go test ./...
```

通过。TODO-023 后遗留的全量测试红灯已清除。

## 回归保护

- `internal/testschema.RequireSQLiteProjectTable` 集中创建 SQLite `projects` 测试表。
- helper 建表后断言 `latest_successful_run_id` 与 `latest_successful_completed_at` 存在。
- `internal/bootstrap`、`pkg/artifact`、`pkg/hooks` 不再手写 `CREATE TABLE projects`。
