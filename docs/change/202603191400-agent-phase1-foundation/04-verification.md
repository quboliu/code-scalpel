# 驗證說明：Agent Phase 1 基礎能力

## 構建檢查

- `go build ./...` ✅ 通過，無編譯錯誤
- `go vet ./...` ✅ 通過，無靜態分析問題

## 單元測試

- `go test ./pkg/agent/... -v` ✅ 3 個測試全部通過
  - `TestGetStrategy`：驗證 3 個內建策略正確註冊
  - `TestParsePlannerResponse`：驗證 Planner 響應解析（正常 JSON、done 狀態、markdown 包裹、垃圾輸入）
  - `TestStrategyArgsTemplate`：驗證策略模板替換後是合法 JSON

## 回歸測試

- `go test ./...` ✅ 所有現有測試通過，無回歸

## 冒煙驗證

由於 Agent API 需要 PostgreSQL + Neo4j + DeepSeek 運行環境，冒煙驗證需在部署環境中執行。
預期驗證命令：

```bash
# 1. 觸發策略分析
curl -X POST http://localhost:8080/api/v1/projects/{id}/agent/analyze \
  -H "Authorization: Bearer {token}" \
  -d '{"strategy":"architecture_review"}'

# 2. 查詢會話狀態
curl http://localhost:8080/api/v1/agent/sessions/{session_id} \
  -H "Authorization: Bearer {token}"

# 3. 查詢執行步驟
curl http://localhost:8080/api/v1/agent/sessions/{session_id}/steps \
  -H "Authorization: Bearer {token}"

# 4. 列出可用策略
curl http://localhost:8080/api/v1/agent/strategies \
  -H "Authorization: Bearer {token}"
```

## 部署步驟

1. 確保環境變量已設置（可選，均有默認值）：
   - `AGENT_MAX_STEPS=20`
   - `AGENT_STEP_TIMEOUT=30s`
   - `AGENT_MAX_TIMEOUT=5m`
2. 啟動服務：數據庫會自動遷移新增 `agent_sessions` 和 `agent_steps` 表
3. 需要 DeepSeek API Key 才能啟用 Agent 功能（LLM 推理依賴）
