# 04 部署与验证：后端安全与健壮性止血三子项

- Task ID: `202607082153-backend-hardening-p0`
- 需求标题: 后端安全与健壮性止血三子项（N2/N4/N5）
- 日期: 2026-07-09
- 执行人: Codex
- 部署环境: 本地工作区；未部署；未触碰 docker/live stack

## 构建 / 静态检查

| 项目 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| 格式化 | `gofmt -w internal/config/config.go internal/config/config_test.go pkg/generation/retry.go pkg/generation/retry_test.go pkg/generation/openai_compatible.go pkg/generation/anthropic.go pkg/api/render_proxy.go pkg/api/render_proxy_test.go` | 通过 | 仅格式化本次触及文件 |
| 构建 | `GOCACHE=/tmp/codex-go-build-cache go build ./...` | 通过 | 默认 `~/.cache/go-build` 在沙箱内只读，改用 `/tmp` cache |
| 静态检查 | `GOCACHE=/tmp/codex-go-build-cache go vet ./...` | 通过 | 无 vet 报错 |
| diff 检查 | `git diff --check` | 通过 | 无 whitespace error |

## 单元测试

| 模块 | 命令 | 结果 | 覆盖点 |
| --- | --- | --- | --- |
| `internal/config` | `GOCACHE=/tmp/codex-go-build-cache go test ./internal/config ./pkg/generation ./pkg/api` | 通过 | production 下 MinIO/Neo4j 空值、弱值、短值拒绝；强值通过；development 弱值放行 |
| `pkg/generation` | 同上 | 通过 | Anthropic 网络错误重试成功、ctx 取消不重试；OpenAI-compatible 4xx 不重试、5xx 重试 |
| `pkg/api` | 同上 | 通过 | PlantUML 成功透传、非 2xx 错误信封、超大响应拒绝；D2 请求体重建成功、超时错误信封 |

## 失败与修正记录

| 命令 | 失败原因 | 处理 |
| --- | --- | --- |
| `go test ./internal/config ./pkg/generation ./pkg/api` | Go 默认写 `/home/quboliu/.cache/go-build`，当前沙箱不可写 | 后续所有 Go 命令使用 `GOCACHE=/tmp/codex-go-build-cache` |
| `GOCACHE=/tmp/codex-go-build-cache go test ./internal/config ./pkg/generation ./pkg/api`（第一次） | `pkg/generation` 测试 helper 命名撞到既有 `roundTripFunc`；`pkg/api` 测试用 `httptest.NewServer` 监听端口，被沙箱拒绝 | helper 改名；render proxy 测试改为 fake `RoundTripper`，不依赖监听端口 |

## 部署步骤记录

- 未部署。
- 未运行 docker compose。
- 因 `.git/worktrees/fix-backend-hardening-p0/index.lock` 位于只读区域，`git add` 无法创建 lock，未能生成本地 commit。
- 未 push。

## 实际验证结果

### 成功项

- `go test ./internal/config ./pkg/generation ./pkg/api` 通过。
- `go build ./...` 通过。
- `go vet ./...` 通过。
- `git diff --check` 通过。
- `git diff --name-only` 未出现 `pkg/sandbox`、`cmd/analyze-runner`、docker 相关文件。

### 失败项

- `git add ...` 失败：`.git/worktrees/fix-backend-hardening-p0/index.lock` 位于只读文件系统，无法创建 lock；因此未生成本地 commit。

### 无法验证项

- 未做真实 PlantUML/D2 容器级冒烟：本任务明确不碰 docker/live stack，本地验证以 handler 单测覆盖超时、错误信封、响应上限与正常 SVG 透传。

## 验证结论

满足 `03-design.md` 的代码与验证最小要求；本地 commit 受沙箱只读 `.git` worktree 元数据阻塞。
