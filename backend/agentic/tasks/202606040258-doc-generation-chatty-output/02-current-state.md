# 02 现状分析

## 文档信息

- Task ID: 202606040258-doc-generation-chatty-output
- 需求标题: 修复 Doc Workbench 生成内容混入对话式前缀
- 日期: 2026-06-04
- 负责人: Codex

## 1. 当前实现位置

### 1.1 代码位置

- 入口: `POST /doc-creation/plans/:id/generate`
- 关键服务: `pkg/api/doccreation/service.go` 的 `GeneratePlan`
- 关键 agent runner: `pkg/api/doccreation/agent_runner.go` 的 `EngineDocAgentRunner.RunDocCreation`
- 关键页面: `web/app/src/components/doc-workbench/useDocCreationChat.ts`
- 配置位置: `internal/bootstrap/seed_skills.go` 的 `doc_creation_agent`

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `pkg/api/doccreation/service.go` | 生成 Proposal、构建 markdown patch、存 `preview_markdown` | 是 |
| `pkg/api/doccreation/service_test.go` | Doc creation 服务层测试，可注入 fake Doc Agent | 是 |
| `pkg/api/doccreation/agent_request_test.go` | Doc Agent input 契约测试，可验证 freeform goal 是否携带正文 | 是 |
| `internal/bootstrap/seed_skills.go` | system skill seed 与 prompt 输出契约 | 是 |
| `pkg/api/doccreation/agent_runner.go` | 组装 Doc Agent input，并把 agent session result 交给服务层 | 是 |
| `web/app/src/components/doc-workbench/useDocCreationChat.ts` | 继续细修时把上一版 Proposal 作为 goal 输入 | 否 |

## 2. 当前数据流 / 调用链

### 2.1 主链路

```text
用户在 DocAiRail 输入“继续润色”
  -> useDocCreationChat.createPlan(goal, target_document_id, operation_intent)
  -> POST /doc-creation/plans/:id/generate
  -> Service.GeneratePlan
  -> DocAgentRunner.RunDocCreation
  -> agent session.Result
  -> proposal.preview_markdown
  -> DocCanvas Live Preview / applyProposal
  -> Document markdown + Revision
```

### 2.2 关键调用说明

- `EngineDocAgentRunner.RunDocCreation` 将 `session.Result` trim 后作为 `DocAgentResult.PreviewMarkdown`。
- `Service.GeneratePlan` 在有 agent result 时直接用 `agentResult.PreviewMarkdown` 覆盖 rule-based preview。
- `buildMarkdownPatchForProposal` 对 `rewrite_document` 构造 `replace_document` patch，patch markdown 来自 `preview`。
- 前端 Live Preview 只是展示 `proposal.preview_markdown`，接受后后端应用同一结构化 patch。

## 3. 当前实现机制

### 3.1 功能行为

- 无真实 Doc Agent runner 时，后端使用 rule-based preview。
- 有真实 Doc Agent runner 时，服务层信任 agent 输出，将它保存为 Proposal preview。
- `doc_creation_agent` seed prompt 当前要求“先形成结构化创作计划，再产出可审查的文档修改建议”，config output shape 也是“创作计划/修改建议/证据摘要”。

### 3.2 关键逻辑

- 生成后处理只补图表块和引用脚注，不清理聊天式前缀。
- `replace_range` 另有专用 skill 和越界冲突保护；本问题是整文生成/继续润色。
- Agent freeform 路径只把 `input["goal"]` 传给 LLM；`document` JSON 会落库但不会自动进入模型上下文。
- 非 `replace_range` 的整文路径当前没有把目标 Document 的 Markdown 拼入 `goal`，导致“继续润色”这类请求缺少被润色的正文。

### 3.3 已有保护/约束

- Proposal 有状态机与 base revision 冲突保护。
- Apply 优先使用结构化 `markdown_patch`，不会依赖前端传回内容。
- 选区精修已有“不输出好的/以下是”的专用 prompt，但整文 `doc_creation_agent` 缺少同等约束。

## 4. 已知问题

- 假设 H1: agent 返回值被原样存入 Proposal，缺少最终 markdown 边界清理。预测：fake runner 返回 chatty preamble 时，当前测试 seam 可复现 `proposal.preview_markdown` 含该前缀。
- 假设 H2: `doc_creation_agent` prompt 诱导输出“计划+建议+证据摘要”，而不是只输出最终 Document markdown。预测：seed prompt 中不存在“只输出最终 markdown/禁止好的以下是”等硬规则。
- 假设 H3: 前端继续细修把上一版污染内容带入新的 goal，只会放大污染。预测：第一次生成只要 agent 输出 chatty 内容，后端就会污染；前端不是必要条件。
- 假设 H4: Live Preview 或 Apply 不是根因。预测：污染在 `proposal.preview_markdown` 和 `markdown_patch` 构造时已经存在。
- 假设 H5: 整文 freeform agent 没拿到当前文档正文，只拿到短 goal，导致模型凭空生成“润色分析报告”。预测：`RunSkillGlobal` 只取 `input["goal"]`，而 `docAgentInput` 的非 `replace_range` 路径没有把 `document.markdown` 拼入 goal。

## 4.1 现场复测补充证据

- 2026-06-04 live 复测时，首次从修复 worktree 部署导致 `/app/.api_key` 被挂成目录，实际生成落回 `generated_by=doc_creation_rule_based` 与 `session_id=NULL`，只能证明规则占位路径。
- 改用主仓库 compose 重启同一 server 容器后，`/app/.api_key` 正确挂到 `code-scalpel/.api_key`，live 生成变为 `generated_by=doc_creation_agent` 且 `session_id` 非空。
- 同次 agent 生成的 Proposal 无“好的/遵照您的指示/我将”前缀，也无 `Doc Creation MVP` 规则占位，但 preview 以 `# 文档润色分析报告` 开头，仍不是直接可接受的润色后全文。
- DB 证据显示该 agent session 的 `input.document.markdown` 是历史污染后的正文；更关键的是 `pkg/agent/engine.go` 的 `RunSkillGlobal` 只把 `goal` 传给 freeform loop，因此整文路径必须主动把正文和输出边界拼入 goal。

## 5. 与本次需求相关的内容

### 5.1 相关模块

- Doc Workbench 生成 Proposal 服务层。
- System skill seed。

### 5.2 相关接口

- `POST /api/v1/doc-creation/plans/:id/generate`

### 5.3 相关配置

- `doc_creation_agent` 的 prompt 与 output shape。

### 5.4 相关表结构 / 存储结构

- `document_change_proposals.preview_markdown`
- `document_change_proposals.patch_json`
- `document_revisions.markdown_snapshot`

## 6. 上下游影响

### 6.1 上游依赖

- Agent engine 的 freeform session result。
- system skill seed 刷新机制。

### 6.2 下游影响

- DocCanvas diff/Live Preview。
- ApplyProposal 生成 Revision。
- Export to Space / Publish 后续使用的 markdown 内容。

## 7. 现状结论

- 当前方案是否满足需求: 不满足。
- 主要缺口: 服务层把 agent 的对话式完整回复当作最终 Document markdown；整文生成 skill prompt 没有硬性纯 markdown 输出契约；整文 freeform goal 没携带当前 Markdown 正文，导致模型凭空生成报告。
- 后续设计重点: 在服务层做窄范围确定性清理，强化 prompt，并让整文 goal 显式携带当前文档正文和“只输出改写后全文”的边界；以服务层 fake runner 与 agent input 契约测试锁住回归。
