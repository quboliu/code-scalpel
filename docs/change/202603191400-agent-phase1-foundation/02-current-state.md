# 現狀分析：Agent Phase 1 基礎能力

## 當前功能實現位置

### LLM 調用層
- `pkg/generation/provider.go`：定義 `CompletionProvider` 接口（Name/Available/Complete）
- `pkg/generation/deepseek.go`：DeepSeek 客戶端實現，支持同步和流式調用
- `internal/config/config.go`：`GenerationConfig` 管理 LLM 配置（BaseURL、APIKey、超時、溫度）

### MCP 工具層
- `pkg/mcp/server.go`：40+ 工具，全部委託給 `neo4jclient.Client` 方法
- 工具分類：導航（4）、依賴（3）、調用鏈（4）、影響（1）、類型（2）、數據流（2）、質量（3）、並發（1）、查詢（1）
- Agent 不需要通過 MCP 協議調用，可直接使用 `neo4jclient.Client` 方法

### 編排模式
- `pkg/generation/orchestrator.go`：`ExecuteRun` 方法展示了完整的工作流編排模式
  - 步驟錄制（`workflowStepRecorder`）
  - 事務性狀態管理（`SELECT FOR UPDATE`）
  - 錯誤恢復（defer 中的 `persistFailedRun`）
  - 上下文取消檢查

### 異步任務模式
- `pkg/queue/postgres_queue.go`：`SELECT FOR UPDATE SKIP LOCKED` 搶佔式任務隊列
- `pkg/worker/worker.go`：動態 Worker 池，心跳機制，進度更新
- PostgreSQL LISTEN/NOTIFY 用於任務通知和緩存失效

### API 模式
- `pkg/api/router.go`：Gin 路由，Service → Handler 分層
- 每個 Handler 通過 `RegisterRoutes(rg, authMiddleware)` 註冊路由
- `middleware.Auth` 提供 JWT 認證，`middleware.GetUserID(c)` 獲取當前用戶

### 數據模型
- `internal/models/`：13 個模型，使用 GORM + UUID 主鍵 + `gen_random_uuid()`
- `cmd/server/main.go`：`db.AutoMigrate()` 集中註冊所有模型

## 關鍵代碼路徑

### 請求處理流程
```
HTTP Request → Gin Router → Auth Middleware → Handler → Service → Domain Logic → Database/Neo4j
```

### Generation 執行流程（參考模式）
```
API 創建 Run → Processor 輪詢 claimNextRun → Orchestrator.ExecuteRun
  → loadExecutionData → resolveExecutionSelection → loadInsightSnapshot
  → buildEvidenceBundle → buildContextItems → generateArtifact → persist
```

### Agent 可複用的模塊
| 模塊 | 複用方式 |
|------|---------|
| `CompletionProvider` | Agent 推理引擎的 LLM 提供者 |
| `DeepSeekClient` | 直接複用，含流式支持 |
| `neo4jclient.Client` | Agent 工具執行層，直接調用分析方法 |
| `workflowStepRecorder` | 參考模式實現 Agent 步驟記錄 |
| `middleware.Auth` | Agent API 認證 |
| `middleware.GetUserID` | 獲取用戶 ID |

## 已知問題

1. `CompletionProvider` 接口在 `pkg/generation/` 包內，Agent 需要跨包引用
2. 當前無 Agent 相關的數據模型
3. 無異步 Agent 執行機制（但可參考 Generation Processor 的輪詢模式）

## 可能受影響的上下游

- **上游**：前端需要新增 Agent API 調用（Phase 1 暫不做前端）
- **下游**：Neo4j Client 方法無需修改，Agent 作為調用方使用
- **配置**：需新增 `AGENT_*` 系列環境變量
- **數據庫**：新增 2 張表，不影響現有表
