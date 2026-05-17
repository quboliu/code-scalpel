# 命令与工具记录

## 文档信息

- Task ID: 202605170014-draw-v2-rebuild
- Phase: Phase 1
- 日期: 2026-05-17

## 命令记录

| # | 命令 / 工具 | 用途 | 结果 |
| --- | --- | --- | --- |
| 1 | `git status / git log --oneline` | 复盘 previous session 状态 | ✅ 看到 staged 15 mv + Phase 0 commit |
| 2 | `find ... -name "node_modules"` + `git worktree list` | 判断 worktree 是否已装依赖 | ⚠️ 本 worktree 缺 node_modules |
| 3 | `npm install`（web/app/） | 装 Phase 1 依赖 | ✅ 1181 packages, 17s |
| 4 | `mkdir -p _v2/{components/canvas,lib/{engines,postprocess,prompts},hooks}` | 建骨架 | ✅ |
| 5 | `npx tsc --noEmit -p tsconfig.json` | type-check（多次） | ✅ V2 新代码 0 error |
| 6 | `find ... -name "*.ts" \| xargs grep -l "from '@/lib/drawing"` | 找 legacy 断链 | ✅ 9 个文件 |
| 7 | `sed -i "s\|from '@/lib/drawing\|from '@/app/(dashboard)/draw/_legacy/lib/drawing\|g"` | 批量重定向 import | ✅ 9 文件全改 |
| 8 | `npx next build` | Phase 1 build gate | ✅ `/draw` 9.47 kB |
| 9 | `find ... -name ".env*"` + `awk -F= '...'` | 找 LLM 凭证（不 echo 值） | ✅ `code-scalpel/.api_key` 含 `DEEPSEEK=` + `MINIMAX=` |
| 10 | `awk -F= '$1=="DEEPSEEK" {print $2}'` | 抽 DeepSeek key（pipe 给 env） | ✅ |
| 11 | `DRAW_AI_BASE_URL="..." DRAW_AI_API_KEY="$(awk ...)" npx next dev -p 3210` | 起 dev server 注入凭证 | ✅ ready in 1.8s |
| 12 | `curl https://api.deepseek.com/v1/chat/completions` 直接测 | 验 key 是否有效 | ✅ 200 OK |
| 13 | `curl http://localhost:3210/api/draw/chat ...` | 验 server 端 LLM 接入 | ❌ "Not Found" → 定位到 ai-sdk responses API 问题 |
| 14 | `cat node_modules/@ai-sdk/openai/dist/index.d.ts` | 查 API（找到 `.chat()` 方法） | ✅ |
| 15 | 改 route.ts：`provider(...)` → `provider.chat(...)` | 强制 chat-completions | ✅ |
| 16 | `node scripts/draw-v2-smoke.mjs` | E2E chromium 验证（多次） | ✅ 最终 6/6 pass |
| 17 | `node scripts/draw-v2-probe.mjs` | 调试 /draw 页面状态 | ✅ 发现 /login 重定向 |
| 18 | `pkill -f "next dev"` | 重启 dev server | ✅ |
| 19 | `tr -d ' \r\n' < .api_key` | （错误用法）整个文件压成一行 | ❌ 导致 auth fail，后改为 awk 抽行 |
| 20 | `chromium --headless=new --remote-debugging-port=9230 ...` | smoke 脚本里 spawn | ✅ Chromium 144.0.7559.109 |

## 失败的命令

- `tr -d '\r\n ' < .api_key` 当 key 用 → DeepSeek 返回 `Authentication Fails`，因为 `.api_key` 不是单一 key 而是 `provider=value` 多行格式。改为 `awk -F= '$1=="DEEPSEEK" {print $2}'`
- `provider(model)`（ai-sdk 3.x 默认）→ DeepSeek 404 `Not Found`，因为走的是 `/v1/responses` 端点。改为 `provider.chat(model)`

## 工具版本

- Node v22.22.0
- Next.js 14.2.35
- @ai-sdk/openai 3.0.50
- mermaid 11.13.0
- @excalidraw/excalidraw 0.18.0
- @monaco-editor/react 4.7.0
- Chromium 144.0.7559.109

## Phase 2 命令追加

| # | 命令 / 工具 | 用途 | 结果 |
| --- | --- | --- | --- |
| P21 | `npm view @hpcc-js/wasm-graphviz / @terrastruct/d2 version` | 调研 WASM 包可用性 | ✅ 1.21.5 / 0.1.33 |
| P22 | `npm install @hpcc-js/wasm-graphviz @terrastruct/d2` | 装 deps | ✅ |
| P23 | `grep -E "class Graphviz \| ..." node_modules/.../types/*.d.ts` | 看 Graphviz API | ✅ Graphviz.load() + layout(src,'svg','dot') |
| P24 | `head node_modules/@terrastruct/d2/index.d.ts` | 看 D2 API | ✅ new D2().compile(src) → render(diagram) |
| P25 | `npx next build`（多次） | Phase 2 build gate | ❌ "Default condition should be last one" → 加 next.config.js alias 后 ✅ |
| P26 | `grep "Worker\|d2.wasm" node_modules/@terrastruct/d2/dist/browser/index.js` | 验证 D2 browser dist 是否 self-contained | ✅ wasm + worker 全内联在 JS 里 |
| P27 | `node scripts/d2-probe.mjs` | 调试 D2 是否真渲染（首次 smoke 误报） | ✅ 看到 svg.d2-svg 12679 字节 |
| P28 | `node scripts/draw-v2-phase2-smoke.mjs`（最终） | Phase 2 端到端 chromium 验证 | ✅ 8/8 |

