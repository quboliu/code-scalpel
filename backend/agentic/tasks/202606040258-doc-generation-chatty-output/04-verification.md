# 04 部署与验证

## 文档信息

- Task ID: 202606040258-doc-generation-chatty-output
- 需求标题: 修复 Doc Workbench 生成内容混入对话式前缀
- 日期: 2026-06-04
- 执行人: Codex
- 部署环境: 本地 worktree 验证；已部署 server 到 live 栈 `http://192.168.67.3:3000` 对应后端

## 1. 构建 / 编译检查

| 项目 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| Go 格式化 | `/usr/local/go/bin/gofmt -w pkg/api/doccreation/service.go pkg/api/doccreation/service_test.go pkg/api/doccreation/agent_runner.go pkg/api/doccreation/agent_request_test.go internal/bootstrap/seed_skills.go` | 通过 | 首次因 prompt raw string 内含反引号失败，修正文案后通过 |
| Diff 检查 | `git diff --check` | 通过 | 无 whitespace 问题 |
| Bootstrap 编译/测试 | `/usr/local/go/bin/go test ./internal/bootstrap -count=1` | 通过 | 覆盖 `seed_skills.go` 语法与测试 |
| Docker server build | `docker compose -f deployments/docker-compose.yml build server` | 通过 | 在修复 worktree build 镜像 |

## 2. 单元测试

| 模块 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| Doc creation 新增回归 | `/usr/local/go/bin/go test ./pkg/api/doccreation -run TestGeneratePlanStripsDocAgentConversationalPreamble -count=1` | 先失败后通过 | 修复前失败点为 `proposal.preview_markdown` 保留“好的/遵照您的指示/我将” |
| Doc Agent 输入契约 | `/usr/local/go/bin/go test ./pkg/api/doccreation -run TestDocAgentInputBuildsFullDocumentGoalForRewrite -count=1` | 先失败后通过 | 修复前 `goal` 只有用户短指令，未携带当前 Markdown |
| Doc creation clean agent 输出 | `/usr/local/go/bin/go test ./pkg/api/doccreation -run TestGeneratePlanUsesDocAgentRunnerResult -count=1` | 通过 | 证明纯 markdown agent preview 未被改写 |
| Doc creation 包级回归 | `/usr/local/go/bin/go test ./pkg/api/doccreation -count=1` | 通过 | 同步补齐测试临时表 schema 漂移字段后通过 |

## 3. 集成测试

| 场景 | 步骤 | 结果 | 备注 |
| --- | --- | --- | --- |
| Proposal 生成链路 | fake Doc Agent 返回截图同类 chatty preamble + `# 文档润色分析报告` 正文 | 通过 | Proposal preview 与 markdown patch 均从正文 heading 开始 |
| System skill seed | 编译并测试 `internal/bootstrap` | 通过 | `doc_creation_agent` prompt 输出契约已收紧 |

## 4. 核心场景冒烟验证

| 场景 | 预期 | 实际结果 | 是否通过 |
| --- | --- | --- | --- |
| 整文继续润色 agent 输出带聊天前缀 | 服务层移除聊天前缀，只保存最终 markdown | 单测复现并通过 | 是 |
| 整文继续润色 freeform goal | LLM 输入含当前 Markdown 与“只输出最终文档”边界 | 单测复现并通过；live session input 有对应 marker | 是 |
| 整文 agent 输出本来就是 markdown | 不清理、不改变内容 | 原有测试通过 | 是 |
| 选区精修 `replace_range` | 不套整文 preamble 清理，继续走原有选区保护 | 代码路径保持不变；包测试通过 | 是 |
| live 干净文档生成 | 走 `doc_creation_agent`，无寒暄、无规则占位、无分析报告标题 | 临时文档 first line 为 `# 临时润色验证文档`，proposal 已 reject，临时文档已删除 | 是 |
| live 指定历史污染 doc | 不再走规则占位，session input 有正文与输出边界 | 新 proposal 仍以 `# 文档润色分析报告` 开头，因为当前 Document markdown 已被历史错误污染 | 部分通过 |

## 5. 部署步骤记录

