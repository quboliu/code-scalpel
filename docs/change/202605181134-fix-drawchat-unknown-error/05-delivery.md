# 05 交付总结与闭环

## 变更说明

### 改了什么

`web/app/src/app/(dashboard)/draw/hooks/useDrawAgentChat.ts` 的 fetch 调用：
- 去掉 `credentials: 'include'`
- 改为 `Authorization: Bearer <token>` 注入（与 `useDiagramSets` / `lib/api.ts::fetchRaw`
  一致的项目惯例）
- 加多行注释解释为什么不能用 `credentials: 'include'`

### 为什么这么改

按调试纪律先拿一手证据：

> **我之前以为根因是「LLM API key 缺，前端兜底显示 Unknown Error」**
>
> **证据是：用户口述 + DEEPSEEK_API_KEY=<EMPTY>** — 这只是巧合存在的另一个问题，
> 不是当前症状的因。
>
> **真实根因 = `useDrawAgentChat.ts:63` 用了 `credentials: 'include'`，server CORS
> 中间件默认 `AllowCredentials: false`，浏览器 CORS preflight 失败**，fetch 抛
> TypeError "Failed to fetch"，被 hook catch 兜底成 error event。
>
> 证据来源：puppeteer 复现脚本拿到的浏览器 console 报错 `Access-Control-Allow-Credentials
> header is '' which must be 'true'` + Network 面板看到只有 OPTIONS 204 + ERR_FAILED
> 一条记录，POST 根本没发出去 + 后端 server 日志中无 /draw-agent/chat 请求记录。

项目记忆 [[feedback-cors-credentials]] 早已记录此陷阱，但本次提交前漏检。

### 改动了哪些文件

| 文件 | 行数变化 | 类型 |
| --- | --- | --- |
| `web/app/src/app/(dashboard)/draw/hooks/useDrawAgentChat.ts` | +12 / -2 | 前端逻辑修正 |
| `docs/change/202605181134-fix-drawchat-unknown-error/01-requirements.md` | new | 文档 |
| `docs/change/202605181134-fix-drawchat-unknown-error/02-current-state.md` | new | 文档 |
| `docs/change/202605181134-fix-drawchat-unknown-error/03-design.md` | new | 文档 |
| `docs/change/202605181134-fix-drawchat-unknown-error/04-verification.md` | new | 文档 |
| `docs/change/202605181134-fix-drawchat-unknown-error/05-delivery.md` | new | 文档 |
| `docs/change/202605181134-fix-drawchat-unknown-error/commands.md` | new | 文档 |
| `docs/change/202605181134-fix-drawchat-unknown-error/repro-shots/repro.mjs` | new | 复现脚本 |
| `docs/change/202605181134-fix-drawchat-unknown-error/repro-shots/evidence.json` | new | 一手证据 |
| `docs/change/202605181134-fix-drawchat-unknown-error/repro-shots/*.png` | new | 修后截图 |

### 是否有配置变更/接口变更/数据变更

- 配置变更：**无**（未改 compose、未改 env）
- 接口变更：**无**（SSE 协议不变）
- 数据变更：**无**（未碰 DB schema / seed）

### 是否需要回滚预案

`git revert <commit-sha>` 即可。改动仅在单个前端文件，无 schema/env 变更。

### 已知限制 / 用户后续待办

1. **drawv3-smoke 当前未配置 DEEPSEEK_API_KEY**。修复后用户在 UI 看到的是 service.go
   的友好提示「DrawAgent 后端没有配置 LLM provider —— 检查 EMBEDDING_* / DEEPSEEK_* /
   DRAW_AI_* 环境变量。」 —— 这是预期行为，不是 bug。

   要让 AI Assistant 真的回 LLM 内容，用户需在 host 上设置真实 key 后重启 server：

   ```bash
   # 在用户 host shell（不要写到任何 .env / commit）
   export DEEPSEEK_API_KEY=<your-real-key>
   export DEEPSEEK_BASE_URL=https://api.deepseek.com   # 可选
   docker compose -f deployments/docker-compose.drawv3-smoke.yml -p drawv3-smoke up -d server
   ```

   **凭证纪律 [[feedback-llm-creds-handling]]**：key 不能写入任何 commit / .env /
   screenshot；只走 shell env 传递。

2. **本任务不动 compose**（与另一个加 worker 服务的 subagent 协作约束）。
   如果未来想在编排层强制 server 启动时 warn missing LLM creds，需开独立任务处理。

## 闭环验收

### 需求是否完成

✅ 完成。

### 验收项是否逐条满足

| 编号 | 验收项 | 状态 |
| --- | --- | --- |
| AC1 | 发送消息后浏览器 console 不再报 CORS 相关 error | ✅ |
| AC2 | `/draw-agent/chat` 真实请求返回 200 + Content-Type: text/event-stream | ✅ |
| AC3 | UI 不再出现 "Failed to fetch" / "Unknown" 字样 | ✅ |
| AC4 | LLM 凭证缺时，UI 显示 service.go 中的友好提示文字 | ✅ |
| AC5 | `node scripts/draw-v3-ui-smoke.mjs` 仍 31/31 | ✅ |
| AC6 | `node scripts/draw-v3-saveas-smoke.mjs` 仍 8/8 | ✅ |

### 验证证据

- puppeteer 复现脚本 + evidence.json + 3 张 PNG 截图（位于 `repro-shots/`）
- 关键 SSE response body 原文（修后）：

  ```
  event: chat.delta
  data: {"text":"DrawAgent 后端没有配置 LLM provider —— 检查 EMBEDDING_* / DEEPSEEK_* / DRAW_AI_* 环境变量。"}

  event: done
  data: null
  ```

- 关键 console error（修后）：仅一条无关 404，无任何 CORS 报错

### 遗留问题

无遗留。LLM 凭证缺只是用户环境问题，不属于代码 bug。

### 上线建议 / 是否可发布

✅ **可发布**。

- 改动小（前端 1 文件，10 行内），无 schema / env / compose 变更
- 有 puppeteer 症状级证据 + 两份回归 smoke 31/31 + 8/8 双绿
- 与项目既有反模式记忆（[[feedback-cors-credentials]]）方向完全一致

### 后续待办

- （用户决定）是否在 docker compose 启动层加 LLM 凭证缺失的 warn 日志（独立小任务）
- （用户决定）是否要求 server 启动时显式打印 `DrawChat provider: enabled/disabled`
  到 stdout（便于 ops 验证）
