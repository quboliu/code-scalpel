# 需求分析

## 需求背景

用户希望在平台上实现两个功能：
1. **LLM 智能问答**：基于知识图谱，用自然语言提问，LLM 自动生成 Cypher 查询、执行并回答
2. **图谱查询控制台**：暴露一个纯 Cypher 查询入口，用户可以直接编写和执行图数据库查询

两者结合的交互模式：LLM 先回答 + 展示生成的 Cypher，同时提供手动查询入口。

## 目标

- 新增 Q&A 页面，用户输入自然语言问题，LLM 生成 Cypher → 自动执行 → 用结果回答
- LLM 回答时同时展示生成的 Cypher（可复制、可编辑）
- 提供独立的 Cypher 查询编辑器，用户可手动编写查询并执行
- 查询结果以表格形式展示
- 查询安全：只允许只读操作，禁止 CREATE/DELETE/SET 等写操作

## 非目标

- 不引入向量数据库（第一期用图谱检索即可）
- 不做多轮对话记忆（每次独立问答）
- 不做查询结果的图谱可视化渲染（表格即可）
- 不修改现有的图谱可视化页面

## 输入输出

### LLM 问答
- 输入：自然语言问题（如"Package cmd/compile 有哪些 Struct？"）
- 输出：LLM 回答文本 + 生成的 Cypher 语句 + 查询结果数据

### Cypher 查询
- 输入：Cypher 语句
- 输出：查询结果（列名 + 行数据）

## 影响范围

- `pkg/graph/neo4j/client.go` — 新增安全 Cypher 执行方法
- `pkg/api/graph/handler.go` + `service.go` + `dto.go` — 新增 API 端点
- `web/app/src/lib/api.ts` — 新增前端 API 调用
- `web/app/src/app/(dashboard)/projects/[id]/qa/page.tsx` — 新增 Q&A 页面

## 约束条件

- Cypher 执行必须只读，禁止写操作
- 查询结果行数限制（最多 200 行）
- LLM 调用复用现有 DeepSeek provider
- 查询必须限定 project_id 范围

## 风险点

- LLM 生成的 Cypher 可能语法错误 → 需要优雅处理错误并展示给用户
- LLM 生成的 Cypher 可能包含写操作 → 后端必须强制只读校验
- 大结果集 → 限制返回行数

## 验收标准

1. 用户输入自然语言问题，LLM 返回回答 + Cypher
2. 生成的 Cypher 可复制、可在查询编辑器中编辑执行
3. 手动 Cypher 查询正确返回结果
4. 写操作 Cypher 被拒绝并提示
5. 查询结果以表格展示
6. 页面有从项目详情页的入口
