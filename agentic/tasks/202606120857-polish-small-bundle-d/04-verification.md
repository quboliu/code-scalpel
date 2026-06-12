# 验证记录

## 已执行

1. `go test ./pkg/api/graph ./internal/bootstrap ./internal/bootstrap/assetcore ./pkg/memory ./pkg/events ./pkg/assets ./pkg/lexicon ./pkg/artifact`
   - 结果：失败。
   - 原因：默认 Go build cache 位于 `/home/quboliu/.cache/go-build`，当前沙盒对该路径只读。

2. `mkdir -p /tmp/go-cache`
   - 结果：成功。

3. `GOCACHE=/tmp/go-cache go test ./pkg/api/graph ./internal/bootstrap ./internal/bootstrap/assetcore ./pkg/memory ./pkg/events ./pkg/assets ./pkg/lexicon ./pkg/artifact`
   - 结果：首次发现并修复测试夹具问题；最终通过。
   - 覆盖：QA 路径、bootstrap memory 清洗、assetcore published pointer 迁移、memory legacy 导入、events/assets payload、lexicon/artifact。

4. `GOCACHE=/tmp/go-cache go build ./...`
   - 结果：通过。

## 迁移幂等验证

- 第 3 项：新增 `internal/bootstrap/assetcore/step07_published_version_constraints_test.go`，重复执行迁移并断言索引存在，同时断言 PostgreSQL FK DDL 含 `pg_constraint` guard。
- 第 6 项：新增 `internal/bootstrap/migrate_memory_global_owner_test.go`，重复执行清洗并断言旧 `global` 伪 owner 行只归属到平台账户。

## 未执行

- 按用户纪律，未运行 git、docker、compose、live 栈，未连接数据库。
