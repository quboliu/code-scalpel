# TODO-061A 当前状态

## 复现

命令：

```bash
go test -count=1 ./internal/bootstrap ./pkg/artifact ./pkg/hooks
```

失败包：

- `internal/bootstrap`
- `pkg/artifact`
- `pkg/hooks`

共同症状：

```text
SQL logic error: table projects has no column named latest_successful_run_id
```

## 根因证据

- `models.Project` 已包含 `latest_successful_run_id` 与 `latest_successful_completed_at`。
- `internal/migrate/registry.go` 已包含 `0129_project_latest_run_id_column` 与 `0130_project_latest_completed_at_column`。
- 三个失败测试都在 SQLite 内存库中手写 `CREATE TABLE projects (...)`，且没有这些列。
- 这些单元测试不走 Postgres migration registry，因此真实生产迁移链无法保护它们。

## 架构问题

测试 schema 的 seam 不在模型或迁移 registry，而是散落在多个测试函数的 SQL 字符串里。字段新增后，业务模型写入路径会带新列，但测试表仍停留在旧结构，导致全量测试红灯和实际业务风险混在一起。
