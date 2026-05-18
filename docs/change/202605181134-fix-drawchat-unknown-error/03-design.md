# 03 方案设计 —— useDrawAgentChat fetch 改造

## 候选方案对比

### 方案 A：前端去掉 `credentials: 'include'`，改用 `Authorization: Bearer <token>` ✅ 推荐

- 改动量：单文件 1 行删除 + 1 行 import + 一个 helper（或复用 useDiagramSets 同款 inline
  authHeaders()），共 ~10 行
- 与项目既有 hook（useDiagramSets / api.ts fetchRaw）一致
- 与 MEMORY [[feedback-cors-credentials]] 纪律一致
- 风险：低；只影响 Draw V3 chat 路径

### 方案 B：把 server CORS 默认 `AllowCredentials` 改为 true

- 改动量：1 行
- 风险：跨模块——所有 API endpoint 都会受影响；安全语义改变；属于 P 级高风险变更
- 否决理由：超出本任务范围 + 项目记忆已明确反对此方向

### 方案 C：让后端 chat handler 自己注入 cookie credentials 头

- 不切题：服务端无法单独豁免 client 端的 CORS preflight 行为

### 方案 D：在前端 catch 分支增加 "Failed to fetch" 的特殊提示文字

- 治标不治本，没有解决 CORS preflight 失败这个根因
- 否决

**采纳方案 A**。

## 最终方案

### 改动 1：`web/app/src/app/(dashboard)/draw/hooks/useDrawAgentChat.ts`

```diff
-                const res = await fetch(`${resolveApiBase()}/draw-agent/chat`, {
-                    method: 'POST',
-                    headers: { 'Content-Type': 'application/json' },
-                    credentials: 'include',
-                    body: JSON.stringify({ ... }),
-                })
+                // 与 useDiagramSets / lib/api.ts::fetchRaw 一致：
+                // 仅用 Bearer token，不使用 cookie credentials。
+                // 之前 `credentials: 'include'` + server CORS 默认 AllowCredentials=false →
+                // 浏览器 CORS preflight 阶段抛 "Failed to fetch"（CORS spec 强制要求）。
+                const token = typeof window !== 'undefined' ? window.localStorage.getItem('token') : null
+                const res = await fetch(`${resolveApiBase()}/draw-agent/chat`, {
+                    method: 'POST',
+                    headers: {
+                        'Content-Type': 'application/json',
+                        ...(token ? { Authorization: `Bearer ${token}` } : {}),
+                    },
+                    body: JSON.stringify({ ... }),
+                })
```

### 改动 2：（可选 / 不做）

不动 service.go，因为 provider==nil 的友好提示文字已经存在（line 65~71）；修完 CORS
后用户会自然看到那条提示。

## 变更点清单

| 文件 | 变更 |
| --- | --- |
| `web/app/src/app/(dashboard)/draw/hooks/useDrawAgentChat.ts` | 去 `credentials: 'include'`，加 Bearer header；加注释 |

## 接口/数据结构/配置变更

无。SSE 协议不变，事件类型枚举不变，dto.go 不动。

## 兼容性影响

- 前端：localStorage 没 token 时（如 logout 状态）发请求会被 server 401 拦——但这是
  期望行为（chat 本来就是 authenticated 端点），与 useDiagramSets 行为一致
- 后端：零变更

## 回滚方案

`git revert <commit-sha>` 即可。改动仅在单个前端文件，无 schema 变更，无 env 变更。

## 验证方案

### 症状级验证（puppeteer 复现脚本）

`docs/change/202605181134-fix-drawchat-unknown-error/repro-shots/repro.mjs` 重跑：

| 检查项 | 期望 |
| --- | --- |
| browser console | 不再出现 Access-Control-Allow-Credentials / Failed to load resource |
| network /chat | status 200（或 206/SSE chunked）；Content-Type: text/event-stream |
| UI 气泡文字 | 不含 "Failed to fetch" / "Unknown error"；含 service.go 的中文提示 |
| AssistantStepCard chip | 显示 `Completed` 或 `Generating...`（不是 `Failed`） |

### 回归 smoke

- `node scripts/draw-v3-ui-smoke.mjs` → 期望 31/31
- `node scripts/draw-v3-saveas-smoke.mjs` → 期望 8/8

### 部署步骤

1. 编辑前端文件
2. `docker compose -f deployments/docker-compose.drawv3-smoke.yml build frontend`
3. `docker compose -f deployments/docker-compose.drawv3-smoke.yml up -d frontend`
4. 重跑 repro + 两份回归 smoke
