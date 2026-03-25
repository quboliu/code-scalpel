# 方案设计

## 最终方案：Agentic Tool-Use Loop（业界标准）

### 架构对标

| 产品 | 模式 |
|------|------|
| ChatGPT | Function Calling → 工具执行 → 结果推理 → 循环 |
| Claude Code | Tool Use → 执行 → 推理 → 循环 |
| 本方案 | ReAct Loop → 工具选择 → 执行 → 观察 → 循环 → 综合推理 |

### 新数据流

```
用户提问 + 完整对话历史
  ↓
RAG 三路检索（预加载上下文，注入系统提示）
  ↓
ReAct 循环（最多 8 轮）：
  ├→ LLM Planner 决策：选择工具 or 宣布完成
  ├→ 执行工具（19+ 分析工具）
  ├→ 收集结果 → 注入下一轮 Planner 上下文
  └→ SSE 实时推送 thinking/tool_start/tool_result 事件
  ↓
LLM 综合推理：基于所有工具结果 + RAG 上下文生成深度回答
  ↓
SSE 流式输出最终回答
```

### 关键设计决策

1. **复用现有 Agent 工具体系**：直接使用 `agent.Neo4jToolExecutor`（19+ 工具），不重复实现
2. **独立 QA 编排层**：`pkg/rag/agent_qa.go` 有自己的 QA 专用 planner prompt，不修改 agent 包
3. **对话历史传递**：使用 `generation.CompletionProvider`（支持 History 字段），而非 agent.CompletionProvider
4. **SSE 事件扩展**：新增 `thinking`, `tool_start`, `tool_result`, `answering` 事件类型

### 变更文件清单

| 文件 | 操作 | 说明 |
|------|------|------|
| `pkg/rag/agent_qa.go` | 新增 | AgentQAPipeline - ReAct QA 引擎 |
| `pkg/api/graph/service.go` | 修改 | 集成 AgentQAPipeline，优先使用 |
| `pkg/api/graph/handler.go` | 修改 | SSE 支持新事件类型 |
| `pkg/api/router.go` | 修改 | 组装 AgentQAPipeline |
| `web/app/src/lib/api.ts` | 修改 | qa/qaStream 传递 history |
| `web/app/src/app/(dashboard)/codesets/[id]/qa/page.tsx` | 修改 | SSE 流式 + 工具步骤展示 + 对话历史 |
