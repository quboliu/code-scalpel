# 部署与验证

## 文档信息

- Task ID: 202605240925-redis-cache-layer
- 日期: 2026-05-24

## 构建/编译检查

| 验证项 | 命令 | 结果 | 说明 |
| --- | --- | --- | --- |
| 全仓构建 | `GOCACHE=/tmp/codex-gocache /usr/local/go/bin/go build ./...` | ✅ 通过 | Go 输出 module stat cache 只读提示，但命令退出码为 0 |

## 单元测试

| 验证项 | 命令 | 结果 | 说明 |
| --- | --- | --- | --- |
| cache 与 metrics 目标包测试 | `GOCACHE=/tmp/codex-gocache /usr/local/go/bin/go test ./pkg/cache/... ./pkg/metrics/...` | ✅ 通过 | `pkg/cache` 通过，`pkg/metrics` 无测试文件 |

## 集成测试

本任务要求“不做单测以外的功能测试”，因此未启动 docker-compose Redis 或执行端到端集成测试。

当前 `pkg/cache/redis_test.go` 的 live Redis 测试由 `REDIS_TEST_ENDPOINT` 环境变量控制；未设置时会跳过。

## 核心场景冒烟验证

- `Get/Set/Del/SAdd/SIsMember` 的 live Redis 测试存在，但当前环境未配置 `REDIS_TEST_ENDPOINT`，没有实际连 Redis 执行。
- `noop`、`TTL jitter`、`singleflight`、`layerFromKey` 的纯 Go 测试已执行并通过。

## 部署步骤记录

- `deployments/docker-compose.yml` 已新增 `redis:7-alpine` 单实例。
- `server` 服务已新增 `REDIS_ENDPOINT=redis:6379`。
- `server.depends_on` 已新增 Redis healthcheck 依赖。
- 未实际执行 `docker compose up`，因为任务约束不要求单测以外功能测试。

## 实际验证结果记录

- `go mod tidy`: ✅ 通过。
- `go test ./pkg/cache/... ./pkg/metrics/...`: ✅ 通过。
- `go build ./...`: ✅ 通过。

## 未完成/受限验证

原始 T4 要求使用 `github.com/alicebob/miniredis/v2` 编写并执行 Redis 单测。当前环境无法访问 `proxy.golang.org` 或 `github.com` 拉取 miniredis，本机 module cache 也没有 miniredis。因此这一项未按原始要求完成。

已尝试：

- `GOCACHE=/tmp/codex-gocache /usr/local/go/bin/go mod tidy` 初次失败，原因是无法访问 `proxy.golang.org`。
- `GOCACHE=/tmp/codex-gocache GOMODCACHE=/tmp/codex-gomodcache GOPROXY=direct GOSUMDB=off /usr/local/go/bin/go get github.com/alicebob/miniredis/v2@latest` 失败，原因是无法解析 `github.com`。

风险：目前测试依赖 env-gated live Redis，不等价于 miniredis 单元测试；如果 CI 不提供 `REDIS_TEST_ENDPOINT`，Redis 命令路径不会在 CI 中实际触达 Redis。
