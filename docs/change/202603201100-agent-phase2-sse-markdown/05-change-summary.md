# 修改說明：Agent Phase 2

## 改了什麼

1. **後端事件廣播器**：`pkg/agent/broadcaster.go` — 基於 sync.Mutex + channel 的 pub/sub
2. **SSE 流式端點**：`GET /agent/sessions/:id/stream` — 實時推送 step_start, step_complete, session_done 事件
3. **會話歷史端點**：`GET /projects/:id/agent/sessions` — 返回最近 20 條會話
4. **引擎事件集成**：executeToolStep 發送 step_start/step_complete，executeStrategy/executeFreeForm 發送 session_done
5. **前端 SSE 客戶端**：`api.agent.stream()` async generator
6. **react-markdown**：安裝 react-markdown + remark-gfm，替代 whitespace-pre-wrap
7. **會話歷史列表**：Agent 頁面底部顯示最近 10 條會話

## 改動文件

### 新增
- `pkg/agent/broadcaster.go` — 事件廣播器

### 修改
- `pkg/agent/engine.go` — 增加 broadcaster、SubscribeSession、ListSessions、事件發射
- `pkg/api/agent/handler.go` — 增加 StreamSession、ListSessions、writeSSE
- `web/app/src/lib/api.ts` — 增加 stream(), listSessions()
- `web/app/src/lib/i18n.tsx` — 增加 agent.history 鍵
- `web/app/src/app/(dashboard)/codesets/[id]/agent/page.tsx` — SSE + react-markdown + 歷史
- `web/app/package.json` — 新增 react-markdown, remark-gfm 依賴
