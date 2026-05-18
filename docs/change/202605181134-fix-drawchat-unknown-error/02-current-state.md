# 02 现状分析 —— Draw V3 AI Chat 错误链路梳理

## 现状代码与数据流

### 前端调用链

```
AIChat.tsx (button click)
    └─ doSubmit()
       └─ useDrawAgentChat.send({ text, engine, source })
          └─ fetch(`${resolveApiBase()}/draw-agent/chat`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',          // ← 反模式，触发 preflight + 要求 ACAC=true
                body: JSON.stringify({...}),
             })
          └─ 读 res.body.getReader()，parse SSE 帧
          └─ catch (err) → push 'error' event { message: err.message }  // ← "Failed to fetch"
```

### 后端代码

```
router.go:607
    drawChatProvider := nil
    if cfg.Generation.HasDeepSeekCredentials() {  // ← env 为空时 false
        drawChatProvider = NewDeepSeekClient(cfg.Generation)
    }
    drawChatService := drawchat.NewService(provider=nil, model, diagramService)
    drawChatHandler := drawchat.NewHandler(svc)
    handler.RegisterRoutes(rg, authMiddleware)    // 走 /api/v1/draw-agent/chat

service.go:65
    if s.provider == nil || !s.provider.Available() {
        out <- ChatEvent{Type:"chat.delta", Data: {"text":"...未配置 LLM provider..."}}
        out <- ChatEvent{Type:"done"}
        return
    }
```

### 服务端 CORS 中间件

`pkg/api/middleware/cors.go:27` 中默认 `AllowCredentials: false`。preflight 响应不带
`Access-Control-Allow-Credentials: true` header。

## 一手症状证据（puppeteer 复现）

脚本：`docs/change/202605181134-fix-drawchat-unknown-error/repro-shots/repro.mjs`
输出：`docs/change/202605181134-fix-drawchat-unknown-error/repro-shots/evidence.json`

### 浏览器 console（症状层）

```
[error] Access to fetch at 'http://localhost:8280/api/v1/draw-agent/chat' from
        origin 'http://localhost:3200' has been blocked by CORS policy:
        Response to preflight request doesn't pass access control check:
        The value of the 'Access-Control-Allow-Credentials' header in the
        response is '' which must be 'true' when the request's credentials
        mode is 'include'.
[error] Failed to load resource: net::ERR_FAILED
```

### Network 层

- URL: `http://localhost:8280/api/v1/draw-agent/chat`
- status: **204 No Content**（OPTIONS preflight 响应，被浏览器 CORS check 拒绝）
- response headers 中**没有** `Access-Control-Allow-Credentials`
- 真正的 POST 没有发出去（preflight 已 fail）

### UI 层

- AssistantStepCard 进入 `isError` 分支显示 `Failed` chip
- 展开 timeline 看到 `⚠️ Failed to fetch`
- 用户口头描述「Unknown Error」对应的是 useDrawAgentChat.ts:197
  `String(data.message ?? 'unknown')` 兜底（catch 分支实际 message 就是 fetch
  TypeError 的 "Failed to fetch"）

### 后端日志

```
docker logs drawv3-server | grep -iE "(drawchat|chat|sse|provider)"
```

只看到 generation processor 的 polling 日志，**没有任何 /draw-agent/chat 请求落到
backend handler**（再次确认请求被浏览器 CORS preflight 阶段拦下，根本没到 server）。

### 配置层（凭证隐藏）

```
DEEPSEEK_API_KEY=<EMPTY>
DEEPSEEK_BASE_URL=<EMPTY>
EMBEDDING_API_KEY=<EMPTY>
EMBEDDING_BASE_URL=<EMPTY>
EMBEDDING_DIMENSIONS=<SET len=4>          # 1024
EMBEDDING_MODEL=<SET len=22>
EMBEDDING_PROVIDER=<SET len=6>
GENERATION_DEFAULT_MODEL=<SET len=13>     # deepseek-chat
GENERATION_DEFAULT_PROVIDER=<SET len=4>   # auto
```

→ 后端 `cfg.Generation.HasDeepSeekCredentials() == false` → service.Run 会走第 65 行的
友好提示分支。但用户**根本没看到那条友好提示**，因为请求被 CORS preflight 拦在
浏览器外。

## 调试纪律对照

> **我之前以为根因是「LLM API key 缺，前端 fallback 兜底显示 Unknown Error」**
> **证据是：用户口述 + DEEPSEEK_API_KEY=<EMPTY> 配置事实，但这只是「同时存在的另
>   一个问题」，并不是当前症状的因。**

真实根因：CORS preflight 失败 → fetch throw TypeError "Failed to fetch"
→ catch 分支 push error event message="Failed to fetch" → UI 显示 Failed。

LLM 凭证缺是潜在的**第二层问题**，必须先修 CORS 才能让它暴露成 service.go 写好的
友好提示文字。

## 已知问题

- `useDrawAgentChat.ts:63` 是 Draw V3 hooks 里唯一还在用 `credentials: 'include'` 的位置
  （`useDiagramSets.ts` 已经修正过同款问题，并在源码注释里明确警告，参考其 line 66~68）
- 用户记忆 [[feedback-cors-credentials]]: "server AllowCredentials=false；client 禁用
  credentials:include，用 Bearer token；Failed to fetch 不要被 curl 401 误导"

## 与本次需求相关的模块、接口、配置

- 前端：`web/app/src/app/(dashboard)/draw/hooks/useDrawAgentChat.ts`
- 前端参考：`web/app/src/app/(dashboard)/draw/hooks/useDiagramSets.ts`
- 后端：`pkg/api/drawchat/{handler,service,dto}.go`（不需改）
- CORS 中间件：`pkg/api/middleware/cors.go`（不需改）
- router 连接：`pkg/api/router.go:607-617`（不需改）

## 可能受影响的上下游

- 修复后，drawv3-smoke 环境下 chat 流会正常进入 backend，会被后端 `provider == nil` 分支
  返回 chat.delta "未配置 LLM provider..." —— 这是预期行为，由前端正常渲染
- 其他模块没有调用 `/draw-agent/chat`，零横向影响
