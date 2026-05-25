# 需求分析：Agent Phase 1 基礎能力

## 需求背景

Code Scalpel 已具備完整的代碼分析、知識圖譜、MCP 工具（40+）、RAG Pipeline 和文檔生成能力。
當前所有分析操作需要用戶手動觸發單個工具或通過 MCP 協議逐個調用，缺乏自主規劃和多步推理能力。

本次需求的目標是構建 Agent 推理引擎，使平台能接收高層意圖（如「審查架構」「評估變更影響」），
自主拆解為子任務、選擇工具、執行分析、綜合結論，實現從「被動工具」到「主動智能體」的升級。

## 目標

1. **Agent 推理引擎**：實現 ReAct（Reason-Act-Observe）循環，支持多輪工具調用
2. **Agent 數據模型**：持久化 Agent 會話和執行步驟到 PostgreSQL
3. **Agent API 端點**：提供 REST API 供前端和外部系統觸發分析任務
4. **預定義分析策略**：3 個開箱即用策略（架構審查、變更影響、新人導讀）
5. **Agent 配置**：通過環境變量控制 Agent 行為（LLM 提供者、最大步驟數、超時等）

## 非目標

- 前端對話界面（Phase 1 後續任務 D1）
- SSE/WebSocket 實時推送（Phase 2）
- 多 Agent 協作（Phase 4）
- Agent SDK / 開放平台（Phase 4）

## 輸入輸出

### 輸入
- 用戶指定 project_id + 分析類型（strategy）或自由提問（query）
- 可選參數：分析範圍、關注點、輸出語言

### 輸出
- Agent 會話記錄（含每步推理、工具調用、中間結果）
- 最終分析報告（Markdown 格式）

## 影響範圍

| 模組 | 變更類型 |
|------|---------|
| `internal/models/` | 新增 AgentSession、AgentStep 模型 |
| `internal/config/` | 新增 AgentConfig 配置段 |
| `pkg/agent/` | 新增包：推理引擎、策略、會話管理 |
| `pkg/api/agent/` | 新增包：HTTP handler 和路由 |
| `pkg/api/router.go` | 註冊 Agent 路由 |
| `cmd/server/main.go` | 註冊 Agent 模型自動遷移 |

## 約束條件

1. Agent 操作必須只讀，不可修改圖譜或源碼
2. 必須復用現有 `CompletionProvider` 接口和 DeepSeek 客戶端
3. 通過 MCP 工具層（`neo4jclient.Client`）執行圖譜查詢，不直接操作 Neo4j
4. 單次分析最大步驟數和超時可配置
5. LLM 提供者不綁定 DeepSeek，保持可切換

## 風險點

1. LLM 規劃質量不穩定 → 通過預定義策略降低風險，自由模式標記為 experimental
2. 多輪調用延遲 → 設置超時上限，前端輪詢進度
3. Token 消耗 → 配置最大步驟數和 token 預算

## 驗收標準

1. `POST /api/v1/projects/:id/agent/analyze` 能觸發策略分析並返回會話 ID
2. `POST /api/v1/projects/:id/agent/ask` 能處理自由提問
3. `GET /api/v1/agent/sessions/:id` 能查詢會話狀態和最終結果
4. `GET /api/v1/agent/sessions/:id/steps` 能查詢每步執行詳情
5. `POST /api/v1/agent/sessions/:id/cancel` 能取消進行中的會話
6. 3 個預定義策略能正確編排工具調用
7. Agent 模型自動遷移成功，表結構正確
8. 編譯通過，無 lint 錯誤
