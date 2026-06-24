# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `cat /home/quboliu/.agents/skills/improve-codebase-architecture/SKILL.md` | 读取架构优化 skill 指令 | 成功 |
| 2 | `cat /home/quboliu/.agents/skills/improve-codebase-architecture/LANGUAGE.md` | 读取架构优化术语指引 | 成功 |
| 3 | `sed -n '1,260p' CONTEXT.md` | 读取项目上下文 | 成功 |
| 4 | `git status --short --branch` | 确认开始前工作区状态 | 成功，`main...origin/main` 干净 |
| 5 | `sed -n '1,260p' docs/architecture/refactor-scope-2026-06-24.md` | 读取重构范围文档 | 成功 |
| 6 | `sed -n '1,220p' docs/adr/0015-composer-mention-and-slash-command.md` | 读取相关 ADR | 成功 |
| 7 | `sed -n '1,220p' docs/adr/0016-unified-agent-harness.md` | 读取相关 ADR | 成功 |
| 8 | `sed -n '1,220p' docs/adr/0017-scheduled-routine-execution-and-safety-model.md` | 读取相关 ADR | 成功 |
| 9 | `wc -l pkg/api/router.go` | 确认 router 文件规模 | 成功，`pkg/api/router.go` 为 1165 行 |
| 10 | `rg -n "^func \|^type \|^var \|^const \|NewRouter\|Setup\|Register\|StartBackgroundTasks\|provider\|agent\|routine\|render\|thumbnail\|Tool\|Skill" pkg/api/router.go` | 搜索 router 职责分布 | 成功 |
| 11 | `rg -n "agentLLMAdapter\|registerLLMProvider\|ProviderRegistry\|GenerationConfig\|ComponentBinding\|HasDeepSeekCredentials" . -g'*.go'` | 搜索 provider/adapter 相关引用 | 成功 |
| 12 | `date +%Y%m%d%H%M` | 生成 task-id 时间前缀 | 成功，输出 `202606240844` |
| 13 | `rg -n "func \\(.*Available\|type .*Provider\|SupportsToolUse\|FunctionCallingProvider\|ContextWindow" pkg/generation pkg/agent internal/config -g'*.go'` | 搜索 provider 可用性与 tool_use 契约 | 成功 |
| 14 | `sed -n '1,260p' pkg/agent/provider_registry.go` | 查看 provider registry 注册契约 | 成功 |
| 15 | `sed -n '1,220p' agentic/tasks/202603100322-_template/commands.md` | 查看 commands 模板 | 失败，模板目录无 `commands.md` |
| 16 | `find agentic/tasks/202603100322-_template -maxdepth 1 -type f -printf '%f\n' \| sort` | 确认任务模板文件列表 | 成功 |
| 17 | `sed -n '1,260p' pkg/api/router.go` | 查看 adapter 与 router 顶部实现 | 成功 |
| 18 | `sed -n '260,470p' pkg/api/router.go` | 查看 streaming adapter 与 Router 结构 | 成功 |
| 19 | `sed -n '700,875p' pkg/api/router.go` | 查看 provider registry 内联构建逻辑 | 成功 |
| 20 | `apply_patch` | 新增 01/02/03 与初始 commands 文档 | 成功 |
| 21 | `rg -n "encoding/json\|json\\.\|fmt\\.\|slog\\.\|generationruntime\\.\|agenttools\\.\|context\\." pkg/api/router.go` | 检查迁移后的 import 使用边界 | 成功 |
| 22 | `sed -n '1,470p' internal/config/config.go` | 查看 `GenerationConfig` 与组件绑定 | 成功 |
| 23 | `sed -n '1,150p' pkg/generation/deepseek.go && sed -n '1,130p' pkg/generation/openai_compatible.go && sed -n '1,100p' pkg/generation/anthropic.go` | 查看 provider 可用性判断 | 成功 |
| 24 | `rg -n "func New(OpenAI\|Qwen\|MiniMax\|GLM)Client\|SupportsToolUse\|SupportsStreaming\|CompleteChatStreamEvents" pkg/generation/openai_compatible.go pkg/generation/anthropic.go` | 搜索 provider factory 与 streaming 支持 | 成功 |
| 25 | `sed -n '120,340p' pkg/generation/provider.go` | 查看 function calling provider 契约 | 成功 |
| 26 | `apply_patch` | 新增 `agent_llm_adapter.go`、`provider_builder.go`、`provider_builder_test.go` | 成功 |
| 27 | `apply_patch` | 从 `router.go` 删除内联 adapter 与 provider 构建逻辑 | 成功 |
| 28 | `rg -n "agentLLMAdapter\|registerLLMProvider\|pkg/api/router.go" pkg/agent pkg/api -g'*.go'` | 查找旧引用与同名 helper | 成功 |
| 29 | `apply_patch` | 更新 contextmanager 注释中的 adapter 文件位置 | 成功 |
| 30 | `gofmt -w pkg/api/router.go pkg/api/agent_llm_adapter.go pkg/api/provider_builder.go pkg/api/provider_builder_test.go pkg/agent/contextmanager/cache.go` | 格式化 Go 文件 | 成功 |
| 31 | `go test ./pkg/api/...` | 验证 API 包与新增 provider builder 测试 | 成功 |
| 32 | `go test ./pkg/agent/...` | 验证 agent 包边界 | 成功 |
| 33 | `go build -o /tmp/code-scalpel-server ./cmd/server` | 验证 server 可编译 | 成功 |
| 34 | `git diff --check` | 检查补丁 whitespace | 成功 |
| 35 | `wc -l pkg/api/router.go pkg/api/agent_llm_adapter.go pkg/api/provider_builder.go` | 确认 router 拆分后的文件规模 | 成功，`router.go` 为 646 行 |
| 36 | `rg -n "agentLLMAdapter\|registerLLMProvider\|buildProviderRegistry" pkg/api pkg/agent/contextmanager/cache.go -g'*.go'` | 复查迁移后的引用位置 | 成功 |
| 37 | `git diff -- pkg/api/router.go pkg/api/agent_llm_adapter.go pkg/api/provider_builder.go pkg/api/provider_builder_test.go pkg/agent/contextmanager/cache.go` | 审阅核心代码 diff | 成功 |
| 38 | `apply_patch` | 收紧 provider builder 测试失败信息，避免打印 provider 结构 | 成功 |
| 39 | `gofmt -w pkg/api/provider_builder_test.go` | 格式化测试文件 | 成功 |
| 40 | `go test ./pkg/api/...` | 变更后复跑 API 测试 | 成功 |
| 41 | `go test ./pkg/agent/...` | 变更后复跑 agent 测试 | 成功 |
| 42 | `go build -o /tmp/code-scalpel-server ./cmd/server` | 变更后复跑 server build | 成功 |
| 43 | `git diff --check` | 变更后复跑补丁格式检查 | 成功 |
| 44 | `apply_patch` | 新增 04/05 并补充 commands 文档 | 成功 |
| 45 | `git diff --check` | 文档补齐后最终检查补丁 whitespace | 成功 |
| 46 | `git status --short` | 提交前确认变更范围 | 成功 |
| 47 | `git add agentic/tasks/202606240844-split-router-provider-builder pkg/api/router.go pkg/api/agent_llm_adapter.go pkg/api/provider_builder.go pkg/api/provider_builder_test.go pkg/agent/contextmanager/cache.go` | 暂存本任务文件 | 成功 |
| 48 | `git commit -m "refactor(api): 拆出 Router provider builder" -m "task: 202606240844-split-router-provider-builder"` | 提交本任务 | 成功 |
| 49 | `git push` | 推送到当前分支远端 | 成功 |
