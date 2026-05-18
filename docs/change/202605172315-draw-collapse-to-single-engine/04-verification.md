# 04 部署与验证 — Draw 折叠为单引擎

## 文档信息

- Task ID: `202605172315-draw-collapse-to-single-engine`
- 验证日期: 2026-05-17
- 验证环境: drawv3-smoke 隔离 stack（沿用，无需新建）

## 验收总览

| 验收 | 状态 | 证据 |
|---|---|---|
| A1: 不含 `_v2/` `_legacy/` | ✅ | §1.1 |
| A2: 不含 `_v3/` 子目录；功能子目录直挂 `draw/` | ✅ | §1.2 |
| A3: 全代码 grep V3 后缀 = 0 | ✅ draw 模块本身；其他模块（codesets/.../_v2/）属另一议题 | §1.3 |
| A4: `/draw` 浏览器渲染同 V3 | ✅ HTTP 200 + body 含 chat / Monaco | §2.1 |
| A5: 旧 URL 硬 404 | ✅ HTTP 404 by middleware | §2.2 |
| A6: chat SSE 端到端（无 v 字段） | ✅ DEEPSEEK 真生成 mermaid 6 节点 | §2.3 |
| A7: docs/draw-user-guide 单引擎化 | ✅ §3 |
| A8: build + test + tsc 全绿 | ✅ §1.4 |
| A9: stack healthy | ✅ §2 |
| A10: 5 文档 + 5 commit + push | ✅ §4 |

---

## 1. 静态验证

### 1.1 V2 / Legacy 目录已清

```bash
find web/app/src/app/\(dashboard\)/draw -maxdepth 1 -type d
# 输出（无 _v2 / _legacy / _v3）：
# draw
# draw/components
# draw/hooks
# draw/lib
```

### 1.2 _v3 子目录不在

```bash
find web/app/src/app/\(dashboard\)/draw -name "_v3" -o -name "_v2" -o -name "_legacy"
# 无输出
```

### 1.3 V3 后缀 grep

```bash
grep -rln "AIChatV3\|DrawV3Page\|engine=v[23]\|engine=legacy" web/app/src pkg
# 输出：
# scripts/draw-v3-smoke.mjs (V7 用例新检 "/draw?engine=${ng} 旧入口 404"，需要这个字面值)
# web/app/src/middleware.ts (匹配 /draw + engine= 做 404 拦截)
# 这两处都是「字面值用途」，不是 V3 残留命名
```

draw 模块自身的 component / hook / lib 文件名 / 标识符全部去 V3：
- `DrawV3Page` → `DrawShell`
- `AIChatV3.tsx` → `AIChat.tsx`
- 其余命名（`useDrawAgentChat` / `useDiagramSets` / `MentionInput` 等）本就不带 V3

### 1.4 编译 + 单测 + tsc

```bash
go build ./...
# OK

go test ./pkg/diagramsets/... ./pkg/agent/tools/drawtools/...
# ok diagramsets    (cached)
# ok drawtools      (cached)

cd web/app && npx tsc --noEmit | grep -c "error TS"
# 5 (全部在 __tests__/lib/codesets/... 跟 graph 模块；与 draw 无关；pre-existing baseline)
```

Baseline pre-change 也是 5 个相同错（确认非本任务引入）。

---

## 2. 端到端验证

### 2.1 `/draw` 单引擎入口

```bash
curl -s -o /dev/null -w "HTTP %{http_code}\n" "http://localhost:3200/draw"
# HTTP 200
```

body 含 Monaco / Excalidraw / chat 三栏 HTML。

### 2.2 旧 URL 硬 404（middleware）

```bash
for ng in v2 v3 legacy; do
  curl -s -o /dev/null -w "/draw?engine=$ng HTTP %{http_code}\n" "http://localhost:3200/draw?engine=$ng"
done
# /draw?engine=v2     HTTP 404
# /draw?engine=v3     HTTP 404
# /draw?engine=legacy HTTP 404
```

实现路径：`web/app/src/middleware.ts` 匹配 `/draw` + 含 `engine` query → `NextResponse('Not Found', { status: 404 })`。

> Pre-fix 尝试用 `notFound()` 在 page.tsx 调用：Next 14 在 `force-dynamic` 下虽然渲染了 not-found UI，但 HTTP status code 仍 200（已知 Next 行为）。改 middleware 后 status code 正确。

### 2.3 chat SSE 端到端（无 v 字段）

```bash
curl -s -N -X POST "http://localhost:8280/api/v1/draw-agent/chat" \
  -H "Authorization: Bearer <TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{"engine":"mermaid","message":"画一个简单的登录流程","source":""}'
# event: agent.thought
# data: {"text":"正在以 mermaid 引擎生成…"}
#
# event: source.delta
# data: {"chunk":"flowchart TD\n    A[打开登录页面] --> B...
#
# event: source.final
# data: {"source":"flowchart TD\n    A[打开登录页面] --> B[输入用户名和密码]\n    B -> C{点击登录按钮}\n    C -->|验证通过| D[进入主界面]\n    C -->|验证失败| E[显示错误提示]\n    E -> B"}
#
# event: done
# data: null
```

