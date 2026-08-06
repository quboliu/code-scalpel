# 交付总结与闭环

## 变更说明

### 改了什么

将 QA 问答系统从「简单 text-to-Cypher + 原始表格展示」重构为业界标准的「Agentic ReAct Tool-Use Loop」架构。

### 为什么这么改

原系统存在三个致命缺陷：
1. LLM 在 Cypher 执行前生成回答，根本看不到查询结果
2. 前端不传对话历史，追问没有上下文
3. 已有的 19+ Agent 分析工具完全没被 QA 利用

### 核心架构变化

**Before**: 用户提问 → LLM 生成 Cypher → 执行 → 原始表格展示（LLM 看不到结果）

**After**: 用户提问 → RAG 预加载 → ReAct 循环（LLM 自主选择工具 → 执行 → 观察结果 → 继续或停止）→ LLM 综合推理生成深度回答

### 改动的文件

| 文件 | 操作 |
|------|------|
| `pkg/rag/agent_qa.go` | 新增 ~480 行，AgentQAPipeline 核心 |
| `pkg/api/graph/service.go` | 修改，集成 AgentQAPipeline |
| `pkg/api/graph/handler.go` | 修改，SSE 事件扩展 |
| `pkg/api/router.go` | 修改，组装管线 |
| `web/app/src/lib/api.ts` | 修改，传递对话历史 |
| `web/app/src/app/(dashboard)/codesets/[id]/qa/page.tsx` | 修改，SSE 流式 + 工具步骤 UI |

## 闭环验收

### 需求完成情况

- [x] ReAct tool-use loop 对标业界标准（ChatGPT/Claude Code）
- [x] 19+ 分析工具复用，无需重复实现
- [x] 对话历史完整传递（前端 → 后端 → LLM）
- [x] SSE 实时推送工具执行步骤
- [x] 综合推理回答（非原始表格）
- [x] Go 构建通过
- [x] TypeScript 类型检查通过

### 兼容性

- QARequest/QAResponse DTO 向后兼容（history 字段原本就存在，只是前端没传）
- 当 AgentQAPipeline 未配置时，自动降级到 RAG pipeline 或 text-to-Cypher
- 前端 SSE 事件处理向后兼容，未知事件被忽略

### 遗留问题

- 需要实际部署验证 LLM Planner 在真实场景下的工具选择质量
- AgentQAMaxSteps 设为 8，可能需要根据实际体验调整

### 回滚方案

删除 `pkg/rag/agent_qa.go`，恢复 `service.go` 中 `AskQuestion` 的旧分支逻辑即可。AgentQAPipeline 未注入时自动降级。
