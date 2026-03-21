# 需求分析：P1/P2/P3 综合改进计划

## 需求背景

在上一轮迭代（202603211430）中完成了 Agent/QA 的技术精度提升后，仍存在以下系统性问题需要解决：
- 前端两套导航入口造成用户困惑
- Agent 无法执行自定义 Cypher 查询
- QA 无对话上下文、无真正流式输出
- Embedding 不自动创建导致 RAG 路径不可用
- Agent 与 Generation 两套并行系统
- 无成本控制和错误恢复机制

## 目标清单

### P1（高优先级）
1. **前端 QA 入口统一**：将 `/graph-db/` 和 `/codesets/` 两套导航合并为一套统一的分析体验
2. **Agent execute_cypher 工具**：让 Agent 能执行自定义只读 Cypher 查询

### P2（中优先级）
3. **QA 对话上下文**：支持多轮追问，添加 conversation_id 和 history 参数
4. **QA 真正流式输出**：利用 DeepSeek 已有的 CompleteStream 能力实现逐 token 输出
5. **Embedding 自动化**：分析完项目后自动创建 embedding 索引

### P3（低优先级）
6. **Agent + Generation 系统合并**：让 Agent 成为 Generation 的执行引擎
7. **成本控制**：追踪 token 使用量，设置 budget 上限
8. **Agent 错误恢复**：工具执行失败时自动重试或换工具

## 非目标

- 不改变后端 API 路径（保持向后兼容）
- 不更换 LLM 提供商
- 不重写 Neo4j 查询层

## 影响范围

### 前端
- `web/app/src/app/(dashboard)/codesets/[id]/` — 统一入口重构
- `web/app/src/app/(dashboard)/graph-db/` — 逐步迁移到 codesets 体系
- `web/app/src/components/layout/top-navbar.tsx` — 导航更新
- `web/app/src/lib/api.ts` — API 客户端

### 后端
- `pkg/agent/executor.go` — execute_cypher 工具
- `pkg/api/graph/dto.go` — QA 请求类型扩展
- `pkg/api/graph/handler.go` — 流式输出重构
- `pkg/api/graph/service.go` — 对话上下文
- `pkg/generation/provider.go` — 流式接口
- `pkg/rag/pipeline.go` — 流式支持
- `pkg/worker/` — Embedding 自动化
- `pkg/agent/engine.go` — 错误恢复

## 约束条件

- 前端改动必须保持现有 API 端点兼容
- 后端新增功能不得破坏已有接口签名
- Embedding 自动化不得阻塞分析 worker 主流程
- 成本控制不得影响正常分析流程

## 验收标准

### P1
1. 前端统一入口：从 `/codesets/:id` 可以访问 Graph Explorer、Analysis、QA、Query、Agent 所有功能
2. graph-db 页面自动重定向到对应 codesets 页面
3. Agent execute_cypher 工具可执行只读 Cypher 并返回结果
4. 编译通过、测试通过

### P2
5. QA 支持携带 history 参数进行多轮对话
6. QA SSE 端点逐 token 输出（而非一次性输出整个回答）
7. 分析完成后自动触发 embedding 创建
8. 编译通过、测试通过

### P3
9. Generation 可通过 Agent 引擎执行
10. Session 级别的 token 使用量追踪
11. Agent 工具失败时自动重试一次
