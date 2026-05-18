# 命令与工具记录

## 文档信息

- Task ID: 202605181134-fix-drawchat-unknown-error
- 日期: 2026-05-18

## 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date "+%Y%m%d%H%M"` | 生成 task-id 时间前缀 | 202605181134 |
| 2 | `git status && git log -1 --oneline` | 检查 working tree 状态 | clean，HEAD=1d9a9ad |
| 3 | `docker ps --format "..." \| grep drawv3` | 确认 5 容器 up | drawv3-server/frontend/plantuml/postgres/minio 全 Up |
| 4 | `ls pkg/api/drawchat/` + `ls .../chat/` | 列后端/前端文件 | 后端 3 文件，前端 4 文件 |
| 5 | `grep -rn "Unknown" web/app/src/app/(dashboard)/draw/` | 找 "Unknown Error" 字符串 | 无 |
| 6 | `grep -rn "Unknown" web/app/src/` | 扩搜前端 | 发现 useDrawAgentChat.ts:197 兜底 `'unknown'`（小写） |
| 7 | `wc -l drawchat handler/service/dto + AIChat.tsx` | 看文件规模 | 603 行总计 |
| 8 | `Read AIChat.tsx / useDrawAgentChat.ts / handler.go / service.go / AgentInspector.tsx` | 完整阅读相关代码 | 已读完 |
| 9 | `docker inspect drawv3-server -f '{{...Env}}' \| grep ... \| awk redact` | 隐藏 key 值看 env 设置情况 | DEEPSEEK_API_KEY=`<EMPTY>`，EMBEDDING_API_KEY=`<EMPTY>`，GENERATION_DEFAULT_PROVIDER=auto |
| 10 | `docker logs drawv3-server \| grep -iE 'drawchat\|llm\|...'` | 看 backend 日志 | 只有 generation processor polling，无 chat 请求落地 |
| 11 | `mkdir -p docs/change/.../repro-shots` | 建任务目录 | ok |
| 12 | `Write repro.mjs`（puppeteer 复现脚本） | 拿症状层证据 | 脚本就绪 |
| 13 | `node docs/.../repro-shots/repro.mjs`（修前） | 复现 bug | console: ACAC must be 'true' / Failed to fetch；UI: Failed |
| 14 | `Read evidence.json` | 看一手证据 | CORS preflight failed + status 204 |
| 15 | `grep "credentials:" + "AllowCredentials"` | 验证根因（项目内反模式 + server config） | useDiagramSets.ts 已修过同款；server cors.go 默认 false |
| 16 | `Read useDiagramSets.ts:55-79` | 对照已修过的实现 | 已确认 Bearer token 模式 |
| 17 | `Edit useDrawAgentChat.ts` | 应用修复（去 credentials:include + 加 Bearer + 注释） | ok |
| 18 | `docker compose -f deployments/docker-compose.drawv3-smoke.yml build frontend` | 重建前端镜像 | Image built |
| 19 | `docker compose ... -p drawv3-smoke up -d frontend` | 重启 frontend 容器 | drawv3-frontend Started |
| 20 | `until curl -fs http://localhost:3200/login >/dev/null; do sleep 2; done` | 等 frontend 起来 | frontend up |
| 21 | `node docs/.../repro.mjs`（修后） | 症状级验证 | 展开按钮文字 = Completed；SSE body 含友好提示中文；uiErrorSnippets=[] |
| 22 | `node scripts/draw-v3-ui-smoke.mjs` | 6 引擎 UI 回归 smoke | 31 pass · 0 fail · 31 total ✅ |
| 23 | `node scripts/draw-v3-saveas-smoke.mjs` | 另存为图集 smoke | 8 pass · 0 fail · 8 total ✅ |
| 24 | `git add ... && git commit -m '...task: 202605181134-...'` | 单 commit | 待执行 |
| 25 | `git push` | 推到 origin | 待执行 |

## 关键证据片段（节选）

### 修前 evidence.json 关键字段

```json
"consoleLog": [
  { "type": "error", "text": "Access to fetch ... blocked by CORS policy: ACAC header is '' which must be 'true'" },
  { "type": "error", "text": "Failed to load resource: net::ERR_FAILED" }
],
"uiErrorSnippets": [{ "kw": "failed", "snippet": "... Failed\n⚠️\nFailed to fetch\n..." }]
```

### 修后 evidence.json 关键字段

```json
"consoleLog": [
  { "type": "error", "text": "Failed to load resource: the server responded with a status of 404 (Not Found)" }  // 无关
],
"networkLog": [
  { "url": ".../draw-agent/chat", "status": 204, ... },                                                            // OPTIONS preflight
  { "url": ".../draw-agent/chat", "status": 200, "headers": { "content-type": "text/event-stream", ... },
    "body": "event: chat.delta\ndata: {\"text\":\"DrawAgent 后端没有配置 LLM provider —— ...\"}\n\nevent: done\ndata: null\n\n" }
],
"uiErrorSnippets": [],
"expandedButtonText": "Completed"
```

### 凭证纪律遵守

- 全程未 `echo` 任何 API key 值
- env 探测使用 `awk` 将 value 转成 `<EMPTY>` / `<SET len=N>`，绝不打印原值
- 没向任何 .env / commit / screenshot 写入凭证

## 备注

- 与另一个加 worker 服务的 subagent 并行：本任务零接触 compose；rebuild/restart 时指定
  `-p drawv3-smoke` 避免 docker-compose 默认 project name 冲突（执行 #19 前出现一次
  `Container drawv3-minio is already in use` 错误，加 `-p` 后立即恢复正常）
