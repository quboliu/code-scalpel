# 02 现状分析：后端质量门本地强制化

- Task ID: `202607091107-local-quality-gate`
- 日期: 2026-07-09
- 负责人: Codex

## 当前实现位置

| 文件/位置 | 当前作用 | 本次处理 |
| --- | --- | --- |
| `.golangci.yml` | 已启用 gocritic/staticcheck/unused/misspell/gofmt/ineffassign/govet 等规则 | 不降级、不关规则 |
| `agentic/tasks/202607091107-local-quality-gate/golangci-baseline.log` | 记录当前 107 个 lint 问题 | 作为修复清单 |
| `Makefile` | 有 `build`、`test`、`lint` 等目标；无 `gate`、无 `hooks` | 新增本地质量门目标 |
| `.github/workflows/ci.yml` | 定义 naming、openapi lint、go lint/test/build 等 CI 门 | 镜像其中不依赖外部栈的部分 |
| `.github/coverage-floor` | 覆盖率棘轮，当前 `35` | `gate` 复用同口径比对 |
| `scripts/check-routes-drift.sh` | 比对旧前端 `web/app/src/app` 与 `docs/access-pages.md` | 拆仓后失效，删除 |
| `api/openapi.yaml` | 当前只覆盖 5 个 API path | 新增无幽灵 path 与 path 数棘轮 |
| `pkg/api/router.go` 与各 `pkg/api/*/handler.go` | Gin 路由注册主链路 | `check-openapi-drift.sh` 从这里抽取路由 |
| `scripts/hooks/` | 当前不存在版本化 hook | 新增 pre-push |
| `AGENTS.md` / `CLAUDE.md` | 工程纪律主索引；`CLAUDE.md` 是软链接 | 补本地 gate 与 hook 安装说明 |

## 当前调用链

```text
开发者本地推送
  -> Git pre-push hook（当前未配置）
  -> make gate（当前不存在）
  -> sync-go-version / naming / OpenAPI drift / vet / lint / build / test coverage
```

OpenAPI 路由真实性检查目标链路：

```text
api/openapi.yaml paths
  -> scripts/check-openapi-drift.sh
  -> 扫描 pkg/api 下 Gin Group + METHOD 注册
  -> 归一化 /api/v1 + :param => {param}
  -> 比对 spec path
```

## 已知问题

- `golangci-lint run` 当前红灯，基线为 107 个问题：gocritic 50、staticcheck 21、unused 19、misspell 9、gofmt 5、ineffassign 2、govet 1。
- `cmd/server/main.go:81` 命中 `exitAfterDefer`，`os.Exit` 会跳过 deferred cleanup，属于真实 bug 模式。
- `scripts/check-routes-drift.sh` 依赖已不存在的 `web/app/src/app`，拆仓后直接 `exit 2`，且无人调用。
- 本地无 `make gate`，无版本化 pre-push hook，`core.hooksPath` 未能随仓库生效。
- 现有 CI 中 `openapi-lint` 只验证 OpenAPI 语法，不验证 spec path 是否对应真实后端路由。

## 上下游影响

- 上游: 开发者本地 Git 配置、已安装的 Go 工具链与 `golangci-lint`。
- 下游: 推送前质量门、审阅时的质量基线、OpenAPI 契约可信度。
- 不影响: 生产配置、数据库结构、真实 HTTP API 行为、前端仓、Docker 资源。

## 现状结论

当前实现不满足“CI 停摆期间本地强制质量门”的需求。后续重点是先把既有 lint 标准修到可执行基线，再新增 fail-closed 的 gate、OpenAPI 漂移检查和 hook 安装入口。
