# 修改说明：Text2SQL / QA / Agent 综合治理

## 改了什么

### Agent 模块改动

1. **Planner 提示词增强** (`pkg/agent/planner.go`)
   - 添加了思维链引导（3 步思考过程）
   - 添加了 4 个 few-shot 示例（首步、中间步、深入步、完成步）
   - 增加工具使用建议（优先高信息量工具）

2. **History 截断优化** (`pkg/agent/planner.go`, `pkg/agent/synthesizer.go`)
   - Planner 历史截断从 2000 → 4000 字符，采用头尾保留策略（头 3000 + 尾 800）
   - Synthesizer 数据截断从 4000 → 8000 字符，采用头尾保留策略（头 6000 + 尾 1500）
   - 避免关键数据在截断中丢失

3. **Strategy 描述纠正** (`pkg/agent/strategy.go`)
   - `security_scan`: 描述改为"并发安全与依赖结构检查"，明确标注不涵盖运行时安全问题
   - `performance_audit`: 描述改为"结构复杂度与调用热点分析"，明确标注非运行时性能剖析
   - Synthesis 提示词相应更新，避免报告超卖

4. **测试兼容修复** (`pkg/agent/engine_test.go`, `pkg/agent/engine_recovery_test.go`)
   - 为 mockExecutor、panicExecutor、slowExecutor 添加 ListToolInfos() 方法

### QA 模块改动

5. **Schema 描述增强** (`pkg/graph/neo4j/client.go`)
   - GetGraphSchema() 返回内容增加：属性类型标注、kind 属性说明、exported 和 complexity 属性
   - 添加 5 个示例 Cypher 查询（查包、查函数、查调用、查接口实现、模糊搜索）

6. **QA System Prompt 增强** (`pkg/api/graph/service.go`)
   - buildQASystemPrompt() 添加 3 个示例查询（包内结构体、函数调用者、名字搜索）
   - 补充关系类型 IMPLEMENTS 和 IMPORTS
   - 明确 LIMIT 为必须包含的子句

7. **Cypher 验证层** (`pkg/api/graph/service.go`)
   - 新增 sanitizeGeneratedCypher()：自动为缺少 LIMIT 的查询添加 `LIMIT 50`
   - 新增 formatCypherError()：将 Neo4j 原始错误转换为中文用户友好提示
   - 应用于 RAG 路径和 Legacy 路径

## 改动文件清单

| 文件 | 改动类型 | 说明 |
|------|---------|------|
| pkg/agent/planner.go | 修改 | 提示词增强 + History 截断优化 |
| pkg/agent/synthesizer.go | 修改 | 数据截断优化 |
| pkg/agent/strategy.go | 修改 | 策略描述纠正 |
| pkg/agent/engine_test.go | 修改 | 测试兼容 |
| pkg/agent/engine_recovery_test.go | 修改 | 测试兼容 |
| pkg/graph/neo4j/client.go | 修改 | Schema 描述增强 |
| pkg/api/graph/service.go | 修改 | QA 提示词增强 + Cypher 验证层 |

## 是否有配置变更

无。

## 是否有接口变更

无新增或修改的 HTTP 接口。ToolExecutor 接口新增了 ListToolInfos() 方法（已在之前的未提交改动中完成）。

## 是否需要回滚预案

可通过 `git revert` 整体回滚。各阶段改动相互独立，也可按文件部分回滚。

## 已知限制

1. QA 对话上下文未实现（需前后端联动，后续迭代）
2. Embedding 自动化未实现（需外部服务配置）
3. Agent + Generation 系统合并未实现（架构级改动）
4. 成本控制和 token 追踪未实现
5. 前端入口统一未实现（属前端重构范围）
