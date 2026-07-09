# 01 需求分析：后端质量门本地强制化

- Task ID: `202607091107-local-quality-gate`
- 日期: 2026-07-09
- 级别: A
- 负责人: Codex

## 背景

CI runner 已按先前裁决搁置，后端质量门实际没有在推送前强制运行。本仓库 `.golangci.yml` 已声明一组 lint 标准，但当前 `golangci-lint run` 基线为 107 个问题，导致任何新增本地 gate 若直接上线都会长期红灯并被绕过。

## 目标

- 把 `golangci-lint run` 从当前 107 个问题修到 exit 0，禁止批量 `//nolint`、禁止关闭 linter。
- 新增 `scripts/gate.sh` 与 `make gate`，镜像 CI 中不依赖外部栈的后端门禁，并保持 fail-closed。
- 删除拆仓后失效的 `scripts/check-routes-drift.sh`，新增 `scripts/check-openapi-drift.sh` 与 `api/openapi-coverage-floor`。
- 新增版本化 `scripts/hooks/pre-push`，并用 `make hooks` 安装 `core.hooksPath`。
- 更新 `AGENTS.md`，说明新克隆后安装 hook 与推送前运行 `make gate`。

## 非目标

- 不恢复 GitHub Actions workflow。
- 不触碰前端实现。
- 不触碰 Docker compose / 部署栈。
- 不 push 远端。
- 不扩大为 OpenAPI 全量覆盖改造；本次只守住“spec 不撒谎”和覆盖数棘轮。

## 用户故事

1. 作为后端开发者，我希望本地有一个与 CI 无外部栈部分一致的 `make gate`，以便推送前能一次性发现质量问题。
2. 作为维护者，我希望 pre-push 默认调用 `make gate`，以便 CI 停摆期间仍有本地强制点。
3. 作为 API 契约维护者，我希望 `api/openapi.yaml` 中声明的 path 必须对应真实后端路由，以便避免幽灵契约误导前端和用户。
4. 作为代码审阅者，我希望当前 lint 债务被真修而非豁免，以便门禁上线后不会成为噪音。

## 输入与输出

- 输入: `03-design.md`、`golangci-baseline.log`、现有 CI workflow、Makefile、脚本与 API 路由注册代码。
- 输出: lint 修复、gate 脚本、OpenAPI 漂移脚本、coverage floor、pre-push hook、Makefile 目标、AGENTS 文档、验证与交付记录。

## 影响范围

- Go 代码: 只修复 lint 揭示的问题，不改变业务语义。
- 脚本与构建: `scripts/gate.sh`、`scripts/check-openapi-drift.sh`、`scripts/hooks/pre-push`、Makefile。
- API 契约: 新增 `api/openapi-coverage-floor`，不修改真实接口。
- 工程纪律文档: `AGENTS.md`（`CLAUDE.md` 为软链接同步生效）。

## 约束

- 必须先补 `01/02`，再实施代码。
- 必须逐个真修 lint；`cmd/server/main.go:81` 的 `exitAfterDefer` 必须修成真实清理路径。
- `make gate` 必须 fail-closed，依赖缺失或检查失败都非零退出。
- 需保留当前 CI workflow 状态，不恢复 CI。
- 完成后不 push。

## 风险与应对

| 风险点 | 影响 | 应对方式 |
| --- | --- | --- |
| lint 修复改变运行语义 | 功能回归 | 采用最小改动，跑 `go build`、`go vet`、`go test ./...` 和 `make gate` |
| OpenAPI 路由抽取漏掉动态注册 | 误报幽灵 path | 只比对当前 spec 的 5 个 path，并从 `pkg/api` Gin 注册模式抽取 |
| gate 过慢 | 开发者绕过 hook | 只纳入 CI 无外部栈门，外部栈测试保留在独立目标 |
| hook 无法自动随仓库启用 | 新克隆漏装 | 提供 `make hooks` 并写入 `AGENTS.md` |

## 验收标准

| 编号 | 验收项 | 通过标准 |
| --- | --- | --- |
| AC-1 | Lint 修绿 | `golangci-lint run` exit 0 |
| AC-2 | Go 基础验证 | `go build ./...`、`go vet ./...`、`go test ./...` 全绿 |
| AC-3 | 本地 gate | `make gate` 全绿，且包含设计指定的无外部栈门 |
| AC-4 | OpenAPI 漂移门 | 假 spec path 与 floor=99 注入均使 gate 非零退出 |
| AC-5 | Lint fail-closed | 注入 lint 错误时 gate 非零退出 |
| AC-6 | Hook 安装 | `make hooks` 设置 `core.hooksPath=scripts/hooks`，pre-push 调用 `make gate` |

## 结论

需求明确，进入现状分析与实施。无外部确认阻塞。
