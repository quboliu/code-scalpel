# 03 方案设计：后端质量门本地强制化（R3）

- Task ID: `202607091107-local-quality-gate`
- 分支/worktree: `chore/local-quality-gate`（基于 `feat/studio-nodes` @ ec489c5）
- 级别: A（多文件 + 工程门禁）
- 来源: `前后端工业级深度评审报告-20260709.md` G1；`深度整改执行Plan-20260709.md` R3

## 背景（已实测）

CI runner 按 2026-07-05 用户裁决搁置，两仓所有质量门实际不运行。后端**无 `make gate`、无 pre-push hook**（`.git/hooks` 只有 `.sample`，`core.hooksPath` 未设）。后果：`golangci-lint run`（配置里已启用的 linter）**今天就是红的——107 个问题**：gocritic 50 / staticcheck 21 / unused 19 / misspell 9 / gofmt 5 / ineffassign 2 / govet 1。基线日志见同目录 `golangci-baseline.log`。

其余门禁组件实测今天是绿的：`sync-go-version.sh --check` PASS、`check-workbench-naming.sh` PASS、`go vet ./...` PASS、`go test ./...` PASS（44s，0 失败）。

**关键纪律**：门禁必须先修绿再焊上。红着上线的门会被 `--no-verify` 绕过，等于没做。

## 总护栏

- **走根本解**：107 个 lint 问题是仓库**自己声明的标准**（`.golangci.yml` 已启用这些 linter），CI 停摆攒下的债 → **逐个修绿**。禁止用 `//nolint` 批量豁免、禁止关 linter 来「变绿」。
- 若某条 gocritic 规则修完确实伤可读性/正确性，可**单点** `//nolint:gocritic // 理由` 并在 05 说明；批量豁免视为不合格。
- 不碰前端、不碰 docker、不 push（组长 review + 验收）。
- 不恢复 CI workflow（用户 07-05 裁决），只做本地强制。

## Part A：修绿 golangci（107 问题）

`golangci-lint run`（本地已装 v2.12.2，与 CI 一致）跑到 **exit 0**。分类处理：

- `gofmt`(5) / `misspell`(9) / `ineffassign`(2)：机械修。
- `unused`(19)：删死代码（确认无引用后删，不要留注释尸体）。
- `staticcheck`(21)：逐条按建议修。
- `govet`(1)：修。
- `gocritic`(50)：
  - `rangeValCopy`：改索引迭代或取指针。
  - `ifElseChain`：改 `switch`。
  - `sprintfQuotedString`：`%q` 替 `"%s"`。
  - **`exitAfterDefer`（`cmd/server/main.go:81`）是真 bug 模式**（`os.Exit` 跳过 `defer`）：把 defer 的清理逻辑改成显式调用后再 `os.Exit`，或改用 `run() error` + `os.Exit(run())` 模式。**此条必须真修，不许 nolint。**

改完 `go build ./...` / `go vet ./...` / `go test ./...` 必须仍全绿（零功能损失）。

## Part B：`make gate` + `scripts/gate.sh`

新增 `scripts/gate.sh`（可独立执行，Makefile `gate:` 目标调它），**镜像 CI 里所有不依赖外部栈的 job**，任一失败即非零退出（fail-closed）：

1. `bash scripts/sync-go-version.sh --check`（Dockerfile go 版本漂移门）
2. `bash scripts/check-workbench-naming.sh`（legacy 命名冻结）
3. `bash scripts/check-openapi-drift.sh`（**新增**，见 Part C）
4. `go vet ./...`
5. `golangci-lint run`（未安装则打印安装指引并 fail；版本对齐 v2.12.2）
6. `go build -o /dev/null ./cmd/server ./cmd/worker ./cmd/cli`
7. `go test -count=1 -coverprofile=coverage.out ./...` + **覆盖率棘轮**：total 覆盖率不得跌破 `.github/coverage-floor`（当前 35），与 CI `ci.yml:75-86` 同口径。

不纳入 gate（依赖隔离栈/耗时）：`integration-deps`、`test-e2e`、迁移回放。这些留给 `make test-integration` 等既有目标，并在 gate 输出末尾提示。

`make gate` 全绿耗时应在数分钟内（实测 `go test ./...` 缓存态 44s）。

## Part C：`scripts/check-openapi-drift.sh`（新增，替代死脚本）

**先删** `scripts/check-routes-drift.sh`：它比对的是单体时代的 `web/app/src/app` 与 `docs/access-pages.md`，拆仓后目录不存在、前置检查直接 `exit 2`，且无任何 workflow 调用 → **孤儿死脚本，删除而非保留**。

新脚本做两件**今天就能强制**的事（后端 openapi 只覆盖 5/330 路由，硬性「全覆盖」不现实）：

1. **无幽灵 spec path**：`api/openapi.yaml` 里的每个 path，必须能在 `pkg/api` 注册路由里找到对应项。从 Go 源码抽 `.GET("/x/:id")` 等注册，把 `:param` 归一为 `{param}`，加 `/api/v1` 前缀后比对。spec 写了但代码没有 → fail（防契约撒谎）。
2. **文档覆盖棘轮（只升不降）**：新增 `api/openapi-coverage-floor`（初值 = 当前 spec path 数 5）。spec path 数 < floor → fail。补了新 path 就把 floor 上调，永久锁定。与仓库已有的 `.github/coverage-floor` 棘轮同一套文化。

脚本要有清晰的失败输出（列出幽灵 path / 当前数 vs floor）和 `--help`。

## Part D：pre-push hook（强制点）

- 新增 `scripts/hooks/pre-push`（可执行、进版本库）：调 `make gate`；失败即拒绝 push，输出提示「如确需绕过：`git push --no-verify`，但这违反工程纪律，请在 PR/commit 说明理由」。
- 新增 `make hooks`（或 `scripts/install-hooks.sh`）：`git config core.hooksPath scripts/hooks`。因为 `core.hooksPath` 是 per-clone 本地配置，无法随仓库自动生效，必须提供一键安装 + 文档。
- 在 `AGENTS.md`（及其软链 `CLAUDE.md`）的「测试体系 / 强制工作流」附近加一段：新克隆后先 `make hooks`；`make gate` 是提交/推送前的唯一门。

## 验证（04 记录）

- `golangci-lint run` exit 0（107 → 0）。
- `make gate` 全绿；记录耗时。
- **fail-closed 实测**：分别故意注入 ① 一个 lint 错（如未使用变量）② 一个假 spec path（openapi 加一条代码里不存在的 path）③ 把 `.github/coverage-floor` 调到 99 —— 三种情况 `make gate` 均必须非零退出；随后撤销注入。
- `make hooks` 后，`git push`（到本地测试 remote 或 dry-run）能被红 gate 拦住。
- `go build ./...` / `go test ./...` 仍全绿（Part A 零功能损失）。

## 回滚

- Part A 是代码修复，逐 commit 可回退。
- Part B/C/D 是新增脚本 + Makefile 目标 + hook，删除即回滚；`git config --unset core.hooksPath` 解除 hook。

## 交付

- 建议拆 2-3 个 commit（`fix(lint): 修绿 golangci 存量问题` / `chore(gate): 新增 make gate 与 openapi 漂移门` / `chore(hooks): pre-push 强制质量门`），华文正文，`task: 202607091107-local-quality-gate` footer。补 04/05/commands。**不 push**。