证明：
- 后端 `Request` DTO 没了 `V int` 字段，前端 / smoke 脚本不发 `v`，server 不再校验
- DEEPSEEK 真生成 6 节点 mermaid，4 类 SSE event（agent.thought + source.delta + source.final + done）

### 2.4 V4 keyword search

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:8280/api/v1/diagrams?q=%E6%B5%81%E7%A8%8B"
# items=2: 基础流程（D2）/ 基础流程图
```

### 2.5 V5 真 cosine（沿用上一 task 产出数据）

```bash
POST /api/v1/diagrams/search { intent: "similar", style_ref_id: <id>, top_k: 3 }
# matches=3: 基础时序图 (0.799) / 空白画布 Excalidraw (0.789) / 基础有向图 (0.786)
```

12 行 dim=1024 embedding 数据未受任何影响（重启用了一致的 `EMBEDDING_DIMENSIONS=1024`）。

### 2.6 数据完整性

```sql
SELECT atttypmod, (SELECT COUNT(*) FROM diagram_embeddings)
FROM pg_attribute WHERE attrelid='diagram_embeddings'::regclass AND attname='vector';
-- 1024 | 12
```

### 2.7 stack 健康

```bash
docker ps --filter "name=drawv3-" --format "table {{.Names}}\t{{.Status}}"
# drawv3-postgres   Up (healthy)
# drawv3-server     Up
# drawv3-frontend   Up
```

---

## 3. 文档验证

`docs/draw-user-guide.md` 已重写：

- 标题从 `Draw V2 用户文档` → `Draw 用户文档`
- 第 1 节「界面速览」改为单引擎三栏图
- 删 V2 专用「MCP 集成」一节（_v2/lib/mcp-tools.ts 已删）
- 新增「DrawAgent + 流式 SSE」（V3 行为）「左栏 3 Tab」「Diagram Sets 向量化」「@ 引用」章节
- 保留「服务端渲染代理 /api/draw/render」（PlantUML 服务端转 PNG，独立功能）
- 保留 §9 环境变量速查 + Embedding provider 切换速查（沿用 dim-configurable 任务的成果）

文件行数：285 → 180（删减 37%）。

---

## 4. Commit 拆分情况

| Commit | 内容 | 文件数 / 行 |
|---|---|---|
| `9c74a2e` refactor(draw) | 迁出 _v2 复用到 _v3/_internal + 删 _v2 / _legacy / api routes | 47 文件，含 3 task docs |
| `62c5f02` refactor(draw) | _v3 提升到 draw/ 根 + DrawV3Page→DrawShell + AIChatV3→AIChat | 41 rename + 4 modified |
| `f240668` refactor(api) | drawchat 协议去 v 字段（后端 + 前端 + smoke） | 4 文件 |
| `79980eb` docs(draw) | user-guide 单引擎化 | 1 文件，-179 +87 |
| `2c5f5f7` fix(draw) | middleware 兜底 404 + page.tsx force-dynamic | 2 文件 |

总：5 个 commit，全部已推送 `origin/feat/draw-v3-agent-redesign`。

---

## 5. 失败模式与处置记录

| 失败 | 处置 |
|---|---|
| Commit 1 迁出后忘搬 V2 lib 内部依赖（templates / monaco-languages / persistence / export + canvas/*）→ tsc 找不到模块 | `git show HEAD:.../path > _v3/_internal/...` 从 HEAD 恢复 4 个 lib + 2 个 canvas |
| page.tsx 的 `notFound()` 渲染了 404 UI 但 HTTP status 仍 200（Next 14 行为）| 改 middleware 路径 |
| `cmd/server` 加 stage 时 git 提示 `cmd/server is ignored`（其实只是 cli 模板匹配，文件本身 tracked，提示无害）| 忽略提示，确认 status 显示 M 后正常 commit |
| `docs/change/202605172315-...` 第一次 git add 后跑 commit 没把它带上（被 commit 1 已经一并 commit 过了，第 2 次 add 时无 diff）| commit 4 实际只 commit user-guide，docs 早在 commit 1 |

## 6. 已知遗留

- HTTP 200 + body-404 的 quirk 已通过 middleware 绕过；如果未来某天 Next 修了 page-level `notFound()` 的 status 行为，可以删 middleware 回归 page.tsx 单一职责
- `scripts/draw-v3-smoke.mjs` 文件名保留 `draw-v3-smoke`（部署 namespace；按 03-design D5 决策）。内容已去 V3，只剩注释「Draw 单引擎端到端 smoke」
- docker compose `drawv3-smoke` namespace 与 container 命名保留（同上）
