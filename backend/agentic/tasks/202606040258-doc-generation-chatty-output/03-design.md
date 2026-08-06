# 03 方案设计

## 文档信息

- Task ID: 202606040258-doc-generation-chatty-output
- 需求标题: 修复 Doc Workbench 生成内容混入对话式前缀
- 日期: 2026-06-04
- 负责人: Codex

## 1. 设计目标

- 让整文生成/继续润色的 Proposal preview 只包含最终 markdown 内容。
- 保持 API schema、数据库 schema 和前端交互不变。
- 以后端服务层测试覆盖真实污染路径。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 只改 `doc_creation_agent` prompt，要求只输出最终 markdown | 改动小 | 仍完全信任模型，无法兜住偶发聊天包装 | 部分采用 |
| B | 服务层对整文 agent preview 做窄范围 chatty preamble 清理，并同步强化 prompt | 有确定性保护，回归测试可锁住 | 需谨慎避免误删合法首段 | 采用 |
| C | 改 agent 输出为 JSON `{preview_markdown}` 后解析 | 契约最强 | 涉及 agent harness/output parser，超出最小修复 | 不采用 |
| D | 前端 Live Preview 隐藏对话前缀 | 改动表面快 | 接受 Proposal 后仍污染 Revision，根因未修 | 不采用 |
| E | 非选区整文路径把当前 Markdown 与“只输出改写后全文”的边界拼入 freeform goal | 修复 live 复测中“只生成分析报告”的剩余症状 | goal 变长，需要截断控制 | 采用 |

## 3. 最终方案

### 3.1 方案说明

- 在 `GeneratePlan` 使用 agent preview 前，对非 `replace_range` 的整文 preview 执行 `stripDocAgentConversationalPreamble`。
- 清理只在“开头命中明确聊天式短语”且“后文存在 markdown 结构边界（如 ATX heading）”时生效。
- `replace_range` 保持现有专用 skill 与越界保护，不套整文清理。
- 非 `replace_range` 的整文路径显式构造 `goal`：包含用户修改要求、当前文档 Markdown、操作意图和输出边界；要求只输出修改后的完整 Markdown 文档，不输出分析报告/建议清单/聊天说明。
- 更新 `doc_creation_agent` seed prompt：它不是聊天回复器，只能输出应用后的完整 markdown；禁止问候、确认语、计划说明、执行说明、代码围栏包装。
- 新增服务层测试：fake runner 返回截图同类前缀 + 正文，断言 Proposal preview 从正文 heading 开始，且不含“好的/遵照您的指示/我将”。
- 新增 agent input 契约测试：非选区整文 `goal` 必须包含当前 Markdown、用户修改要求和“只输出修改后的完整 Markdown 文档”边界，避免 freeform loop 只拿短指令凭空写报告。

### 3.2 选择理由

- 污染进入数据真源的位置在后端 Proposal 生成链路，服务层是正确 seam。
- prompt 强化降低概率，服务层清理保证确定性；goal 显式携带正文使模型有可改写的输入。
- 不改 schema 和 API，对现有前端透明。

## 4. 实施切片（Vertical Slices）

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | 建立失败回归测试 | AFK | — | US-1, US-2, US-3 | `go test ./pkg/api/doccreation -run TestGeneratePlanStripsDocAgentConversationalPreamble` 先失败 |
| S-2 | 服务层清理整文 agent preamble | AFK | S-1 | US-1, US-2 | 同一测试通过；现有 clean preview 测试通过 |
| S-3 | 强化 system skill 输出契约 | AFK | S-2 | US-2, US-3 | 静态检查 seed prompt 含禁止聊天包装规则；包测试通过 |
| S-4 | 修复整文 freeform goal 缺正文 | AFK | live 复测证据 | US-1, US-2, US-3 | `go test ./pkg/api/doccreation -run TestDocAgentInputBuildsFullDocumentGoalForRewrite` 先失败后通过 |
| S-5 | 本地回归、部署与闭环文档 | AFK | S-1/S-2/S-3/S-4 | 全部 | `go test ./pkg/api/doccreation`，live API 生成验证 |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码（模块/接口级） | Proposal preview 后处理 | 对整文 agent 输出移除明确聊天式开场白 |
| 代码（模块/接口级） | Doc Agent input 构造 | 非选区整文 freeform goal 携带当前文档正文和输出边界 |
| 代码（测试） | 服务层回归测试 | 使用 fake Doc Agent runner 复现用户截图症状 |
| 代码（测试） | Agent input 契约测试 | 锁住整文 goal 必须包含正文 |
| 配置 | system skill prompt | 收紧 `doc_creation_agent` 输出契约 |
| 文档 | task docs | 记录诊断、设计、验证和交付 |

