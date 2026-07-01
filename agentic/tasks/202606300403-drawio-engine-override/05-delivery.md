# 05 交付总结与闭环

## 文档信息

- Task ID: 202606300403-drawio-engine-override
- 需求标题: DrawAgent 会话引擎强制覆盖工具参数
- 日期: 2026-06-30
- 负责人: Codex

---

## 第一部分：变更说明

### 1. 改了什么

- `RunDrawChat` 将服务端会话 engine 写入 loop `options["engine"]`。
- `RunFreeForm` 对 draw surface 调用 `WithDrawEngine`，把会话 engine 放入 typed ctx。
- 新增 `ContextArgApplier` 可选工具能力，dispatcher 与 registry executor 在 `Validate` 前应用 ctx 覆盖。
- `generate_diagram_source`、`modify_diagram_source`、`retrieve_diagram_template` 都使用 forced engine 覆盖 LLM args，并在 `Execute` 内再次应用。
- `cheatDrawioIR` 明确要求三个工具调用时 engine 必须始终为 `"drawio"`。
- 新增/扩展单测覆盖 generate、modify、retrieve 与 dispatcher/legacy executor 的 forced-engine 行为。

### 2. 为什么这么改

- 根因是会话 engine 没有成为工具层不变量，LLM 可以在 drawio 会话中给 diagram tool 传 `engine:"mermaid"`。只靠 prompt 不能保证，因此将 `DrawChatParams.Engine` 作为服务端可信值沿 `options -> RunFreeForm ctx -> tool Validate/Execute` 传递并覆盖工具参数。

### 3. 改动文件清单

| 文件 | 改动类型 | 说明 |
| --- | --- | --- |
| `pkg/agent/draw_context.go` | 新增 | DrawChat engine typed ctx helper |
| `pkg/agent/engine.go` | 修改 | `RunDrawChat` 注入 `options["engine"]` |
| `pkg/agent/loop.go` | 修改 | draw surface 在 loop ctx 注入 forced engine |
| `pkg/agent/tool.go` | 修改 | 新增 `ContextArgApplier` 可选接口 |
| `pkg/agent/executor.go` | 修改 | legacy executor 在 Validate 前应用 ctx args |
| `pkg/agent/middleware.go` | 修改 | dispatcher 在 middleware/Validate 前应用 ctx args |
| `pkg/agent/tools/drawtools/engine_override.go` | 新增 | drawtools effective engine helper |
| `pkg/agent/tools/drawtools/generate_source.go` | 修改 | 生成工具覆盖 engine 后选择 drawio IR |
| `pkg/agent/tools/drawtools/modify_source.go` | 修改 | 修改工具覆盖 engine 后选择 drawio IR |
| `pkg/agent/tools/drawtools/retrieve_template.go` | 修改 | 模板检索覆盖 engine 后搜索 |
| `pkg/agent/tools/drawtools/register.go` | 修改 | 适配模板检索 service seam 与修改工具 DiagramService |
| `pkg/agent/tools/drawtools/prompts.go` | 修改 | drawio IR prompt 加 engine 硬约束 |
| `pkg/agent/tools/drawtools/drawio_ir_test.go` | 修改 | forced-engine 回归测试 |
| `agentic/tasks/202606300403-drawio-engine-override/` | 新增 | 本任务文档与命令记录 |

### 4. 配置 / 接口 / 数据变更

#### 4.1 配置变更

- 是否有: 无。
- 详情: 无。

#### 4.2 接口变更

- 是否有: 无外部接口变更。
- 详情: 内部 DrawChat options 增加 `engine`。

#### 4.3 数据变更

- 是否有: 无。
- 详情: 无。

### 5. 风险与回滚

#### 5.1 是否需要回滚预案

- 需要，见 `03-design.md`。

#### 5.2 回滚方式

- 回退本任务代码与测试改动。

### 6. 已知限制

- 不做 live SSE 部署验收，交由 reviewer 后续执行。

---

## 第二部分：闭环验收

### 7. 需求完成情况

| 需求项 | 是否完成 | 说明 |
| --- | --- | --- |
| 强制会话 engine | 已完成 | `options["engine"] -> WithDrawEngine -> tool ctx` |
| 三个工具覆盖 engine | 已完成 | generate / modify / retrieve 均覆盖 |
| prompt 防御 | 已完成 | `cheatDrawioIR` 已加硬约束 |
| 本地验证 | 已完成 | build 与指定 test 通过 |

### 8. 验收项逐条核对

| 验收项 | 是否满足 | 证据 |
| --- | --- | --- |
| AC-1 | 是 | `TestGenerateSourceToolForcedDrawEngineOverridesMermaidArg` |
| AC-2 | 是 | `TestModifySourceToolForcedDrawEngineOverridesMermaidArg` |
| AC-3 | 是 | `TestRetrieveTemplateToolForcedDrawEngineOverridesMermaidArg` |
| AC-4 | 是 | `go build ./...` 与指定 `go test` 通过 |
| AC-5 | 是 | `TestEngineCheatsheetDrawioUsesIRPath` |

### 9. 验证证据汇总

- `go build ./...`: 通过。
- `go test ./pkg/agent/... ./pkg/agent/tools/drawtools/... ./pkg/api/drawchat/...`: 通过。
- `git diff --check`: 通过。
- 窄回归测试覆盖 generate / modify / retrieve forced engine。

### 10. 遗留问题

| 问题 | 影响 | 是否阻塞上线 | 后续建议 |
| --- | --- | --- | --- |
| live SSE 未由本任务执行 | 需 reviewer 复验真实环境 | 否，本任务明确不部署 | reviewer 部署后重放 drawio 请求 |

### 11. 上线建议 / 是否可发布

- 是否建议发布: 待记录。
- 发布条件: 本地验证通过且 reviewer live SSE 复验通过。
- 灰度建议: 先在 drawio 会话验收环境重放 Phase 1 失败用例。
- 监控观察点: drawio 会话工具结果 engine、`missing_mxfile` 错误率。

### 12. 后续待办

- reviewer 部署后重放 Phase 1 失败的真实 drawio SSE 用例，确认不再出现 `missing_mxfile`。

### 13. 最终结论

- 本次任务是否闭环: 本地代码修复与验证已闭环；live 端到端按约束留给 reviewer。
- 如未闭环，阻塞点: 无本地阻塞。