1. 在修复 worktree build `code-scalpel-server:latest`。
2. 使用主仓库 `deployments/docker-compose.yml` 执行 `up -d --no-deps server`，避免修复 worktree 相对 volume 把 `/app/.api_key` 挂错。
3. `docker compose ps server` 显示 server healthy。
4. `docker inspect codescalpel-server` 显示 `/app/.api_key -> .../code-scalpel/.api_key`。

## 6. 实际验证结果

### 6.1 成功项

- 已用失败测试复现用户截图同类症状：agent output 中“好的，遵照您的指示...我将...”进入 Proposal preview。
- 修复后新增回归测试通过。
- `go test ./pkg/api/doccreation -count=1` 通过。
- `go test ./internal/bootstrap -count=1` 通过。
- `git diff --check` 通过。
- Docker server build 通过，live server 重启后 healthy。
- live 干净文档验证通过：`generated_by=doc_creation_agent`，`session_id` 非空，preview 无寒暄、无规则占位、无“文档润色分析报告/优化建议/分析报告”标题。
- live 指定 Document 验证出限制：新 session input 已包含 `【当前文档开始】`、`只输出修改后的完整 Markdown 文档`、`不要输出分析报告`，但 source markdown 本身仍包含历史污染的“好的，遵照您的指示”和“文档润色分析报告”。

### 6.2 失败项

- 直接执行 `go test` 失败：当前 shell PATH 不含 Go；改用 `/usr/local/go/bin/go`。
- 新增测试首次运行被测试临时表 schema 漂移阻断：补齐 `documents.source_space_item_id` 后进入目标断言。
- 包级测试首次运行被 `diagram_sets` 临时表 schema 漂移阻断：补齐 fork / 图范式绑定 / 快照字段后通过。
- `gofmt` 首次失败：prompt raw string 中包含 Markdown 代码围栏反引号；改文案后通过。
- 首次从修复 worktree 部署 server 时 `/app/.api_key` 被挂成目录，导致 live 生成落回 `doc_creation_rule_based`；改为从主仓库 compose 重启后修正。
- 首次干净文档 smoke 脚本误读 `createDocument` 响应字段为顶层 `id`，生成了空白临时文档；该临时文档已通过 API 删除，随后用 `document.id` 重跑通过。

### 6.3 无法验证项

- 历史污染恢复未自动执行。现场指定 Document `e78f3ed8-1753-4c5d-9176-0ad6e8b27520` 的当前 `documents.markdown` 已经以“好的，遵照您的指示...”和“# 文档润色分析报告”开头；本修复不会猜测式改写或迁移历史正文。
- 该 Document 的 revision 历史中最近两版均已污染，较早可用版本只剩空白/旧报告，无法无损自动恢复最终正文。

## 7. 验证证据

- 红灯: `TestGeneratePlanStripsDocAgentConversationalPreamble` 修复前失败，错误显示 `proposal preview kept conversational preamble`，内容含“好的，遵照您的指示...我将...”
- 绿灯: 同一测试修复后 `ok github.com/quboliu/code-scalpel/backend/pkg/api/doccreation`
- 包级: `ok github.com/quboliu/code-scalpel/backend/pkg/api/doccreation 0.101s`
- Bootstrap: `ok github.com/quboliu/code-scalpel/backend/internal/bootstrap 0.016s`
- live 指定 doc 新 proposal: `generated_by=doc_creation_agent`，`session_id=51577684-fd29-45bf-9b2b-0c21c7bd561d`，无寒暄/无规则占位，但 first line 仍为 `# 文档润色分析报告`。
- live 干净 doc 新 proposal: `generated_by=doc_creation_agent`，无寒暄/无规则占位/无分析报告标题，first line 为 `# 临时润色验证文档`；proposal 已 reject，临时文档已删除。

## 8. 验证结论

- 是否满足上线前最小验证要求: 满足。代码回归、Docker build、live server 部署、live 干净文档症状级验证均通过。
- 是否存在阻塞: 新生成链路无阻塞；指定历史污染 Document 的正文恢复需要单独用户决策或清理任务。
