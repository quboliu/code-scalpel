# 04 部署与验证

## 文档信息

- Task ID: 202606300403-drawio-engine-override
- 需求标题: DrawAgent 会话引擎强制覆盖工具参数
- 日期: 2026-06-30
- 执行人: Codex
- 部署环境: 未部署，本地验证

## 1. 构建 / 编译检查

| 项目 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| 格式化 | `gofmt -w pkg/agent/draw_context.go pkg/agent/tool.go pkg/agent/executor.go pkg/agent/middleware.go pkg/agent/engine.go pkg/agent/loop.go pkg/agent/tools/drawtools/engine_override.go pkg/agent/tools/drawtools/generate_source.go pkg/agent/tools/drawtools/modify_source.go pkg/agent/tools/drawtools/retrieve_template.go pkg/agent/tools/drawtools/register.go pkg/agent/tools/drawtools/prompts.go pkg/agent/tools/drawtools/drawio_ir_test.go` | 通过 | 无输出 |
| 构建 | `go build ./...` | 通过 | 无输出 |
| 空白检查 | `git diff --check` | 通过 | 无输出 |

## 2. 单元测试

| 模块 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| drawtools 回归 | `go test ./pkg/agent/tools/drawtools -run 'Test(GenerateSourceToolForcedDrawEngineOverridesMermaidArg|ModifySourceToolForcedDrawEngineOverridesMermaidArg|RetrieveTemplateToolForcedDrawEngineOverridesMermaidArg|DispatcherAppliesForcedDrawEngineBeforeValidate|RegistryExecutorAppliesForcedDrawEngineBeforeValidate|EngineCheatsheetDrawioUsesIRPath|GenerateSourceToolDrawioUsesIRRepairAndRenderer)'` | 通过 | 覆盖 forced engine |
| 指定包测试 | `go test ./pkg/agent/... ./pkg/agent/tools/drawtools/... ./pkg/api/drawchat/...` | 通过 | 用户要求范围 |

## 3. 集成测试

| 场景 | 步骤 | 结果 | 备注 |
| --- | --- | --- | --- |
| live SSE | reviewer 后续部署并执行 | 未执行 | 本任务明确不部署 |

## 4. 核心场景冒烟验证

| 场景 | 预期 | 实际结果 | 是否通过 |
| --- | --- | --- | --- |
| drawio 会话中 LLM 传 mermaid 给生成工具 | 工具返回 `<mxfile` | `TestGenerateSourceToolForcedDrawEngineOverridesMermaidArg` 通过 | 是 |
| drawio 会话中 LLM 传 mermaid 给修改工具 | 工具返回 `<mxfile` | `TestModifySourceToolForcedDrawEngineOverridesMermaidArg` 通过 | 是 |
| drawio 会话中 LLM 传 mermaid 给模板检索 | 搜索请求 engine 为 drawio | `TestRetrieveTemplateToolForcedDrawEngineOverridesMermaidArg` 通过 | 是 |
| dispatcher/legacy executor Validate 前覆盖 engine | invalid args.engine 不会抢先失败 | `TestDispatcherAppliesForcedDrawEngineBeforeValidate` 与 `TestRegistryExecutorAppliesForcedDrawEngineBeforeValidate` 通过 | 是 |

## 5. 部署步骤记录

未部署，遵守本任务“不 deploy”约束。

## 6. 实际验证结果

### 6.1 成功项

- `go build ./...` 通过。
- 指定 `go test` 范围通过。
- 新增 forced-engine 回归测试通过。
- `git diff --check` 通过。

### 6.2 失败项

- 无验证失败项。

### 6.3 无法验证项

- 原因: 本任务要求不部署。
- 风险: live SSE 端到端仍需 reviewer 在目标环境复验。
- 替代验证: 本地单测覆盖工具层强制机制，构建与指定包测试覆盖编译/集成边界。

## 7. 验证证据

- `go build ./...`: 通过。
- `go test ./pkg/agent/... ./pkg/agent/tools/drawtools/... ./pkg/api/drawchat/...`: 通过。
- `rg -n "\\[DEBUG-" pkg/agent pkg/agent/tools/drawtools`: 无匹配，未残留临时 debug 标记。

## 8. 验证结论

- 是否满足上线前最小验证要求: 满足本地最小验证；live SSE 需 reviewer 后续部署复验。
- 是否存在阻塞: 本地修复无阻塞；端到端上线前仍需真实 drawio SSE 重放。
