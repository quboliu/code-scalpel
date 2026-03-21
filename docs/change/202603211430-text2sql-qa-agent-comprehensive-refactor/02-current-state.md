# 现状分析：Text2SQL / QA / Agent 综合治理

## 当前功能实现位置

### Agent 模块 (`pkg/agent/`)
- `engine.go` (371行)：ReAct 循环主引擎，策略模式和自由模式执行
- `planner.go` (162行)：LLM 驱动的工具选择决策
- `executor.go` (319行)：19+ 个工具的 Neo4j 查询执行层
- `synthesizer.go` (61行)：最终报告的 LLM 综合生成
- `types.go` (112行)：核心类型定义
- `strategy.go` (159行)：5 个预定义分析策略
- `session.go` (128行)：PostgreSQL 会话持久化
- `broadcaster.go` (93行)：SSE 实时事件流

### QA 模块 (`pkg/api/graph/` + `pkg/rag/`)
- `pkg/api/graph/service.go:880-1037`：QA 业务逻辑（RAG 路径 + Legacy 回退）
- `pkg/api/graph/handler.go:295-377`：QA HTTP 端点
- `pkg/rag/pipeline.go`：RAG 流水线编排
- `pkg/rag/retriever.go`：混合检索（向量 + 图邻居）
- `pkg/rag/context.go`：上下文组装

### Neo4j 层 (`pkg/graph/neo4j/`)
- `client.go`：Cypher 执行、Schema 获取、向量搜索
- `analysis.go`：30+ 分析函数（Agent 工具和 Analysis API 共用）

## 未提交改动分析（关键）

当前工作区有 7 个未提交文件的修改，这些改动正在解决部分已知问题：

### 已部分完成的改进
1. **ToolInfo 结构体** (`types.go`)：新增带描述的工具信息类型 ✅ 定义完成
2. **tool_args 格式** (`types.go`)：从 `string` 改为 `json.RawMessage` ✅ 类型修改完成
3. **ListToolInfos** (`engine.go`)：引擎调用新接口获取工具信息 ✅ 调用修改完成
4. **Planner 提示词** (`planner.go`)：格式改善、旧格式兼容 ✅ 基本框架完成
5. **FileContentProvider** (`executor.go`)：文件内容获取接口 ✅ 接口定义完成
6. **get_source_code 工具** (`executor.go`)：源码获取工具 ✅ 执行逻辑完成
7. **search_entities 工具** (`executor.go` + `analysis.go`)：实体搜索工具 ✅ 执行逻辑完成

### 尚未完成的部分
1. **ToolInfo 的实际内容**：`ListToolInfos()` 方法需要为每个工具填充 Description/Args/Example/Returns
2. **Planner few-shot 示例**：提示词中缺少正确的工具调用示例
3. **Strategy 名称/描述纠正**：仍在超卖能力
4. **QA Schema 增强**：`GetGraphSchema()` 仍然只返回标签和关系类型名
5. **Cypher 验证层**：无生成后验证
6. **History 截断优化**：仍然是 2000/4000 字符硬截断

## 关键代码路径

### Agent 自由模式执行流
```
用户请求 → handler.Ask() → engine.RunAsk()
  → 创建 Session (pending)
  → 后台 goroutine: executeFreeForm()
    → 循环（最多 maxSteps 轮）:
      1. planner.Plan(goal, history, tools) → LLM 选择工具
      2. 解析 JSON → plannedAction{done, tool_name, tool_args, reasoning}
      3. executor.Execute(toolName, argsJSON) → Neo4j 查询结果
      4. 记录步骤到 DB + 广播 SSE 事件
      5. 追加到 history
    → synthesizer.Synthesize(goal, history, prompt) → Markdown 报告
    → 更新 Session 状态
```

### QA 请求流
```
用户问题 → handler.AskQuestion() → service.AskQuestion()
  → 如果 RAG pipeline 可用:
    → pipeline.Answer(question, projectID)
      → retriever.Retrieve() → 向量检索 + 图扩展
      → assembler.Assemble() → 组装代码上下文
      → LLM 生成回答 + Cypher
      → 提取 Cypher → 执行 → 返回
  → 否则（Legacy）:
    → askQuestionCypherOnly()
      → GetGraphSchema() → 动态 Schema
      → LLM 生成 Cypher
      → 提取 Cypher → 执行 → 返回
```

## 已知问题汇总

| 编号 | 模块 | 问题 | 严重度 | 未提交改动是否已修 |
|------|------|------|--------|-------------------|
| T1 | Agent | Planner 工具列表无描述 | 高 | 部分（框架有，内容空） |
| T2 | Agent | tool_args 嵌套 JSON 字符串 | 高 | 是（已改 RawMessage + 兼容） |
| T3 | Agent | 缺少 get_source_code 工具 | 高 | 是（执行逻辑完成） |
| T4 | Agent | 缺少 search_entities 工具 | 高 | 是（执行逻辑完成） |
| T5 | Agent | History 截断过度 | 中 | 否 |
| T6 | Agent | 策略描述超卖 | 中 | 否 |
| T7 | Agent | Synthesizer 无结构化模板 | 中 | 否 |
| T8 | QA | Schema 描述信息量不足 | 高 | 否 |
| T9 | QA | 无 Cypher 生成后验证 | 中 | 否 |
| T10 | QA | 错误处理粗糙 | 中 | 否 |
