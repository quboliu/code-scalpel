# 05 交付总结与闭环

## 文档信息

- Task ID: 202606040258-doc-generation-chatty-output
- 需求标题: 修复 Doc Workbench 生成内容混入对话式前缀
- 日期: 2026-06-04
- 负责人: Codex
- 提交: 本任务最终提交以 `fix/doc-generation-chatty-output` 分支 HEAD 为准

---

## 第一部分：变更说明

### 1. 改了什么

- 在 Doc creation 服务层对整文 Doc Agent preview 增加窄范围对话式前缀清理。
- 在 Doc Agent 输入构造中，把非选区整文 rewrite 的当前 Markdown 正文和“只输出最终文档”边界显式拼入 freeform `goal`。
- 新增回归测试，模拟 agent 返回“好的，遵照您的指示...我将...”后接最终 markdown 报告。
- 新增 agent input 契约测试，防止整文生成只把用户短指令交给 LLM。
- 收紧 `doc_creation_agent` system skill prompt：只输出最终 markdown 文档，禁止聊天包装、过程栏目和整篇代码围栏。
- 补齐 `service_test.go` 临时表中已存在模型字段，恢复包级测试可运行性。

### 2. 为什么这么改

根因有两层：第一，`GeneratePlan` 直接信任 `agentResult.PreviewMarkdown`，把完整 agent session result 写入 `document_change_proposals.preview_markdown`，再构造成 `replace_document` patch；第二，freeform skill 实际只接收 `goal`，而整文路径此前没有把当前 Markdown 正文拼入 `goal`，导致“继续润色”这类短指令容易让模型凭空生成分析报告。服务层清理负责确定性保护，prompt 和 goal 契约负责降低再次发生概率。

### 3. 改动文件清单

| 文件 | 改动类型 | 说明 |
| --- | --- | --- |
| `pkg/api/doccreation/service.go` | 修改 | 新增整文 agent preview 前缀清理，并在非 `replace_range` 路径调用 |
| `pkg/api/doccreation/service_test.go` | 修改 | 新增 chatty preamble 回归测试；补齐测试临时表 schema |
| `pkg/api/doccreation/agent_runner.go` | 修改 | 非选区整文 `goal` 携带当前文档正文和输出边界 |
| `pkg/api/doccreation/agent_request_test.go` | 修改 | 新增整文 goal 契约回归测试 |
| `internal/bootstrap/seed_skills.go` | 修改 | 强化 `doc_creation_agent` 输出契约 |
| `agentic/tasks/202606040258-doc-generation-chatty-output/*` | 新增 | 任务分析、设计、验证、交付和命令记录 |

### 4. 配置 / 接口 / 数据变更

#### 4.1 配置变更

- 是否有: 有。
- 详情: system skill seed 中 `doc_creation_agent` prompt 与 `output_shape` 更新；后端重启时刷新 system skill。

#### 4.2 接口变更

- 是否有: 无 schema 变更。
- 详情: `POST /doc-creation/plans/:id/generate` 返回字段不变，只改善 `proposal.preview_markdown` 内容。

#### 4.3 数据变更

- 是否有: 无 schema 变更。
- 详情: 不迁移历史 Proposal / Document；只影响后续生成结果。

### 5. 风险与回滚

#### 5.1 是否需要回滚预案

- 需要。若发现合法首段被误删，可回滚本任务 commit。

#### 5.2 回滚方式

- 回滚代码变更并重启后端；已生成但错误的 Proposal 可 reject 后重新生成。

### 6. 已知限制

- 历史已污染的 Document 不会自动清理。
- 指定 Document `e78f3ed8-1753-4c5d-9176-0ad6e8b27520` 当前 markdown 已保存为历史错误报告；最近两版 revision 也已污染，较早版本只剩空白/旧报告，无法无损自动恢复原始正文。

---

## 第二部分：闭环验收

### 7. 需求完成情况

| 需求项 | 是否完成 | 说明 |
| --- | --- | --- |
| 诊断根因 | 是 | 证据指向 agent result 原样进入 Proposal preview，prompt 输出契约偏过程化 |
| 最小修复 | 是 | 服务层清理 + prompt 收紧 + 整文 goal 携带当前正文 |
| 正确 seam 测试 | 是 | fake Doc Agent runner 直接覆盖 Proposal 生成路径 |
| 本地验证 | 是 | `go test ./pkg/api/doccreation` 与 `go test ./internal/bootstrap` 通过 |
| live 验证 | 是 | server 已部署；干净临时文档生成通过；指定历史污染 doc 证明仍需单独恢复正文 |

### 8. 验收项逐条核对

| 验收项 | 是否满足 | 证据 |
| --- | --- | --- |
| AC-1 | 是 | 新增测试断言 Proposal preview 不含“好的/遵照您的指示/我将” |
| AC-2 | 是 | `TestGeneratePlanUsesDocAgentRunnerResult` 通过 |
| AC-3 | 是 | `TestGeneratePlanStripsDocAgentConversationalPreamble` 覆盖正确 seam |
| AC-4 | 是 | `doc_creation_agent` prompt 已改为仅输出 `preview_markdown` |
| AC-5 | 是 | `TestDocAgentInputBuildsFullDocumentGoalForRewrite` 覆盖整文 goal 必须携带当前 Markdown |

### 9. 验证证据汇总

- `/usr/local/go/bin/go test ./pkg/api/doccreation -count=1` 通过。
- `/usr/local/go/bin/go test ./internal/bootstrap -count=1` 通过。
- `git diff --check` 通过。
- `docker compose -f deployments/docker-compose.yml build server` 通过。
- live server 重启后 healthy，`/app/.api_key` 正确挂载到主仓库真实密钥文件。
- live 干净文档验证：`generated_by=doc_creation_agent`、`session_id` 非空、无寒暄、无规则占位、无“文档润色分析报告/优化建议/分析报告”标题，first line 为原文标题。
- 无 `[DEBUG-...]` 临时日志残留。

### 10. 遗留问题

| 问题 | 影响 | 是否阻塞上线 | 后续建议 |
| --- | --- | --- | --- |
| 指定 Document 历史污染内容仍在 | 浏览器打开该 doc 仍会看到旧污染正文 | 不阻塞新生成链路修复；阻塞该 doc 内容恢复 | 由用户决定恢复到空白旧 revision、手工改正文，或单独写清理/重建任务 |

### 11. 上线建议 / 是否可发布

- 是否建议发布: 建议发布到后端。
- 发布条件: 已部署；后端 healthy，system skill seed 已刷新。
- 灰度建议: 已用临时干净 Document 触发继续润色验证通过。
- 监控观察点: 新 Proposal 首段、Revision 首段、用户反馈中是否仍出现“好的/以下是/I will”或“文档润色分析报告”。

### 12. 后续待办

- 需要时单独处理历史污染 Document。

### 13. 最终结论

- 本次任务是否闭环: 新生成链路已闭环，已部署并通过 live 干净文档症状级验证。
- 未闭环范围: 指定历史污染 Document 的正文恢复不在本任务自动修改范围内，需要单独决策。
