# TODO-061A 测试 schema 收敛需求

## 背景

TODO-023 完成后，后端 `go test ./...` 仍然失败。失败不是 session/security 改动引起，而是多个 SQLite 单元测试手写了旧版 `projects` 表，缺少 `models.Project` 当前字段：

- `latest_successful_run_id`
- `latest_successful_completed_at`

## 目标

- 修复 `internal/bootstrap`、`pkg/artifact`、`pkg/hooks` 中当前可复现的 schema drift。
- 将这些测试的 `projects` 表创建收敛到共享 helper，避免同一模型字段在多个测试 SQL 中散落。
- helper 必须在建表后断言模型关键列存在，后续字段漂移能在 schema seam 直接失败。
- 不改业务语义，不触碰主栈数据。

## 非目标

- 本切片不完成 TODO-061 全量“AutoMigrate 生产退场”。
- 本切片不把全仓所有手写 SQLite schema 一次性迁移完。
