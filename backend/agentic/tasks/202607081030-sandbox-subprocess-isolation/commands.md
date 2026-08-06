# commands：分析沙箱子进程隔离

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `sed -n '1,260p' agentic/tasks/202607081030-sandbox-subprocess-isolation/01-requirements.md` | 读取需求分析真源 | 成功，确认任务目标、范围与验收标准 |
| 2 | `sed -n '1,320p' agentic/tasks/202607081030-sandbox-subprocess-isolation/02-current-state.md` | 读取现状分析真源 | 成功，确认现有 sandbox/worker 调用链与影响范围 |
| 3 | `sed -n '1,420p' agentic/tasks/202607081030-sandbox-subprocess-isolation/03-design.md` | 读取方案设计真源 | 成功，确认按 S1-S6 实施 |
| 4 | `sed -n '1,220p' agentic/tasks/202607081030-sandbox-subprocess-isolation/commands.md` | 查看命令记录文件 | 失败，文件不存在，随后补建 |
| 5 | `apply_patch` | 新增本任务 commands.md 并补记已执行命令 | 成功 |
| 6 | `git status --short` | 检查工作区是否有既有改动 | 成功，仅本任务目录未跟踪 |
| 7 | `rg --files pkg/sandbox cmd/worker internal/config pkg/metrics deployments \| sort` | 定位 sandbox、worker、配置、metrics、部署文件 | 成功，确认旧 sandbox 文件与 Docker/compose 文件清单 |
| 8 | `rg "sandbox\|Sandbox\|SANDBOX\|ProcessSandbox\|ContainerSandbox\|NoopSandbox\|MustNew\|Execute\\(" -n pkg cmd internal deployments --glob '!**/vendor/**'` | 搜索旧 sandbox 调用点 | 成功，发现 `worker.go` 与 `incremental_executor.go` 均有旧 `Execute` 调用 |
| 9 | `rg "type EngineFlags\|func Resolve\|type OptionsAnalyzer\|type Registry\|func Register\|graded\\.Wrap\|New.*Registry\|Register.*Analyzer" -n pkg cmd internal --glob '!**/vendor/**'` | 定位分析器注册、路由与选项接口 | 成功，确认可抽共享注册函数 |
| 10 | 多个 `sed -n` 读取 `pkg/sandbox/{sandbox,process_linux,process_other,noop,container}.go` | 读取旧 sandbox 实现 | 成功，确认 rlimit-on-self、timeout-only 与 no-op 行为 |
| 11 | 多个 `sed -n` 读取 `cmd/worker/main.go`、`pkg/worker/worker.go`、`pkg/worker/incremental_executor.go` | 读取 worker 装配与执行链 | 成功，确认 legacy 与 incremental 两条路径都需切 runner |
| 12 | 多个 `sed -n` / `rg` 读取 `internal/config/config.go`、`pkg/analyzer/*`、`pkg/metrics/metrics.go`、`tests/graphtest`、`tests/testutil` | 读取配置、分析器接口、指标与测试工具 | 成功，确认配置默认、EngineFlags、IR 计数与 fail-closed 护栏 |
| 13 | 多个 `sed -n` 读取 `deployments/docker/*Dockerfile` 与 `deployments/docker-compose*.yml` 片段 | 读取镜像和 compose 结构 | 成功，确认需要为所有 worker 镜像加入 analyze-runner，并将 SANDBOX_MODE 改为 subprocess |
| 14 | `rg "func init\\(\|analyzer\\.Register" -n pkg/analyzer/golang pkg/analyzer/treesitter` | 检查现有默认注册依赖 init 的情况 | 成功，决定共享注册函数显式构造 registry，避免依赖全局 init 顺序 |
| 15 | 实施决策 | `AnalysisRequest` 增加 `EngineFlags` | 设计文档未列出该字段；为保持现有 `engineFlagsForJob`（baseline code_analysis 关闭 Joern、deep enrichment 开 Joern）语义，选择随请求传给 inprocess/subprocess，与 out-of-process runner 的 flag/env 模式一致 |
| 16 | `apply_patch` | 新增 `pkg/analyzer/bootstrap/registry.go`，删除旧 `pkg/sandbox/sandbox.go` | 成功 |
| 17 | `apply_patch` | 新增 `pkg/sandbox/{runner,inprocess,subprocess,subprocess_linux,subprocess_other}.go`，删除旧 `process_*`、`container.go`、`noop.go` | 成功 |
| 18 | `apply_patch` | 新增 `cmd/analyze-runner` 主程序与 rlimit 文件 | 成功 |
| 19 | `apply_patch` | 更新 `internal/config/config.go` 与 `pkg/metrics/metrics.go` | 失败：上下文已变化；复查后目标配置和指标已落到当前文件状态 |
| 20 | `apply_patch` | 修正 `pkg/sandbox/subprocess_{linux,other}.go` 缺失的 `strconv` import | 成功 |
| 21 | `apply_patch` | 尝试更新 `cmd/worker/main.go` 导入与注册块 | 失败：文件已处于目标中间状态；后续复查确认已使用 `bootstrap.BuildRegistry` 和局部 registry |
| 22 | `apply_patch` | 尝试更新 `pkg/worker/worker.go` runner 字段与 New 装配 | 失败：文件已处于目标中间状态；后续用小 patch 收敛不存在的 option API |
| 23 | `rg "WithRegistry\|WithEngineFlags\|FallbackAnalyzer\|asAnalyzerPackageAnalyzer\|w\\.sandbox\|w\\.runner\|ErrTimeout" -n pkg/worker` | 搜索中间状态与旧调用残留 | 成功，发现并清理不存在的 `sandbox.With*` API |
| 24 | `apply_patch` | 修正 `worker.go` 使用 `sandbox.NewOptions`、`AnalysisRequest.EngineFlags` 值类型、增加 `analysisRunner()`、删除旧 helper | 成功 |
| 25 | `apply_patch` | 将 `worker.go` 与 `incremental_executor.go` 的执行点改为 `w.analysisRunner().Run(...)` | 成功 |
| 26 | 多个 `sed -n` / `rg --files` 读取 `cmd/analyze-runner`、`pkg/sandbox` 当前文件 | 检查 hidden test mode、退出码常量、runner 参数 | 成功，保留 `RunnerExit*` alias 与测试专用 hidden args |
| 27 | `apply_patch` | 新增 `pkg/sandbox/subprocess_linux_test.go` 与 `cross_mode_integration_test.go` | 成功 |
| 28 | `apply_patch` | 将跨模式对账集成测试 build tag 收紧为 `integration && linux` | 成功 |
| 29 | `apply_patch` | 尝试批量更新 worker Dockerfile COPY/build | 失败：上下文已变化；复查后 Dockerfile 已包含 analyze-runner 构建、复制与 `ANALYZE_RUNNER_PATH` |
| 30 | `rg "analyze-runner\|go build -o /app/worker\|COPY --from=.*worker" -n deployments/docker/...` | 检查 Dockerfile analyze-runner 构建与复制 | 成功，6 个 worker Dockerfile 均已包含 |
| 31 | `rg "SANDBOX_MODE=\|Sandbox configuration\|SANDBOX_MODE=process\|SANDBOX_MODE=container\|SANDBOX_MODE=none" -n deployments/docker-compose*.yml deployments/docker/docker-compose*.yml deployments/.env.example` | 检查 compose 旧 sandbox mode 残留 | 成功，compose worker 环境均为 `SANDBOX_MODE=subprocess` |
| 32 | `gofmt -w ...` | 格式化所有改动 Go 文件 | 成功，无输出 |
| 33 | `go test ./pkg/sandbox ./cmd/analyze-runner` | 先跑窄范围非 race 测试 | 成功：`pkg/sandbox` 5.573s；`cmd/analyze-runner` 无测试文件 |
| 34 | `go build ./...` | 全仓编译验证 | 成功，无输出 |
| 35 | `go test -race ./pkg/sandbox/... ./cmd/analyze-runner/...` | 任务要求的 race 测试 | 成功：`pkg/sandbox` 8.743s；`cmd/analyze-runner` 无测试文件 |
| 36 | 临时目录脚本：`go build -o "$workdir/analyze-runner" ./cmd/analyze-runner` 后 `setsid "$workdir/analyze-runner" --test-forkbomb --test-pid-file ...`，再 `kill -KILL -$runner_pid` 与 `ps` 检查 | 手工症状验证进程组 SIGKILL 与子进程无残留 | 成功：记录 runner pid 与 8 个 child pid，`ps residual check: none` |
| 37 | `timeout -s KILL 2s go run ./cmd/analyze-runner --test-hang` | 手工验证 `go run` hidden hang 模式被 SIGKILL | 成功：退出码 `137` |
| 38 | `go test ./pkg/worker ./pkg/metrics` | 验证 worker 调用点与新增指标测试 | 成功：两个包均通过（cached） |
| 39 | `go test ./internal/config` | 验证 SandboxConfig 改造未破坏配置包 | 成功（cached） |
| 40 | 多个 `git status --short`、`git diff --name-only`、`git diff --stat`、`git diff -- ...` | 审核改动范围 | 成功，确认改动集中在 runner、worker、配置、metrics、Docker/compose 与任务文档 |
| 41 | `apply_patch` | 写入 `04-verification.md` | 成功，记录构建、race 测试、补充单测、手工症状验证与待组长验收项 |
| 42 | `apply_patch` | 写入 `05-delivery.md` | 成功，记录变更说明、完成项、未完成项与闭环结论 |
| 43 | `git status --short` / `git ls-files --others --exclude-standard` | 提交前检查改动与未跟踪文件 | 成功，确认新增 runner、metrics、sandbox 测试与任务文档需纳入提交 |
| 44 | `sed -n '1,220p' agentic/tasks/202607081030-sandbox-subprocess-isolation/04-verification.md && sed -n '1,220p' agentic/tasks/202607081030-sandbox-subprocess-isolation/05-delivery.md` | 复查 04/05 文档 | 失败，前一次同 patch delete/add 同名文件导致文件缺失 |
| 45 | `apply_patch` | 重新新增 `04-verification.md` 与 `05-delivery.md` | 成功，恢复并校正为本轮真实验证结果 |
| 46 | `apply_patch` | 整份替换 commands.md 为真实执行流水 | 成功 |
| 47 | `git add ... && git commit -m "fix(sandbox): 改为子进程分析隔离" -m "task: 202607081030-sandbox-subprocess-isolation"` | 暂存本任务所有改动并创建本地 commit | 成功，创建本地提交；未 push |
| 48 | `git add agentic/tasks/202607081030-sandbox-subprocess-isolation/commands.md && git commit --amend --no-edit` | 修正 commands.md 最后一条执行结果并并入同一提交 | 成功，保持单提交交付；未 push |
| 49 | `git diff -- agentic/tasks/202607081030-sandbox-subprocess-isolation/05-delivery.md` / `apply_patch` | 发现并修正 05 中不符合本轮实际的 GOCACHE 与 commit 失败记录 | 成功，改回真实验证和 commit 状态 |
| 50 | `git add agentic/tasks/202607081030-sandbox-subprocess-isolation/{05-delivery.md,commands.md} && git commit --amend --no-edit` | 将 05 校正与命令记录并入同一提交 | 成功，保持单提交交付；未 push |
| 51 | `apply_patch` | 最终重写 04 与 commands.md，移除不符合本轮实际的验证记录 | 成功，准备最终 amend |
| 52 | `git add agentic/tasks/202607081030-sandbox-subprocess-isolation/{04-verification.md,commands.md} && git commit --amend --no-edit` | 将最终 04 与命令记录并入同一提交 | 成功，保持单提交交付；未 push |

