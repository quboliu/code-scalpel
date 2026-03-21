# 方案设计：P1/P2/P3 综合改进计划

## 总体设计原则

1. **渐进式实施**：每个 P 级别独立可交付，每个功能点独立可验证
2. **向后兼容**：不破坏现有 API 接口签名
3. **最小必要改动**：只改需要改的代码，不做不必要的重构

---

## P1-1：前端 QA 入口统一

### 方案：将 graph-db 功能整合到 codesets 体系

**核心思路**：在 `/codesets/[id]/` 下新增缺失的 Tab（Explorer、Catalog、Analysis、Insights），将 graph-db 下的独特页面迁移过来，然后让 `/graph-db/*` 重定向到对应的 `/codesets/*` 路径。

#### 变更点

1. **codesets layout** (`web/app/src/app/(dashboard)/codesets/[id]/layout.tsx`)
   - 新增 Tab: Explorer、Catalog、Analysis、Query、Insights
   - 保留原有 Tab: Overview、Upload、Files、QA、Agent、Studio、Profile
   - 合并后的 Tab 顺序: Overview | Upload | Files | Graph | Explorer | Catalog | Analysis | QA | Query | Agent | Insights | Studio | Profile
   - 过多 Tab 时使用滚动或分组展示

2. **迁移页面**（从 graph-db 复制到 codesets 下）
   - `graph-db/[id]/explorer/` → `codesets/[id]/explorer/`
   - `graph-db/[id]/catalog/` → `codesets/[id]/catalog/`
   - `graph-db/[id]/analysis/` → `codesets/[id]/analysis/`
   - `graph-db/[id]/query/` → `codesets/[id]/query/`（codesets 下已有 QA 含 Cypher 控制台，需评估是否合并）
   - `graph-db/[id]/insights/` → `codesets/[id]/insights/`

3. **graph-db 重定向**
   - `/graph-db/[id]/*` 页面改为自动重定向到 `/codesets/[id]/*`
   - 保留 `/graph-db` 列表页暂不删除（后续可以移除）

4. **顶部导航** (`web/app/src/components/layout/top-navbar.tsx`)
   - 移除 "Graph DB" 导航项（或改为指向 codesets）

5. **QA 页面合并**
   - 保留 `codesets/[id]/qa/` 版本（功能更完整，含 Cypher 控制台）
   - 废弃 `graph-db/[id]/qa/` 版本

### 兼容性
- 所有后端 API 不变
- 前端 API 客户端不变（使用 projectId 调用，与路由无关）
- graph-db 用户通过重定向无感迁移

---

## P1-2：Agent execute_cypher 工具

### 方案：在 executor 中新增 execute_cypher case

#### 变更点

1. **`pkg/agent/executor.go`** — ListToolInfos() 新增：
   ```go
   {
       Name:        "execute_cypher",
       Description: "执行自定义只读 Cypher 查询。当预定义工具无法满足需求时使用。必须是只读查询。",
       Args: []ToolArgInfo{
           projectIDArg,
           reqArg("cypher", "string", "Cypher 查询语句（只读，禁止写操作）"),
           optArg("max_rows", "int", "最大返回行数，默认 50"),
       },
       Example: `{"project_id":"xxx","cypher":"MATCH (f:Function) WHERE f.project_id = $projectId AND f.name CONTAINS 'Handle' RETURN f.name, f.file LIMIT 20"}`,
   }
   ```

2. **`pkg/agent/executor.go`** — Execute() 新增 case：
   ```go
   case "execute_cypher":
       maxRows := getInt("max_rows", 50)
       if maxRows > 200 { maxRows = 200 }
       result, err = e.client.ExecuteCypherQuery(ctx, projectID, getString("cypher"), maxRows)
   ```

### 安全保障
- `ExecuteCypherQuery()` 内部已调用 `ValidateReadOnlyCypher()` 禁止写操作
- 结果行数上限 200
- `$projectId` 自动注入防止跨项目泄漏

---

## P2-1：QA 对话上下文

### 方案：扩展 QA 请求类型，支持携带历史消息

#### 变更点

1. **`pkg/api/graph/dto.go`** — QARequest 扩展：
   ```go
   type QARequest struct {
       Question string         `json:"question" binding:"required"`
       History  []QAMessage    `json:"history,omitempty"`
   }
   type QAMessage struct {
       Role    string `json:"role"`    // "user" 或 "assistant"
       Content string `json:"content"`
   }
   ```

2. **`pkg/api/graph/service.go`** — AskQuestion 签名扩展：
   - 接收 history 参数
   - 将 history 拼接到 LLM 的 UserPrompt 中（作为对话上下文）
   - Legacy 路径和 RAG 路径都支持

