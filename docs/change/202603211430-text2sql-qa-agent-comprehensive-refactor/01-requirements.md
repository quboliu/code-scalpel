# 需求分析：Text2SQL / QA / Agent 综合治理

## 需求背景

Code Scalpel 项目中 Text2SQL（图查询）、QA（问答）、Agent（智能分析）三大功能存在严重的功能边界模糊、技术实现不到位的问题。当前有五套并存的查询系统，底层执行相同的 Neo4j 查询但各自封装，导致用户体验混乱、维护成本高。同时 Agent 的 Planner 提示词质量差、工具描述缺失、QA 缺乏对话上下文等技术短板严重制约了产品质量。

## 目标

1. **Agent 模块技术精度提升**：完成未提交改动的收尾和验证（ToolInfo、tool_args 格式修复、get_source_code/search_entities 工具）
2. **Agent Planner 提示词质量提升**：补充完整的工具描述、参数说明、few-shot 示例、思维链引导
3. **QA 模块增强**：增强 Schema 描述信息量、添加 Cypher 生成后验证、改善错误处理
4. **Agent 策略名称纠正**：根据实际工具能力重新定义策略名称和描述，避免超卖
5. **History 截断优化**：提升 Agent 执行过程中的数据保留质量

## 非目标

- 前端入口统一（属于前端重构，不在本次范围）
- Agent + Generation 系统合并（架构级别改动，后续迭代）
- Embedding 自动化（依赖外部服务配置，后续迭代）
- QA 对话上下文（需要前后端联动，后续迭代）
- 成本控制和 token 追踪（后续迭代）

## 输入输出

- 输入：当前代码库中 `pkg/agent/`、`pkg/rag/`、`pkg/api/graph/`、`pkg/graph/neo4j/` 的代码
- 输出：修复和增强后的代码 + 构建验证 + 测试验证

## 影响范围

- `pkg/agent/` — engine, planner, executor, types, strategy, synthesizer
- `pkg/graph/neo4j/analysis.go` — SearchEntities 方法
- `pkg/api/router.go` — Agent 初始化
- `pkg/api/graph/service.go` — QA Schema 增强、Cypher 验证

## 约束条件

- 必须保持 API 向后兼容（不改变现有接口签名）
- 不引入新的外部依赖
- 必须通过编译和现有测试

## 风险点

- Planner 提示词修改可能影响 LLM 输出格式的稳定性
- tool_args 格式变更需要兼容旧格式（已在 planner.go 中有兼容代码）
- Strategy 重命名会影响前端已保存的策略引用

## 验收标准

1. `go build ./...` 编译通过
2. `go test ./pkg/agent/...` 测试通过
3. 所有 Agent 工具都有完整的 ToolInfo（Name, Description, Args, Example, Returns）
4. tool_args 使用 json.RawMessage 而非 string，且兼容旧格式
5. get_source_code 和 search_entities 工具实现完整且有工具描述
6. Planner 提示词包含工具描述、参数说明、few-shot 示例
7. Strategy 名称准确反映实际能力
8. QA 的 Schema 描述包含属性信息和示例查询
9. Cypher 生成后有基本验证（LIMIT 强制、复杂度检查）