## 组长 review 验收（2026-07-08）
- `git diff --stat feat/studio-nodes HEAD`：核 codex 改动面（43 文件，+2034/-380）。
- 逐读 `pkg/sandbox/{subprocess,subprocess_linux,inprocess,runner}.go`、`cmd/analyze-runner/main.go`、`pkg/sandbox/subprocess_linux_test.go`：核 Setpgid/kill(-pgid)/rlimit-self/退出码/超时判定/真子进程测试。
- `go build ./...` + `go test -race ./pkg/sandbox/... ./cmd/analyze-runner/... ./pkg/metrics/...`：独立重跑，全绿（sandbox 6.8s）。
- `grep OptionsAnalyzer` + 读 `graded/graded.go` + `golang/analyzer.go`：发现 options 路径绕过 graded → 丢结构化降级（功能回归）。
- 修复：`graded.go` 增 `AnalyzeWithOptions`（带 fallback）；`inprocess.go` + `analyze-runner/main.go` 改为先 Wrap 再路由；新增 `graded/options_fallback_test.go` 4 例回归。
- `gofmt -w` + `go build ./...` + `go test -race ./pkg/analyzer/graded/... ./pkg/sandbox/... ./cmd/analyze-runner/... ./pkg/worker/...`：修复后全绿。
- 核 `internal/config/config.go` 兼容映射、`Dockerfile.worker`（build+COPY analyze-runner+ANALYZE_RUNNER_PATH）、compose SANDBOX_MODE=subprocess、`worker.go:228-262` runner 注入：生产接线无静默降级。
- 未执行 docker/compose，未 push。
