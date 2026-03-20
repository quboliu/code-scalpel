# 方案設計：Agent Phase 1 基礎能力

## 候選方案對比

| 方案 | 描述 | 優點 | 缺點 |
|------|------|------|------|
| A: 內嵌引擎 | Agent 引擎直接在 API 進程中同步執行 | 簡單、無額外基礎設施 | 阻塞 HTTP 連接，不支持長時間任務 |
| B: 異步引擎 | Agent 引擎在 goroutine 中異步執行，API 立即返回會話 ID | 支持長時間任務，前端輪詢進度 | 需管理 goroutine 生命週期 |
| C: Worker 模式 | Agent 任務入隊，由獨立 Worker 進程消費 | 可獨立擴展、進程隔離 | 增加部署複雜度，Phase 1 不需要 |

## 最終方案：B（異步引擎）

**選擇理由**：
- 複雜分析可能需要 10-30 秒（多輪 LLM + 圖譜查詢），不適合同步阻塞
- Phase 1 規模不需要獨立 Worker 進程，goroutine 足夠
- 前端可通過輪詢 `GET /agent/sessions/:id` 獲取進度
- 未來可平滑遷移到 Worker 模式

## 變更點清單

### 1. 數據模型（`internal/models/`）

**新增 `agent_session.go`**：
```go
type AgentSession struct {
    ID          uuid.UUID        // 主鍵
    ProjectID   uuid.UUID        // 關聯項目
    UserID      uuid.UUID        // 發起用戶
    TaskType    string           // analyze / ask
    Strategy    string           // architecture_review / change_impact / onboarding / free
    Input       string           // JSONB：用戶輸入（query、options）
    Status      AgentStatus      // pending → running → success / failed / cancelled
    Result      string           // JSONB：最終結果（markdown 報告）
    ErrorMsg    string           // 錯誤信息
    StepCount   int              // 已執行步驟數
    CreatedAt   time.Time
    CompletedAt *time.Time
}
```

**新增 `agent_step.go`**：
```go
type AgentStep struct {
    ID          uuid.UUID
    SessionID   uuid.UUID        // 關聯會話
    StepNumber  int              // 步驟序號
    StepType    string           // reason / act / observe / synthesize
    ToolName    string           // 調用的工具名（act 步驟）
    ToolInput   string           // JSONB：工具參數
    ToolOutput  string           // JSONB：工具返回
    Reasoning   string           // LLM 推理說明
    DurationMs  int              // 耗時毫秒
    Status      string           // pending → running → success / failed
    CreatedAt   time.Time
}
```

### 2. 配置（`internal/config/`）

**新增 `AgentConfig`**：
```go
type AgentConfig struct {
    MaxSteps    int           // AGENT_MAX_STEPS, default 20
    StepTimeout time.Duration // AGENT_STEP_TIMEOUT, default 30s
    MaxTimeout  time.Duration // AGENT_MAX_TIMEOUT, default 5m
}
```

### 3. Agent 引擎（`pkg/agent/`）

**包結構**：
```
pkg/agent/
├── types.go        -- 類型定義
├── engine.go       -- ReAct 推理循環主入口
├── planner.go      -- LLM 規劃（生成工具調用計劃）
├── executor.go     -- 工具執行器（調用 neo4jclient 方法）
├── synthesizer.go  -- 結果綜合（生成最終報告）
├── strategy.go     -- 預定義分析策略
└── session.go      -- 會話 CRUD
```

**ReAct 循環**：
```
Input → [Planner: LLM 規劃下一步] → [Executor: 執行工具] → [觀察結果]
  ↑                                                              │
  └──────────── 未完成？繼續循環 ←──────────────────────────────┘
                 已完成？→ [Synthesizer: 生成報告] → 返回結果
```

**策略模式**：預定義策略提供初始工具調用序列，LLM 可根據中間結果動態調整。

### 4. API 端點（`pkg/api/agent/`）

| 方法 | 路徑 | 說明 |
|------|------|------|
| POST | `/api/v1/projects/:id/agent/analyze` | 觸發策略分析 |
| POST | `/api/v1/projects/:id/agent/ask` | 自由提問 |
| GET | `/api/v1/agent/sessions/:id` | 查看會話 |
| GET | `/api/v1/agent/sessions/:id/steps` | 查看步驟 |
| POST | `/api/v1/agent/sessions/:id/cancel` | 取消會話 |

### 5. 路由註冊

在 `router.go` 的 `registerV1Routes` 中新增：
```go
agentService := agent.NewService(r.db, r.cfg, r.neo4jClient)
agentHandler := agentapi.NewHandler(agentService)
agentHandler.RegisterRoutes(rg, authMiddleware)
```

### 6. 自動遷移

在 `cmd/server/main.go` 的 `AutoMigrate` 中新增：
```go
&models.AgentSession{},
&models.AgentStep{},
```

## 接口/數據結構變更

### 新增 API 請求體

```json
// POST /projects/:id/agent/analyze
{
  "strategy": "architecture_review",
  "options": {
    "focus": "coupling",
    "output_language": "zh"
  }
}

// POST /projects/:id/agent/ask
{
  "query": "這個項目的核心模塊有哪些？它們之間的依賴關係如何？",
  "options": {
    "output_language": "zh"
  }
}
```

### 新增 API 響應體

```json
// Session 響應
{
  "id": "uuid",
  "project_id": "uuid",
  "task_type": "analyze",
  "strategy": "architecture_review",
  "status": "running",
  "step_count": 3,
  "result": null,
  "created_at": "...",
  "completed_at": null
}

// Steps 響應
{
  "steps": [
    {
      "step_number": 1,
      "step_type": "act",
      "tool_name": "detect_circular_deps",
      "reasoning": "首先檢測循環依賴...",
      "status": "success",
      "duration_ms": 1200
    }
  ]
}
```

## 兼容性影響

- 純新增功能，不修改任何現有代碼邏輯
- 新增 2 張數據庫表，不影響現有表
- 新增 3 個環境變量，均有默認值
- 路由前綴 `/agent/` 不與現有路由衝突

## 回滾方案

1. 刪除 `pkg/agent/`、`pkg/api/agent/` 目錄
2. 從 `router.go` 移除 Agent 路由註冊
3. 從 `main.go` 移除 Agent 模型遷移
4. 從 `config.go` 移除 AgentConfig
5. `DROP TABLE agent_steps; DROP TABLE agent_sessions;`

## 驗證方案

1. `go build ./...` 確認編譯通過
2. `go vet ./...` 確認無靜態分析問題
3. 單元測試覆蓋 Agent 引擎核心邏輯
4. 手動 curl 測試 API 端點（需要運行環境）
