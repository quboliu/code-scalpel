# 命令与工具记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `command -v codex agy gemini opencode` | 探测 dev-time agent 工具链 | codex/agy/gemini/opencode 均在 |
| 2 | `codex exec "...CODEX-ONLINE..." < /dev/null` | 探活 codex 通道 | 在线（gpt-5.5 xhigh） |
| 3 | `agy -p "...AGY-ONLINE..." --print-timeout 120s` | 探活 agy 通道 | **失败**：需 OAuth 交互登录、超时 → agy 不可用 |
| 4 | `opencode run "...OPENCODE-ONLINE..."` | 探活 opencode（替补 agy） | 在线（deepseek-v4-flash） |
| 5 | `gemini -p "..."` | 探活 gemini | 失败：ECONNRESET + trusted-dir，弃用 |
| 6 | Explore subagent ×2 | 摸项目结构 + 测试基建实施现状 | 完成，事实已核实 |
| 7 | `codex exec`（后台 `< /dev/null`）+ `opencode run`（后台）+ Agent | 三方并行 grill strawman | 三方评审到齐，分歧已汇总 |
| 8 | 三方 confirm 轮 | 确认 4 个主持人裁决点 | codex/opencode/claude 均回 CONSENSUS |
| 9 | `chmod +x scripts/test-stack.sh` | 脚本可执行 | OK |
| 10 | `env -u CS_TEST_STACK go test -tags=integration -run TestCanary_TestStack ./tests/integration/...` | fail-closed 护栏验证 | **FAIL 拒跑**（符合预期） |
| 11 | `scripts/test-stack.sh up` | 起一次性隔离依赖栈 | 4 依赖全 Healthy |
| 12 | `eval "$(scripts/test-stack.sh env)"; go test -tags=integration -run Canary -v ./tests/integration/...` | canary 正向验证 | 四子测试全 PASS（0.747s） |
| 13 | `scripts/test-stack.sh down` | 焚毁隔离栈 | 容器+卷+network 全删，零残留 |
| 14 | `docker ps --filter name=codescalpel-postgres` | 确认主栈无恙 | Up 7 hours healthy，未被动 |
| 15 | `go vet ./tests/testutil/... ./tests/e2e/...` | 切片1 testutil fail-closed 编译验证 | 通过 |
| 16 | `go test -count=1 ./tests/graphtest/...` | graphtest 库自测 | 11 测试全 PASS |
| 17 | Explore subagent ×1 | 深挖 pkg/ir + proto IR 数据模型 | 类型/字段事实已得 |
| 18 | codex exec（后台）写 pkg/ir converter 测试 | 切片2 脏活外包 | 产出 converter_test.go，PASS |
| 19 | `go test -count=1 -v ./pkg/ir/...` | 独立验证 codex 产出(不盲信) | TestGoConverter_ToIR PASS |
| 20 | `go test -coverprofile ... ./pkg/... ./internal/...` | 覆盖率基线实测 | total 28.9% |
| 21 | test-stack up + `go test -tags=integration -run 'Canary\|GraphLayer'` + down | 切片2 图谱层 integration 验证 | canary+graphtest 全 PASS，起停干净 |
| 22 | `awk "BEGIN{exit !(\$cov < 28)}"` ×3 | 覆盖率棘轮逻辑验证 | 28.9放行/27挡住/28放行 |
| 23 | codex exec（后台）写迁移测试 | 切片5 脏活外包 | 见正文进度 |

> 凭证处理：codex/opencode 走各自 config，未 echo/落盘任何明文凭证。
