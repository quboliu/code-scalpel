# 验证记录

## 静态与单元验证

- 已执行 `gofmt -w pkg/api/graph/dto.go pkg/api/graph/service.go pkg/api/graph/handler.go pkg/api/router.go pkg/api/graph/layout_rebuild_test.go`，格式化成功。
- 已执行 `GOCACHE=/tmp/m7-rebuild-gocache go test ./pkg/api/graph`，通过。

## 全量验证

- 已执行 `GOCACHE=/tmp/m7-rebuild-gocache go build ./...`，通过。
- 已执行 `GOCACHE=/tmp/m7-rebuild-gocache go test ./...`，通过。

## 覆盖项

- owner-only 鉴权：`TestRebuildProjectLayoutRequiresOwner` 验证非 owner 访问 `POST /projects/:id/graph/layout/rebuild` 返回 `403` 且未触发 precomputer。
- 并发幂等：`TestRebuildProjectLayoutReturnsAlreadyRunning` 验证同项目已有 rebuild 运行时返回 `already_running`。
- 版本键：`TestRebuildProjectLayoutUsesLatestSuccessfulJobVersion` 验证传入 precomputer 的 `analysisVersion` 来自最新成功 job 的 `completed_at.UTC().Format(time.RFC3339Nano)`，并忽略失败 job。
- HTTP 响应：`TestRebuildProjectLayoutHandlerReturnsAccepted` 验证 owner 触发后返回 `202` 与 `{ "status": "started" }`。

## 外部报告

已写入 `/tmp/m7-rebuild-report.md`，记录本次改动和验证命令结果。

## 未执行项

- 按用户要求未运行 git 命令。
- 按用户要求未运行 docker 命令。
