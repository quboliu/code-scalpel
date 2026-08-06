# 04 验证记录

## 文档信息

- Task ID：`202607121004-agent-contextmanager-deepening`
- 状态：调研、Implementation、race/gate、容器部署与真实 Agent 路径均已验证

## 推送验证

用户明确授权后，先推送上一轮两仓既有安全提交与架构报告：

- 后端 pre-push：`make gate` 通过；vet、lint、build、全量 Go tests 通过，总 coverage 45.9%（floor 45%）；推送到 `8ebd79a`。
- 前端 pre-push：lint 仅既有 warning；typecheck、127 files / 673 tests、production build、4 项真实 Studio ST smoke 通过；推送到 `12f1b0d`。

## 专项运行证据

| 命令 | 结果 |
| --- | --- |
| `go run ./agentic/tasks/202607121004-agent-contextmanager-deepening/evidence` | 复现 Snip orphan、首响应前后 180k→108k window、cross-session blocking/breaker |
| `go test ./agentic/tasks/.../evidence -run TestProductionBoundaryOrderDropsKeptRecentOnResume -count=1 -v` | 通过缺陷证据：`persisted=5 resumed=1` |
| `go run ./agentic/tasks/.../evidence/contracts` | 复现 legacy summary orphan、corrupt row orphan、first-request blind spot、reactive no-op |
| `go test ./pkg/agent -run 'Test(SnipStrategy|ContextWindowManager|MaybeCompact)' -count=1 -v` | 通过；证明 legacy 弱预期当前为绿 |
| `go test ./pkg/agent/contextmanager -count=1 -v` | 30 项 canonical 测试通过 |
| `go test ./pkg/agent ./pkg/agent/contextmanager -count=1` | 通过；证明矛盾路径同时受当前门禁认可 |

## 证据判读

- 现有绿测不能替代症状级正确性：一套测试要求完整 pairing，另一套测试明确期待 orphan。
- 真实 store 证据使用 production append 顺序，推翻手工 `boundary -> recent` fixture 的假绿。
- 证据程序位于任务目录，不修改产品 Go 文件、不调用真实 LLM、不产生外部副作用。

## 官方 Codex HEAD 对照

- 官方来源：`https://github.com/openai/codex.git`。
- 2026-07-12 通过 `git ls-remote origin refs/heads/main` 确认 remote `main` 与浅 clone HEAD 一致：`9e552e9d15ba52bed7077d5357f3e18e330f8f38`。
- 生产路径证据：默认上限不超 model window 90%，pre-turn 与 mid-turn 都会自动压缩，mid-turn 安装 summary/checkpoint 后继续当前 ReAct loop。
- 差异证据：它的 pre-turn 预测尚不含 incoming items；regular sampling 超窗不会当轮 compact/retry；release 会合成 `aborted` output 或删 orphan。本项目不复制这些弱契约。
- 测试与精确行号见 `evidence/codex-compaction-test-audit.md`。本轮未编译或执行庞大的上游 Rust suite；结论来自已验证 remote HEAD 的生产调用链与现有 integration test 断言。

## Implementation 契约

| 验证 | 结果 |
| --- | --- |
| `go test ./pkg/agent ./pkg/agent/contextmanager -count=1` | 通过；覆盖 first-envelope、mid-turn pairing、overflow-once、no-progress、tool_search、raw retention |
| durable ContextSession suite | 通过；覆盖 raw store、user/tool crash tail、中段损坏、boundary replay、cancel-no-write、CAS reload、durable topology |
| ConversationStore CAS suite | 通过；同 expected leaf 仅一个赢家，append-vs-replace 仅一个赢家，loser row 回滚 |
| `go test -race ./pkg/agent ./pkg/agent/contextmanager -count=1` | 通过；`pkg/agent` 3.554s，`contextmanager` 1.202s |
| `go test ./... -count=1` | 通过 |
| `make gate` | 首轮被 4 处测试文案 `cancelled` 拼写 lint 拦下；修正后 vet、lint 0 issues、build、全量 tests 通过，coverage 46.2%（floor 45%） |

## 生产路径

- `docker compose build server` 成功；`docker compose up -d --no-deps server` 仅替换 backend server，未触碰 `:3000` 前端或数据卷。
- `codescalpel-server` 状态 `healthy`；`GET /health` = 200，未带 JWT 的 `GET /api/v1/agent/config` = 401。
- `scripts/agent-loop-smoke.sh` 真实调用通过：public Cody 有 31 个 `text_delta` + `session_done`；authenticated Ask 有 tool use/start/result/summary 全事件链；同 `conversation_id` 续问有 117 个 `text_delta` + `session_done`。
- 部署 PostgreSQL 只读对账：最新 Ask Conversation 有 6 条 raw message row，恰好 1 条 `tool_use` message + 1 条 `tool_result` message，tool result 内容 9,410 字符。
- 启动/验收日志无 ContextSession、CAS、panic 或 provider 错误。既有 demo seed asset permission warning 与本改动无关。

## 提交门禁记录

- 第一次 `git push origin main` 被 pre-push 在 `golangci-lint` 阶段拒绝：两份任务 evidence 程序触发 `gocritic/rangeValCopy`。
- 未绕过 hook；改为索引遍历后复跑 evidence 与 lint，再 amend 同一提交。
- Codex HEAD 对照与 Q4 重开文档完成后，提交前 `make gate` 通过：vet、lint（0 issues）、build、全量 Go tests 通过，总 coverage 45.9%（floor 45%）。
