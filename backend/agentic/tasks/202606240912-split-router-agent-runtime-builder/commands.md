# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `cat /home/quboliu/.agents/skills/improve-codebase-architecture/SKILL.md` | 读取架构优化 skill 指令 | 成功 |
| 2 | `git status --short --branch` | 确认工作区状态 | 成功，`main...origin/main` 干净 |
| 3 | `date +%Y%m%d%H%M` | 生成 task-id 时间前缀 | 成功，输出 `202606240912` |
| 4 | `wc -l pkg/api/router.go pkg/api/provider_builder.go pkg/api/agent_llm_adapter.go` | 确认 R4 后文件规模 | 成功，`router.go` 为 646 行 |
| 5 | `cat /home/quboliu/.agents/skills/improve-codebase-architecture/LANGUAGE.md` | 读取架构术语表 | 成功 |
| 6 | `sed -n '1,260p' CONTEXT.md` | 读取项目领域词表 | 成功 |
| 7 | `sed -n '1,260p' docs/architecture/refactor-scope-2026-06-24.md` | 读取重构范围基线 | 成功 |
| 8 | `sed -n '1,220p' docs/adr/0016-unified-agent-harness.md` | 读取 Unified Agent Harness ADR | 成功 |
| 9 | `sed -n '300,560p' pkg/api/router.go` | 查看 Agent runtime 装配 block | 成功 |
| 10 | `sed -n '560,670p' pkg/api/router.go` | 查看 block 后续与 background tasks | 成功 |
| 11 | `rg -n "agentEngine\|routineService\|routineScheduler\|Register.*Tool\|WithAgentEngine\|AgentHandler\|Routine\|HybridRetrieve\|fileTreeAdapter\|buildProviderRegistry" pkg/api/router.go pkg/api -g'*.go'` | 搜索 runtime 装配引用 | 成功 |
| 12 | `rg -n "type Router\|func \\(r \\*Router\\) registerV1Routes\|StartBackgroundTasks\|routineScheduler\|agentEngine" pkg/api/router.go` | 定位 Router 字段与方法 | 成功 |
| 13 | `sed -n '120,330p' pkg/api/router.go` | 查看 service/handler 创建上下文 | 成功 |
| 14 | `rg -n "func NewService\|type Service struct" pkg/api/drawchat pkg/api/doccreation pkg/api/diagramset pkg/api/files pkg/api/graph pkg/memory -g'*.go'` | 查服务类型位置 | 成功 |
| 15 | `rg -n "type HandlerFunc\|func \\(.*RegisterRoutes\|NewHandler" pkg/api/agent pkg/api/cody pkg/api/routine pkg/api/drawchat pkg/api/doccreation pkg/api/graph -g'*.go'` | 查 handler 注册签名 | 成功 |
| 16 | `sed -n '1,180p' pkg/api/drawchat/service.go && sed -n '1,120p' pkg/api/doccreation/service.go` | 确认 surface 注入方法 | 成功 |
| 17 | `sed -n '1,220p' docs/adr/0015-composer-mention-and-slash-command.md` | 读取 Composer ADR | 成功 |
| 18 | `sed -n '1,260p' docs/adr/0017-scheduled-routine-execution-and-safety-model.md` | 读取 Routine ADR | 成功 |
| 19 | `rg -n "type DocAgentRunner\|NewEngineDocAgentRunner\|SetUnifiedQARunner\|RegisterHybridRetrieveTool\|RegisterRoutineTools\|RegisterPlatformTools" pkg -g'*.go'` | 搜索 runtime surface 注入点 | 成功 |
| 20 | `rg -n "agent runtime\|runtime builder\|Unified agent engine\|ToolRegistry\|routineScheduler\|SetUnifiedQARunner\|WithDocAgentRunner\|WithAgentEngine" docs agentic/tasks -g'*.md'` | 搜索既有任务/文档对 runtime builder 的记录 | 成功 |
| 21 | `apply_patch` | 新增 01/02/03 与 commands 文档 | 成功 |
| 22 | `apply_patch` | 新增 `pkg/api/agent_runtime_builder.go` | 成功 |
| 23 | `apply_patch` | 修正 builder deps，显式传入 Cody public rate limit | 成功 |
| 24 | `apply_patch` | 从 `router.go` 删除 runtime 相关 import 与 `fileTreeAdapter` | 成功 |
| 25 | `apply_patch` | 将 `registerV1Routes` 中的 runtime 长装配块替换为 builder 调用 | 成功 |
| 26 | `gofmt -w pkg/api/router.go pkg/api/agent_runtime_builder.go` | 格式化 Go 文件 | 成功 |
| 27 | `go test ./pkg/api` | 首次编译 API 包 | 失败，`router.go` 遗留未使用 `routineapi` import |
| 28 | `apply_patch` | 删除 `router.go` 未使用的 `routineapi` import | 成功 |
| 29 | `gofmt -w pkg/api/router.go pkg/api/agent_runtime_builder.go` | 修复后再次格式化 | 成功 |
| 30 | `go test ./pkg/api` | 验证 API 包编译与测试 | 成功 |
| 31 | `rg -n "fileTreeAdapter\|registerAgentRuntime\|registerRoutineRuntime\|registerUnifiedQARuntime\|RegisterPlatformTools\|SetUnifiedQARunner" pkg/api/router.go pkg/api/agent_runtime_builder.go` | 复查 runtime 装配位置 | 成功 |
| 32 | `wc -l pkg/api/router.go pkg/api/agent_runtime_builder.go` | 确认拆分后文件规模 | 成功，`router.go` 为 448 行 |
| 33 | `go test ./pkg/api/...` | 验证 API 包整体 | 成功 |
| 34 | `go test ./pkg/agent/...` | 验证 Agent runtime / tools / contextmanager | 成功 |
| 35 | `go build -o /tmp/code-scalpel-server ./cmd/server` | 验证 server 可编译 | 成功 |
| 36 | `git diff --check` | 检查补丁 whitespace | 成功 |
| 37 | `git diff -- pkg/api/router.go pkg/api/agent_runtime_builder.go` | 审阅核心代码 diff | 成功 |
| 38 | `go test -count=1 ./pkg/api ./pkg/api/agent ./pkg/api/cody ./pkg/api/routine ./pkg/api/graph ./pkg/api/drawchat ./pkg/api/doccreation` | 非缓存验证 runtime wiring 相关包 | 成功 |
| 39 | `apply_patch` | 新增 04/05 并补充 commands 文档 | 成功 |
| 40 | `git diff --check` | 文档补齐后最终检查补丁 whitespace | 成功 |
| 41 | `git status --short` | 提交前确认变更范围 | 成功 |
| 42 | `git add agentic/tasks/202606240912-split-router-agent-runtime-builder pkg/api/router.go pkg/api/agent_runtime_builder.go` | 暂存本任务文件 | 成功 |
| 43 | `git commit -m "refactor(api): 拆出 Agent runtime builder" -m "task: 202606240912-split-router-agent-runtime-builder"` | 提交本任务 | 成功 |
| 44 | `git push` | 推送到当前分支远端 | 成功 |
