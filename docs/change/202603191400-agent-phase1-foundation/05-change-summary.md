# 修改說明：Agent Phase 1 基礎能力

## 改了什麼

構建了 Agent 智能分析引擎的完整後端基礎設施，包括：

1. **數據模型**：`AgentSession`、`AgentStep` 兩張新表
2. **ReAct 推理引擎**：支持多輪 LLM 規劃 → 工具執行 → 觀察 → 綜合報告的循環
3. **工具執行器**：封裝 19 個 Neo4j 分析方法為 Agent 可調用的工具
4. **3 個預定義策略**：架構審查、變更影響、新人導讀
5. **5 個 REST API 端點**：分析觸發、自由提問、會話查詢、步驟查詢、取消
6. **Agent 配置**：3 個環境變量控制最大步驟數、步驟超時、總超時

## 為什麼這麼改

- 異步 goroutine 模式（方案 B）：平衡了實現複雜度和功能需求，避免長時間阻塞 HTTP 連接
- 復用現有 `CompletionProvider` 接口：通過適配器橋接，避免修改已有代碼
- 直接調用 `neo4jclient.Client` 方法：比通過 MCP 協議調用更高效，適合進程內使用
- 預定義策略 + 自由模式雙軌：策略模式降低 LLM 規劃風險，自由模式保留靈活性

## 改動了哪些文件

### 新增文件
| 文件 | 說明 |
|------|------|
| `internal/models/agent_session.go` | AgentSession 模型 |
| `internal/models/agent_step.go` | AgentStep 模型 |
| `pkg/agent/types.go` | Agent 類型定義和接口 |
| `pkg/agent/engine.go` | ReAct 推理引擎主邏輯 |
| `pkg/agent/planner.go` | LLM 規劃器 |
| `pkg/agent/executor.go` | Neo4j 工具執行器 |
| `pkg/agent/synthesizer.go` | 報告綜合器 |
| `pkg/agent/strategy.go` | 預定義分析策略 |
| `pkg/agent/session.go` | 會話 CRUD |
| `pkg/agent/engine_test.go` | 單元測試 |
| `pkg/api/agent/handler.go` | HTTP handler 和路由 |

### 修改文件
| 文件 | 說明 |
|------|------|
| `internal/config/config.go` | 新增 `AgentConfig` 配置段 |
| `pkg/api/router.go` | 新增 Agent 路由註冊和 LLM 適配器 |
| `cmd/server/main.go` | 新增 Agent 模型自動遷移 |

## 配置變更

新增 3 個環境變量（均有默認值，無需顯式配置）：

| 變量 | 默認值 | 說明 |
|------|--------|------|
| `AGENT_MAX_STEPS` | 20 | 單次分析最大步驟數 |
| `AGENT_STEP_TIMEOUT` | 30s | 單步工具執行超時 |
| `AGENT_MAX_TIMEOUT` | 5m | 整體分析超時 |

## 接口變更

新增 5 個 API 端點（純新增，不影響現有 API）：

| 方法 | 路徑 | 說明 |
|------|------|------|
| POST | `/api/v1/projects/:id/agent/analyze` | 策略分析 |
| POST | `/api/v1/projects/:id/agent/ask` | 自由提問 |
| GET | `/api/v1/agent/sessions/:session_id` | 查詢會話 |
| GET | `/api/v1/agent/sessions/:session_id/steps` | 查詢步驟 |
| POST | `/api/v1/agent/sessions/:session_id/cancel` | 取消會話 |
| GET | `/api/v1/agent/strategies` | 列出策略 |

## 數據變更

新增 2 張 PostgreSQL 表（GORM AutoMigrate 自動創建）：
- `agent_sessions`
- `agent_steps`

## 回滾預案

1. 回退代碼到 merge 前的 main commit
2. `DROP TABLE agent_steps; DROP TABLE agent_sessions;`
3. 無其他清理步驟

## 已知限制

1. Agent 功能依賴 DeepSeek API Key，未配置時 Agent 路由不會註冊
2. 自由提問模式（ask）的 LLM 規劃質量取決於 DeepSeek 模型能力
3. 尚無前端界面，僅支持 REST API 調用
4. 尚無 SSE/WebSocket 實時推送，需輪詢查詢進度
