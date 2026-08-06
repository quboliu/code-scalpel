# 验证记录

## 格式化

- `gofmt -w pkg/api/artifact/repository_gorm.go pkg/api/artifact/service.go pkg/api/artifact/rerun.go pkg/api/artifact/status.go pkg/api/router.go pkg/api/artifact/service_m2_test.go`
- 结果：exit 0，无输出。

## 静态检查

- `go vet ./pkg/api/artifact/...`
- 最终结果：exit 0，无输出。
- 备注：第一次执行时因默认 `GOCACHE` 指向只读 `/home/quboliu/.cache/go-build` 失败；改用 `/tmp/code-scalpel-go-cache` 后通过，随后原始命令在缓存可用后也通过。

## artifact 包测试

- `go test -count=1 ./pkg/api/artifact/...`
- 最终结果：exit 0。

```text
ok  	github.com/quboliu/code-scalpel/backend/pkg/api/artifact	0.025s
```

- 备注：首次执行失败在 `newArtifactAPITestDB` 的 `projects` 测试表缺少 `latest_successful_run_id` / `latest_successful_completed_at`。期间工作树出现并行变更，测试 helper 增加这两列后，原始测试命令通过。该 helper 变更不是本 artifact seam 实施内容。

## artifact 包构建

- `go build ./pkg/api/artifact`
- 结果：exit 0，无输出。

## server 构建

- `go build ./cmd/server`
- 结果：exit 1。

```text
go: writing stat cache: open /home/quboliu/go/pkg/mod/cache/download/github.com/quboliu/code-scalpel/backend/@v/v0.0.0-20260707075211-83a84700a262.info941963292.tmp: read-only file system
# github.com/quboliu/code-scalpel/backend/pkg/api
pkg/api/router.go:321:54: cannot use r.db (variable of type *gorm.DB) as doccollection.Repository value in argument to doccollectionapi.NewService: *gorm.DB does not implement doccollection.Repository (missing method CountCollectionsBySlug)
```

结论：artifact 构造错误已消除；失败点是工作树中并行的 doccollection repository seam 尚未完成 router 注入，且 Go module cache 在 home 目录只读。本任务按用户约束未修改 doccollection 的 router 行。

## 全仓构建

- `go build ./...`
- 结果：exit 1。

```text
go: writing stat cache: open /home/quboliu/go/pkg/mod/cache/download/github.com/quboliu/code-scalpel/backend/@v/v0.0.0-20260707075211-83a84700a262.info444187673.tmp: read-only file system
# github.com/quboliu/code-scalpel/backend/pkg/api
pkg/api/router.go:321:54: cannot use r.db (variable of type *gorm.DB) as doccollection.Repository value in argument to doccollectionapi.NewService: *gorm.DB does not implement doccollection.Repository (missing method CountCollectionsBySlug)
```

结论同 server 构建：阻塞点不在 artifact seam。

## 额外检查

- `rg -n "s\\.db" pkg/api/artifact/service.go pkg/api/artifact/rerun.go pkg/api/artifact/status.go`
- 结果：exit 1，无输出，表示目标文件不再有 `s.db` 调用。