## 6. 接口 / 数据结构 / 配置变更

### 6.1 接口变更

- 路径: `POST /doc-creation/plans/:id/generate`
- 请求: 不变。
- 响应: schema 不变；`proposal.preview_markdown` 内容质量改善。
- 兼容性: 向后兼容。

### 6.2 数据结构变更

- 无。

### 6.3 配置变更

- `doc_creation_agent` system skill seed prompt 更新；后端重启后刷新 system skill。

## 7. 兼容性影响

- 向后兼容: 是，旧 Proposal 与旧 Revision 不被迁移。
- 前端兼容: 是，前端继续读取同一字段。
- 数据兼容: 是，无 schema 变更。
- 部署兼容: 需要后端服务重新部署/重启后生效。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| 清理误删合法导语 | 文档首段丢失 | 仅匹配明确聊天短语，且只切到后续 heading | 观察新 Proposal 首段 |
| 模型输出新的包装变体 | 小概率复发 | prompt 明确禁止，清理规则覆盖中英常见短语 | 用户反馈/Proposal 抽样 |
| goal 过长 | LLM 调用变慢或截断 | 后端只把当前 markdown 放入一次，并保留后续可加截断 seam | agent session 失败率、生成耗时 |
| 历史污染仍存在 | 现场旧文档仍显示污染 | 本任务说明不迁移历史数据 | 需要另行清理指定文档 |

## 9. 回滚方案

### 9.1 回滚条件

- 新生成 Proposal 出现合法内容被错误截断。
- 服务层测试或构建在目标环境失败。

### 9.2 回滚步骤

1. 回滚本任务 commit。
2. 重启后端，使 system skill prompt 回到上一版本。
3. 对已生成但错误截断的 Proposal 选择 reject 并重新生成。

### 9.3 回滚影响

- 回滚后聊天式前缀污染风险恢复。
- 无数据库结构回滚。

## 10. 验证方案

### 10.1 构建验证

- 运行 Go 包测试覆盖编译。

### 10.2 测试验证

- `go test ./pkg/api/doccreation -run TestGeneratePlanStripsDocAgentConversationalPreamble`
- `go test ./pkg/api/doccreation -run TestDocAgentInputBuildsFullDocumentGoalForRewrite`
- `go test ./pkg/api/doccreation`

### 10.3 冒烟验证

- 如可安全启动本地后端/前端，可用 Workbench Doc smoke 或浏览器验证。
- 如无法部署到现场 URL，交付中明确父任务需部署后对现场 URL 重跑真实浏览器验证。

### 10.4 监控观察点

- 新 Proposal 的 `preview_markdown` 是否仍出现“好的”“以下是”“I will”等开场。
- 新 Proposal 是否仍以“文档润色分析报告/优化建议”这类分析报告标题开头。
- 用户接受 Proposal 后 Revision 首段是否为正文标题或正文内容。

## 11. 设计结论

- 是否可实施: 是。
- 实施边界: 限于 Doc creation 后端服务层、agent input 构造、seed prompt、对应测试和任务文档。
- 需补充事项: 历史已污染 Document 清理不在本任务范围内。