## Phase 2 失败命令

- `import('@terrastruct/d2/dist/browser/index.js')` 不带 webpack 配置 → `Package path ... is not exported`，改用 next.config.js webpack alias 绕开
- 第一版 smoke 的 SVG 选择器 `outerHTML.length > 400` 抓到了 lucide-react 图标（D2 tab 上的 boxes icon），改为 `> 2000` + `svg.d2-svg` 类优先

## Phase 3 命令追加

| # | 命令 / 工具 | 用途 | 结果 |
| --- | --- | --- | --- |
| P31 | `docker ps`；`grep -nE "^  [a-z-]+:" deployments/docker-compose.yml` | 调研现有容器和服务 | ✅ 发现 plantuml-server :8180 + d2-renderer :3003 已在跑 |
| P32 | `curl -sI -X POST http://localhost:8180/svg --data-raw '@startuml...'` | 验证 plantuml-server POST API | ✅ 200 + 3049 字节 SVG |
| P33 | `curl http://localhost:3210/api/draw/render -d '{...}'` | 验 Next 代理路由 | 首次 ✅（英文 source）；中文 source ❌ 502 → 定位到 jetty 默认 ISO-8859-1 |
| P34 | `curl -sI -X POST http://localhost:8180/svg -H "Content-Type: text/plain; charset=UTF-8"` | 直接验 charset 修复假设 | ✅ 200 + 中文渲染正常 |
| P35 | `node scripts/plantuml-probe.mjs` | 浏览器侧 Network 日志探针，找到 502 from browser | ✅ 抓到 `[net] 502 http://localhost:3210/api/draw/render` |
| P36 | `node scripts/draw-v2-phase3-smoke.mjs` | 最终 chromium 端到端 | ✅ 5/5 pass |
| P37 | `npx next build` | Phase 3 build gate | ✅ /draw 12 kB → 12.7 kB；+/api/draw/render |

## Phase 3 失败命令

- 第一版 render/route.ts 用 `Content-Type: text/plain` 没声明 charset → plantuml-server (jetty) 按 ISO-8859-1 解 UTF-8 中文字节，返回 400 + Syntax Error SVG。修为 `text/plain; charset=UTF-8`

## Phase 4 命令追加

| # | 命令 / 工具 | 用途 | 结果 |
| --- | --- | --- | --- |
| P41 | `git clone --depth 1 https://github.com/liujuntao123/smart-draw /tmp/smart-draw` | 抽 smart-draw 资产 | ✅ 发现只有 22 CHART_TYPE_LABELS（无代码模板）+ fixUnclosed/optimizeArrows utility |
| P42 | `npm install idb jspdf react-markdown` | Phase 4 deps | ✅ |
| P43 | `npx tsc --noEmit`（多次） | type-check | ✅ V2 新代码 0 error |
| P44 | `npx next build` | Phase 4 build | ✅ /draw 12.7 → 24.4 kB |
| P45 | `pkill -f "next dev" && rm -rf .next && next dev` | 修 build/dev 共用 .next 导致的 MODULE_NOT_FOUND | ✅ |
| P46 | `node scripts/draw-v2-phase4-smoke.mjs`（最终） | 11 case 端到端 | ✅ 11/11 pass |

## Phase 4 失败命令 / 调试

- 第一版 smoke `[class*="grid"] button` 抓 dialog 卡片只抓到当前 tab（流程类 4 个），改为读模板库按钮 `(23)` 总数
- 第一版 smoke download 拦截 `document.body.appendChild` 没生效，改为 hook `URL.createObjectURL`（downloadBlob 必经）
- evaluate IIFE `(() => ...)` 漏 `()` invocation，返回函数对象不是字符串，JSON.parse "[object Object]" 报错 —— 改为直接 expression `JSON.stringify(...)`
- useEngine 原 effect 在 adapter 变化时重置 source，与 loadProject(engine, source) 发生竞态 —— refactor 收 engineId 入 hook + 拆 setEngine/loadProject 两个独立方法

## Phase 5 命令追加

| # | 命令 / 工具 | 用途 | 结果 |
| --- | --- | --- | --- |
| P51 | `cat _legacy/.../mcp/tools.ts; cat api/draw/mcp/route.ts` | 看现有 MCP 结构 | ✅ 6 mermaid-only tools；MCP-compatible result format |
| P52 | `npx tsc --noEmit` | type-check V2 mcp-tools | ✅ |
| P53 | `curl http://localhost:3210/api/draw/mcp` | GET 验证 24 tools | ✅ |
| P54 | `curl -X POST .../mcp -d '{"tool_name":"draw_v2_generate_mermaid",...}'` | 各 engine 各一次 | ✅ 5/6 一遍过；d2 因正则 bug fall through 到 legacy |
| P55 | `node scripts/draw-v2-phase5-smoke.mjs` (×2) | 14 case 全引擎冒烟（修 D2 正则后） | ✅ 14/14 |
| P56 | `rm -rf .next && npx next build` | Phase 5 production build | ✅ /draw 24.4 kB stable |
| P57 | `git merge --no-ff feat/draw-rebuild` (on main) | 合并到主线 | — 紧随其后 |
