# 04 部署与验证

## 部署步骤

```bash
# 1. 改前端 hook
#    web/app/src/app/(dashboard)/draw/hooks/useDrawAgentChat.ts

# 2. 重新构建 frontend 镜像（其他模块不动）
docker compose -f deployments/docker-compose.drawv3-smoke.yml build frontend

# 3. 重启 frontend 容器（指定 -p drawv3-smoke 避免另一个 stack 名冲突）
docker compose -f deployments/docker-compose.drawv3-smoke.yml -p drawv3-smoke up -d frontend

# 4. 等 frontend 起来
until curl -fs http://localhost:3200/login >/dev/null; do sleep 2; done
```

**未改动**：postgres / minio / server / plantuml / worker（worker 由另一个 subagent
管理，本任务零接触）。

## 验证结果

### 1. 症状级复现验证（puppeteer）

脚本：`docs/change/202605181134-fix-drawchat-unknown-error/repro-shots/repro.mjs`
证据：`docs/change/202605181134-fix-drawchat-unknown-error/repro-shots/evidence.json`
截图：`01-typed.png` / `02-after-send.png` / `03-expanded.png`

| 验收项 | 修前 | 修后 | 结论 |
| --- | --- | --- | --- |
| AC1 console 无 CORS error | ❌ ACAC=" must be 'true'" | ✅ 仅一条无关 404 | 通过 |
| AC2 /chat 真请求 200 + text/event-stream | ❌ 只有 preflight 204 + ERR_FAILED | ✅ POST 200 + Content-Type:text/event-stream + chunked | 通过 |
| AC3 UI 不显示 "Failed to fetch" / "Unknown" | ❌ 出现 "Failed to fetch" | ✅ uiErrorSnippets=[] | 通过 |
| AC4 助手气泡显示 service.go 友好文字 | ❌ 看不到 | ✅ SSE body: "DrawAgent 后端没有配置 LLM provider —— 检查 EMBEDDING_* / DEEPSEEK_* / DRAW_AI_* 环境变量。" | 通过 |
| AC5 AssistantStepCard chip | Failed | Completed | 通过 |

**关键 SSE body 原文**（症状层一手证据）：

```
event: chat.delta
data: {"text":"DrawAgent 后端没有配置 LLM provider —— 检查 EMBEDDING_* / DEEPSEEK_* / DRAW_AI_* 环境变量。"}

event: done
data: null
```

### 2. 编译检查

修改仅在前端单文件，下次任何前端 docker build 都会触发 next build —— 本次 docker
build frontend 已经全程通过（参考 commands.md 序号 #11）。

### 3. 回归 smoke

| 脚本 | 修前预期 | 修后结果 |
| --- | --- | --- |
| `node scripts/draw-v3-ui-smoke.mjs` | 31/31 | **31 pass · 0 fail · 31 total** ✅ |
| `node scripts/draw-v3-saveas-smoke.mjs` | 8/8 | **8 pass · 0 fail · 8 total** ✅ |

### 4. 后端日志层确认

修后 `docker logs drawv3-server` 中能看到 POST /api/v1/draw-agent/chat 真正落到
handler（之前请求在 CORS preflight 阶段就被浏览器丢弃，根本没到 backend）。
详见 commands.md 序号 #15。

## 调试纪律验证

按 CLAUDE.md「症状级验证」要求，已具备：

1. ✅ 用户看到的那一层（浏览器 UI 气泡）的文字从 "Failed to fetch" 变为可读的中文提示
2. ✅ 浏览器 Network 面板看到 status 200 + text/event-stream 实际 SSE body
3. ✅ Browser console 不再 throw CORS error

不是只看 build 通过 / curl 200 这类「代码能跑」证据。