3. **`pkg/generation/provider.go`** — CompletionRequest 扩展：
   ```go
   type CompletionRequest struct {
       Model        string
       SystemPrompt string
       UserPrompt   string
       History      []Message  // 新增：对话历史
   }
   type Message struct {
       Role    string `json:"role"`
       Content string `json:"content"`
   }
   ```

4. **`pkg/generation/deepseek.go`** — Complete() 构建消息时包含 history

5. **`pkg/rag/pipeline.go`** — Answer() 接收并传递 history

### 兼容性
- history 字段为 omitempty，旧客户端不传不影响
- Message 格式遵循 OpenAI 标准

---

## P2-2：QA 真正流式输出

### 方案：将 CompletionProvider 接口扩展为支持流式，QA handler 直接调用

#### 变更点

1. **`pkg/generation/provider.go`** — 新增 StreamingProvider 接口：
   ```go
   type StreamCallback func(content string, done bool)
   type StreamingProvider interface {
       CompletionProvider
       CompleteStream(ctx context.Context, req CompletionRequest, cb StreamCallback) error
   }
   ```

2. **`pkg/api/graph/service.go`** — 新增 AskQuestionStream 方法：
   - 使用 StreamingProvider.CompleteStream()
   - 通过 callback channel 逐 token 推送

3. **`pkg/api/graph/handler.go`** — askQuestionSSE 重写：
   - 先发 retrieval 事件（sources）
   - 逐 token 发 delta 事件
   - 最后发 done 事件（cypher + rows）
   - 在流式过程中同时累积内容，结束后提取 Cypher 并执行

4. **`pkg/rag/pipeline.go`** — 新增 AnswerStream 方法

### 兼容性
- SSE 事件格式不变（retrieval → delta → done）
- 只是 delta 事件从一个变为多个
- JSON 端点不受影响

---

## P2-3：Embedding 自动化

### 方案：分析 Job 成功后异步触发 Embedding 创建

#### 变更点

1. **`pkg/worker/`** — Job 完成后触发：
   - 在分析 Job 设为 success 后，启动一个异步 goroutine
   - 调用 `neo4jClient.EnsureVectorIndex()` 确保索引存在
   - 调用 `neo4jClient.GetEntityTextsForEmbedding()` 获取待 embed 实体
   - 调用 `embeddingProvider.Embed()` 生成向量
   - 调用 `neo4jClient.WriteEmbeddings()` 写入 Neo4j
   - 分批处理（每批 100 个实体），不阻塞主流程

2. **配置要求**：
   - Worker 需要 Embedding API 配置（与 API server 相同）
   - 如果没有配置，跳过 embedding 步骤（不报错）

### 风险控制
- 异步执行，不影响分析主流程
- 失败只记录日志，不影响 Job 状态
- 分批处理避免内存压力

---

## P3-1：Agent + Generation 系统合并

### 方案：让 Generation 使用 Agent 作为上下文收集引擎

#### 变更点

1. 在 GenerationRun 中可选指定 Agent Strategy
2. Generation Worker 启动时先运行 Agent 收集上下文
3. Agent 结果作为 Generation 的输入传给 LLM
4. Generation 的版本管理和反馈机制保留

### 评估
- 改动面较大，需要修改 Generation Worker 的执行流程
- 建议作为独立迭代实施

---

## P3-2：成本控制

### 方案：在 LLM 调用层添加 token 计量

#### 变更点

1. **`pkg/generation/deepseek.go`** — Complete/CompleteStream 返回值增加 token 统计
2. **Agent Session** — 累加 session 级别 token 使用量
3. **QA Service** — 单次调用 token 记录
4. **配置** — 可选 per-session budget 上限

---

## P3-3：Agent 错误恢复

### 方案：在 executeToolStep 中添加单次重试

#### 变更点

1. **`pkg/agent/engine.go`** — executeToolStep 失败时：
   - 如果错误是临时性的（timeout、连接错误），自动重试一次
   - 如果是永久性错误（参数错误、工具不存在），直接记录失败
2. **Planner 提示词** — 加强错误后的替代方案引导

---

## 实施顺序

```
阶段 1 (P1):
  1.1 Agent execute_cypher 工具（后端，小改动）
  1.2 前端入口统一（前端重构）

阶段 2 (P2):
  2.1 QA 对话上下文（前后端联动）
  2.2 QA 真正流式输出（前后端联动）
  2.3 Embedding 自动化（后端 Worker）

阶段 3 (P3):
  3.1 Agent 错误恢复（后端小改动）
  3.2 成本控制（前后端）
  3.3 Agent + Generation 合并（架构级）
```

每个阶段完成后独立验证、独立提交。

## 回滚方案

- 每个功能点对应一个 commit，可独立 revert
- 前端重定向可立即关闭恢复原有路由
- 后端新增功能不影响旧功能
