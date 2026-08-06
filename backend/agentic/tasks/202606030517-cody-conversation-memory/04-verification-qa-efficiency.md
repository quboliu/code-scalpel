# 验证：QA 检索效率优化

task: 202606030517-cody-conversation-memory

## 约束遵守

- 绝不 docker/live：本次仅静态构建 + 单测，未起任何容器或打 live endpoint。
- 只动 QA 路：改动落在 QA 走的默认 SystemPromptBuilder（surface gate）+ loop max-steps 预算 helper + RunQA。未碰 tool 实现、loop 核心控制流、contextmanager、其它表面循环配置、用户分支。

## 命令与结果

| 命令 | 结果 |
| --- | --- |
| `go build ./...` | exit 0，全绿 |
| `go vet ./...` | exit 0，无告警 |
| `go test ./pkg/api/graph/... ./pkg/agent/...` | 全 ok（graph / agent / contextmanager / tools / drawtools） |
| `go test ./pkg/agent/ -run 'TestEffectiveMaxSteps\|...QAGuidance...' -v` | 两组新测全 PASS |

## 新增单测

- `TestEffectiveMaxSteps`（loop_test.go）：8 子用例——nil/缺省回落全局 20；12 收紧生效；>=全局/==全局/0/负/不可解析全部回落（证明只降不升）。
- `TestSystemPromptBuilder_QAGuidanceOnlyForQASurface`（system_prompt_test.go）：surface=qa 注入引导且含 hybrid_retrieve；surface=ask / 无 Options 段为空（证明非缓存不泄漏到其它表面）。

## 质量不降验证（no-downgrade）

- QAGraphToolNames 工具白名单未改一行，能力面不缩。
- 引导内容是"先用更强的 hybrid_retrieve / 针对性 cypher + 不空转 + 够了就停"，属升级检索策略。
- 12 步预算远大于正常 QA 所需（列包 1-2 / 查调用 2-4 / 解释模块 3-6），不截断正常作答，只截断撞 null 空转尾巴。
- 既有 budget 提前停 + LLM 自停逻辑未动。

## 局限

- 本次未做 live 实测对照（约束禁止 docker/live）。引导效果（44 次降到合理区间）需后续在 live 上以真实问答验证 tool_start 计数；本任务范围内以"构建/单测 + 设计论证"闭环，live 验证留作 follow-up。
