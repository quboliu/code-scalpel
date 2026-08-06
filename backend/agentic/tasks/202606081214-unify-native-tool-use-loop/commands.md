# 命令与工具记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | Explore subagent ×4（api / agent / analyzer+worker+ir / graph+generation） | 走查四大子系统找架构摩擦点 | 成功，产出深化候选清单 |
| 2 | grep pkg/ir 导入方 + ir.Convert 引用 | 验证「统一 IR」converter 注册表是否死代码 | 仅 cmd/cli/legacy_analysis.go 导入，注册表无外部调用 |
| 3 | grep Cypher MATCH 散落点 | 验证 graph seam 泄漏 | 确认 service.go / agent tools / rag 各自拼 Cypher |
| 4 | grep owner/visibility 校验散落 | 验证授权逻辑重复 | 12+ service 文件各自实现 |
| 5 | Read loop.go:674-1343 | 读两条 native 循环 + 工具执行核心 | 取得逐项对照证据 |
| 6 | Read loop.go:410-528 / 389-403 | 读分派逻辑 + 能力判定 | 确认 streaming>native>planner 选路 |
| 7 | grep ChatComplete/ChatCompleteStream 实现方 | 找真实 provider | agentLLMAdapter(router.go) 统一适配 |
| 8 | grep deepseek/openai_compatible/anthropic 流式 | 判定生产是否恒走 streaming | DeepSeek 内嵌 OpenAICompatible 实现流式 → 生产恒 streaming |
| 9 | date +%Y%m%d%H%M | 生成 task-id | 202606081214 |
| 10 | mkdir task 目录 + Write 01/02/03/commands | 落盘设计文档 | 成功 |
| 11 | Write pkg/agent/round.go | 新建 roundProducer seam + 两 adapter + runNativeLoop 深模块 | 成功 |
| 12 | Edit loop.go RunFreeForm + sed 删旧两函数(675-1265) | 改派 + 删 runStreamingNativeToolUse/runNativeToolUse | 成功 |
| 13 | Edit streaming.go StreamAssembler | 加 order 切片修 tool_use 非确定序 | 成功 |
| 14 | 核查 router.go ChatComplete/ChatCompleteStream Thinking | 发现两路 adapter 层都未透传，generationruntime 无字段 → 剔出范围 | 确认 |
| 15 | sed 改 loop_test.go/use_skill_scope_test.go 调用点 | runNativeToolUse → runNativeLoop+batchProducer | 成功（修正参数顺序） |
| 16 | go build ./... | 全项目编译 | exit 0 |
| 17 | Write pkg/agent/round_test.go | scripted fake 循环测 + streaming adapter 测 + 等价契约测 | 成功 |
| 18 | go test ./pkg/agent/... + go vet | 单测 + 静态检查 | ok 全绿 |
| 19 | go test ./pkg/api/... | 回归（router adapter 等） | ok 全绿 |
| 20 | docker compose ps | 检查 live stack（当前目录视角） | 空（实际以 project `deployments` 在跑，需 docker ps 看全量） |
| 21 | docker ps | 看全量容器 | 全栈在跑（codescalpel-*，server :8080 healthy） |
| 22 | docker compose -f deployments/docker-compose.yml up -d --build server | 重建带本改动的 server | server Recreated + Started + healthy |
| 23 | curl public advisor chat+stream | EndTurn 流式冒烟 | 43 text_delta → session_done ✅ |
| 24 | curl login(admin) + projects + agent/ask + stream | authed 工具路径冒烟 | text_delta→tool_use_start→step_*→tool_result→tool_use_summary→session_done ✅ |
| 25 | Write scripts/agent-loop-smoke.sh + chmod +x | 固化冒烟流程（幂等、不回显凭证） | 成功 |
| 26 | ./scripts/agent-loop-smoke.sh | 跑固化脚本验证 | ALL SMOKE CHECKS PASSED, exit 0 ✅ |
| — | 凭证位置 | LLM key=repo 根 `.api_key`（挂 /app/.api_key:ro）；demo 账户=config.go DEMO_USER_* 默认 | 已记档，无需再问 |
