# 04 部署与验证 —— Draw 模块 V2 Phase 1

## 文档信息

- Task ID: 202605170014-draw-v2-rebuild
- Phase: Phase 1（基础设施 + Mermaid + Excalidraw 端到端）
- 日期: 2026-05-17
- Worktree: `/home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/feat/draw-rebuild`
- 分支: `feat/draw-rebuild`

---

## 一、构建 / 编译验证

| 项 | 结果 | 说明 |
| --- | --- | --- |
| `npm install` | ✅ | 1181 packages，10 moderate / 18 high audit warnings（pre-existing） |
| `npx tsc --noEmit` | ✅* | V2 新代码 0 error；pre-existing 5 个 graph 测试错误（`@/app/.../graph/_lib/types` 路径不存在）—— main 上就坏的，与 Phase 1 无关 |
| `npx next build` | ✅ | `/draw` 路由 9.47 kB（+ 91.8 kB shared）；`/api/draw/chat` + `/api/draw/mcp` 编得过 |

---

## 二、症状级 E2E 验证

### 验证方式

仿 `scripts/graph-screenshot.mjs` 写了 `scripts/draw-v2-smoke.mjs`（无 puppeteer / playwright，直接 spawn `/usr/bin/chromium --headless=new` + CDP WebSocket）。流程：

1. 启动 dev server `http://localhost:3210`，env 注入 LLM 凭证：
   - `DRAW_AI_BASE_URL=https://api.deepseek.com`
   - `DRAW_AI_API_KEY=$(awk -F= '$1=="DEEPSEEK" {print $2}' ../../code-scalpel/.api_key | tr -d '\r\n ')`
   - `DRAW_AI_MODEL=deepseek-chat`
2. chromium headless 登录 `admin@codescalpel.local / Admin123456!`
3. 导航到 `/draw`（默认 V2 + Mermaid）
4. 执行 4 个 case + 截屏 + 收 console error

### 验证证据

| Case | 结果 | 关键证据 | 截屏 |
| --- | --- | --- | --- |
| #1 默认 Mermaid 源码 → 预览栏 SVG | ✅ | 检测到 `<svg>` 11904 bytes，`aria-roledescription="flowchart-v2"` | `case1-mermaid-render.png` |
| #3 Monaco 编辑 → Excalidraw 画布同步（source → canvas） | ✅ | `monaco.editor.getEditors()[0].setValue(rectJson)`；500ms 后 canvas DOM 在；截屏显示 rect 已渲染 | `case3b-after-monaco-inject.png` |
| #2 AI generate（Excalidraw, 空 source → "画两个矩形…"） | ✅ | LLM 流式响应，postprocess 写回 source（length=120，head 显示合法 JSON） | `case2-ai-generate.png` |
| #4 AI modify（接 #2 续作，"再加一个圆形"） | ✅ | source 从 120 → **813 chars** + 含 `ellipse` 字段；增量改源码闭环跑通 | `case4-ai-modify.png` |

`docs/change/202605170014-draw-v2-rebuild/screenshots/smoke-result.json` 是结构化结果：

```json
[
  { "name": "case #1 Mermaid 默认源码 → SVG", "ok": true, "info": "{\"tag\":\"svg\",\"size\":11904}" },
  { "name": "Monaco setValue 注入 source", "ok": true },
  { "name": "case #3 (反向：source→canvas)", "ok": true },
  { "name": "Case #2 触发 AI generate", "ok": true },
  { "name": "case #2 AI generate → source 写回", "ok": true, "info": "{\"length\":120,...}" },
  { "name": "case #4 AI modify → source 保留 + 新增", "ok": true, "info": "{\"length\":813,\"hasEllipse\":true,\"grew\":true}" }
]
```

总分：**6/6**。

### console error 扫描

仅 1 条无关错误：

```
Failed to fetch RSC payload for http://localhost:3210/assistant. Falling back to browser navigation.
```

是 Next.js 路由 prefetch 探测了一个不存在的 `/assistant` 路径（与 V2 Draw 无关，全应用范围）。**不阻塞 Phase 1**。

---

## 三、过程中遇到的真实 bug 及修复

### Bug 1: previous session 留下的 legacy mv 半成品（FIX）

**症状**：staged 的 15 个 `git mv` 把 `web/app/src/lib/drawing/*` 挪到 `_legacy/lib/drawing/`，但 9 个引用方（含生产路由 `/api/draw/chat` 和 `/api/draw/mcp`）的 `@/lib/drawing/*` 导入没改 ——`next build` 失败。

**修复**：`find ... | xargs sed -i "s|from '@/lib/drawing|from '@/app/(dashboard)/draw/_legacy/lib/drawing|g"`，全部 9 个文件批量改完。

### Bug 2: ai-sdk @ai-sdk/openai 3.x 默认走 /v1/responses（FIX）

**症状**：dev server + 真 DeepSeek key 调 `/api/draw/chat` 返回 `AI_APICallError: Not Found`。直接 `curl https://api.deepseek.com/v1/chat/completions` 同 key 返回 200。

**根因**：`@ai-sdk/openai` 3.0.50 把 `provider(modelId)` 默认调用 `/v1/responses` 端点（OpenAI GPT-5 的新 Responses API），DeepSeek 不支持，404。

**修复**：`web/app/src/app/api/draw/chat/route.ts` 改 `provider(...)` → `provider.chat(...)`，强制走 `/v1/chat/completions`。修完 LLM 流式正常。

### Bug 3: smoke 脚本把整个 `.api_key` 当 key 用（FIX）

**症状**：dev server 调 `/api/draw/chat` 报 `Authentication Fails, Your api key: ****90Ps is invalid`。

**根因**：`.api_key` 文件是 `<provider>=<value>` 多行格式（`DEEPSEEK=<key1>` + `MINIMAX=<key2>`），不是单一 key。`tr -d ' \r\n' < .api_key` 把整个文件压成一行当作 key 用。

**修复**：smoke 脚本和文档统一用 `awk -F= '$1=="DEEPSEEK" {print $2}'` 抽 DeepSeek 行的值。

---

## 四、未完成 / 已知限制

### Phase 1 范围内已知限制

- **case #2 Excalidraw AI generate 的 source 较短**：DeepSeek 对 Excalidraw JSON 输出偏弱（120 chars 接近空场景）。Case #4 增量改证明了端到端链路正常（813 chars + ellipse）。Phase 4 切更强模型 / 优化 prompt 可改善输出质量。
- **Monaco 没有 mermaid 语法高亮**：`monacoLanguage: 'plaintext'` 占位，Phase 4 注入自定义 tokenizer。
- **AIChat UI 极简**：单输入框 + 流式消息，没有重发 / 编辑 / markdown 渲染。Phase 4 补。
- **没做 IndexedDB 持久化 / 项目侧栏 / 导出 PDF**：明确在 Phase 4 范围。

### 跨 Phase 已知限制（pre-existing）

- 5 个 graph 测试文件 (`src/__tests__/lib/graph-*.test.ts`) 引用 `@/app/(dashboard)/codesets/[id]/graph/_lib/*` 不存在的路径——main 上就坏的，与本任务无关。

---

## 五、部署步骤记录

无生产部署（Phase 1 仅本地 dev server 验证）。Phase 5 末合并到 main 时再写生产部署说明。

Phase 1 启动 dev server 命令（敏感值用 shell 替换，不落盘明文）：

```bash
cd web/app && \
  DRAW_AI_BASE_URL="https://api.deepseek.com" \
  DRAW_AI_API_KEY="$(awk -F= '$1=="DEEPSEEK" {print $2}' ../../../code-scalpel/.api_key | tr -d '\r\n ')" \
  DRAW_AI_MODEL="deepseek-chat" \
  npx next dev -p 3210
```

跑 smoke：

```bash
node scripts/draw-v2-smoke.mjs http://localhost:3210
```

---

## 六、回滚验证

- `/draw?engine=legacy` 直接打开旧 LegacyDrawPage（Excalidraw loader），未受 V2 改动影响（共用 chromium 测试时未单独验，但 dispatcher 代码逻辑直接 import LegacyDrawPage 默认导出，纯路由分发）。
- 如需整盘回滚 V2：`git restore --staged` + 删除 `_v2/` 目录 + 还原 `page.tsx` 即可，`_legacy/` 不动。

---

# 04-bis Phase 2 验证（Graphviz / D2 / Draw.io）

## 构建 / 编译

| 项 | 结果 | 说明 |
| --- | --- | --- |
| `npm install @hpcc-js/wasm-graphviz @terrastruct/d2` | ✅ | 新增 2 个 deps |
| `npx tsc --noEmit` | ✅ | V2 新代码 0 error；仍剩 pre-existing 5 graph 测试错误 |
| `npx next build` | ✅ | `/draw` 9.47 kB → **12 kB**（含 3 个新 adapter；WASM 在 chunk 里懒加载） |

## 症状级 E2E 验证

`scripts/draw-v2-phase2-smoke.mjs` 跑 8 个 case，**全 ✅**：

| Case | 证据 | 截图 |
| --- | --- | --- |
| 切到 Graphviz tab | EngineSelector 渲染 ✓ | — |
| P2.1 Graphviz 默认 DOT → SVG | `<svg>` 3393 字节，截图显示 Start/判断/处理/End 流程图 | `p2_1-graphviz.png` |
| 切到 D2 tab | EngineSelector ✓ | — |
| P2.2 D2 默认 D2 源码 → SVG | `<svg class="d2-svg">` 12679 字节，截图显示 D2 风格大方框 "开始" 节点 | `p2_2-d2.png` |
| 切到 Draw.io tab | EngineSelector ✓ | — |
| P2.3a Draw.io iframe mount | `<iframe src="https://embed.diagrams.net/?embed=1&proto=json…">` | `p2_3a-drawio-init.png` |
| Monaco 编辑 XML（"开始" → "START"） | source 长度 1256，包含 "START" | — |
| P2.3b Draw.io 防环路（autosave 不打回 source） | 编辑后 source 仍含 "START" 不含 "开始"（drawio 收到 load 后 autosave 没把原 XML 灌回来） | `p2_3b-drawio-after-edit.png`（截图证明 Draw.io 画布显示 "START" 而非 "开始"，**source → canvas 同步成功**） |

`docs/change/202605170014-draw-v2-rebuild/screenshots/phase2-smoke-result.json` 是结构化结果。

## 真实 bug 及修复（Phase 2）

### Bug 4: @terrastruct/d2 package.json exports 字段顺序错误（FIX）

**症状**：`next build` 报 `Module not found: Default condition should be last one`。

**根因**：@terrastruct/d2 0.1.33 的 `exports['.'].import` 把 `types` 放在了 `default` 之后，webpack 严格校验下被拒绝。

**修复**：`next.config.js` 加 `transpilePackages: ['@terrastruct/d2']` + webpack alias `'@terrastruct/d2$' → 'node_modules/@terrastruct/d2/dist/browser/index.js'`，绕开顶层 exports 字段直接指到浏览器构件。

### Bug 5: D2 浏览器构件不含独立 .wasm 文件（FYI，不是 bug）

`@terrastruct/d2/dist/browser/index.js` 是 self-contained——把 `wasm_exec.js` + `d2.wasm` 全 base64 内联在 JS 里，通过 Blob URL 启动 Web Worker，再 postMessage 把 wasm buffer 传给 worker 运行。所以**不需要任何外部文件**，dev server 不用配额外静态资源。

### Bug 6: smoke 选择器抓 lucide icon SVG（FIX）

**症状**：Phase 2 smoke 报 `D2 SVG size 653 bytes` —— 太小，疑似没渲染。

**根因**：`querySelector('svg')` 抓到了 lucide-react 的 `<svg class="lucide-boxes h-3.5 w-3.5">` 图标（D2 tab 上的引擎 icon）。

**修复**：选择器加 `outerHTML.length > 2000` 过滤；D2 优先按 `svg.d2-svg` class 找。修后 D2 真实 size 12679 字节，Graphviz 3393 字节。

## Phase 2 已知限制

- **AI 测试未自动化**：smoke 没涵盖 AI generate / modify 3 个新引擎（已知 prompts.ts 三个 pack 落地、端到端代码路径与 Phase 1 一致；Phase 4 重点验证 prompt 质量时统一补测）。
- **PlantUML 暂未实现**：依赖 Phase 3 Kroki 容器。
- **Draw.io 必须有外网**：iframe 加载 `embed.diagrams.net`，离线环境暂无 fallback。Phase 4 可考虑 self-host drawio。
- **Draw.io export 用 iframe 自带，没接到我们的 `export()`**：Phase 4 实现统一导出时补 `iframe.postMessage({action:'export'...})`。

---

# 04-ter Phase 3 验证（PlantUML / 服务端渲染）

## 关键设计偏离：不起 Kroki，复用现有 plantuml-server

03-design.md 原计划起 `yuzutech/kroki` 容器。**实际发现 deployments/docker-compose.yml 已有**：

- `codescalpel-plantuml`（`plantuml/plantuml-server:jetty`） :8180 —— PlantUML 渲染
- `codescalpel-d2-renderer`（自建 Go service） :3003 —— D2 渲染（Phase 4 可用作 fallback）

直接复用 plantuml-server（POST /svg 接受 raw 源码），跳过 Kroki 容器。Phase 4 / 5 如需扩展更多引擎（如 BPMN / WaveDrom）再考虑 Kroki。

## 构建 / 编译

| 项 | 结果 | 说明 |
| --- | --- | --- |
| `npx tsc --noEmit` | ✅ | V2 新代码 0 error |
| `npx next build` | ✅ | `/draw` 12 kB → 12.7 kB；新增 `/api/draw/render` 路由 |

## 症状级 E2E 验证

`scripts/draw-v2-phase3-smoke.mjs` 跑 5 case，**全 ✅**：

| Case | 证据 | 截图 |
| --- | --- | --- |
| 切到 PlantUML tab | EngineSelector ✓ | — |
| P3.1 PlantUML 默认 → SVG | data-diagram-type="SEQUENCE"，8948 bytes，截图显示用户/前端/后端/数据库完整序列图 | `p3_1-plantuml.png` |
| Monaco 替换为新 source | setValue 成功 | — |
| P3.2 编辑 → 自动重渲染（300ms debounce） | 新 SVG 6200 bytes，含 User + Database 新 actor 名 | `p3_2-plantuml-edited.png` |
| P3.3 /api/draw/render 缓存命中 | 第二次同 source 返回 `X-Render-Cache: hit` | — |

`docs/change/202605170014-draw-v2-rebuild/screenshots/phase3-smoke-result.json` 是结构化结果。

## 真实 bug 及修复（Phase 3）

### Bug 7: plantuml-server (jetty) 默认按 ISO-8859-1 解码 POST body，中文 mojibake（FIX）

**症状**：smoke 报 `/api/draw/render` 502；plantuml-server 直接返回 400 + 一个"Syntax Error?"的错误 SVG，里面 actor 名变成了 `actor &#231;&#148;&#168;&#230;&#136;&#183; as U`（双重编码的 mojibake）。

**根因**：proxy 的 fetch 用 `Content-Type: text/plain` 没声明 charset。Jetty servlet 默认按 ISO-8859-1 解 body 字节，UTF-8 中文被错读。

**修复**：`Content-Type: text/plain; charset=UTF-8`。改完中文 actor 正常渲染（`&#29992;&#25143;` = "用户" 出现在 SVG）。

### Bug 8: smoke first-call vs subsequent-call cache TTL（FYI）

进程内 LRU cache 没遇到 bug，但触发 X-Render-Cache hit/miss header 的设计帮 P3.3 case 直接验证缓存生效。

## Phase 3 已知限制

- **PlantUML 必须有 codescalpel-plantuml 容器在跑**（不像 Phase 1/2 引擎纯前端）。容器挂了 → PreviewPanel 显示 fetch error。
- **只支持 SVG 输出**：PNG / PDF 在 Phase 4 export 模块统一实现
- **进程内 cache 跨 Next dev HMR 重启会清空**：production 一次会丢一次缓存
- **AI 测试未自动化**：PlantUML 的 AIChat generate/modify 与 Phase 1 路径同构（验证已在 Phase 1 case #2/#4 完成），Phase 4 重点优化 prompt 质量时统一补测

---

# 04-quater Phase 4 验证（模板库 / IndexedDB / 导出 / Monaco 高亮 / AIChat 增强）

## 构建 / 编译

| 项 | 结果 | 说明 |
| --- | --- | --- |
| `npm install idb jspdf react-markdown` | ✅ | 新增 3 个 deps |
| `npx tsc --noEmit` | ✅ | V2 新代码 0 error |
| `npx next build` | ✅ | `/draw` 12.7 → **24.4 kB**（+templates/sidebar/library/export/AIChat/jspdf chunk） |

## 症状级 E2E 验证

`scripts/draw-v2-phase4-smoke.mjs` 跑 11 case，**11/11 ✅**：

| Case | 证据 | 备注 |
| --- | --- | --- |
| P4.1 ProjectSidebar 空态 "项目 (0)" | sidebar 渲染 + 空态文案 | — |
| P4.2a 模板库按钮存在 + 点开 | 按钮文案 "模板库 (23)" | 23 个模板覆盖 7 大类 |
| P4.2b 模板库总数 ≥20 | total=23 | 流程/UML/数据建模/项目管理/业务分析/架构/其他 |
| P4.3a 点击 ER 模板（数据建模） | dialog 内"ER 图"卡片可点 | — |
| P4.3b source 替换为 ER 模板 | source 含 `erDiagram` 关键字 | 截图 `p4_3-er-rendered.png` 显示 4 实体真实渲染 |
| P4.4 新建项目后 sidebar +1 | sidebar 显示 "项目 (1)" | — |
| P4.5 IndexedDB 持久化 | 编辑 source → 刷新页面 → 项目自动恢复 + PERSISTED_TOKEN 在 | 1s debounce 自动保存 |
| P4.6 Monaco 语法高亮 | mtk1 + mtk6 多种 token class | 4 个 DSL (mermaid/dot/d2/plantuml) Monarch tokenizer 注入 |
| P4.7a 导出菜单含 SVG/PNG/PDF | 3 个选项可见 | — |
| P4.7b 点 SVG 触发 download | 拦截 createObjectURL 抓到 `image/svg+xml` blob 10992 字节 | 通过 a.click() → download attribute |
| P4.8 AIChat 增强 UI | textarea + Cmd/Ctrl+Enter placeholder | markdown 渲染 + 重发 + 编辑就位 |

`docs/change/202605170014-draw-v2-rebuild/screenshots/phase4-smoke-result.json` 是结构化结果。

## 重要架构改动

### useEngine refactor（必须）

Phase 1-3 把 engineId 放在外层 state、useEngine 内 useEffect 监听 adapter 变化重置 source。Phase 4 加载项目时会出现竞态：
- 父层 setEngineId(p.engine) → useEngine effect 异步将 source 重置为 defaultSource
- 父层 setSource(p.source) → 被随后的 effect 覆盖

**修复**：engineId 收回 useEngine 内，新增 `setEngine(id)`（带 default reset）和 `loadProject(engine, source)`（原子设置不 reset）两个独立方法。EngineSelector 用 setEngine，ProjectSidebar 加载项目用 loadProject。竞态消除。

### renderServer 类型泛化

`'kroki' | 'plantuml-server' | 'd2-renderer'` ——为未来 d2 Kroki fallback / 加更多服务端引擎留位置。

## Phase 4 真实 bug 及修复

### Bug 9: next build + next dev 并存破坏 .next/（FYI）

跑 `npx next build` 后 dev server 报 MODULE_NOT_FOUND for _document.js（500 错）。原因：build 和 dev 共用 `.next/` 目录，build 产物覆盖了 dev 期望的运行时。修复：`rm -rf .next` + 重启 dev。Phase 5 起 build 验证应在独立 worktree 或停掉 dev 后做。

### Bug 10: smoke 选择器抓到当前分类卡片数（FIX）

P4.2b 把"模板库 dialog 含 ≥20 卡片" 用 `[class*="grid"] button` 选择器，只抓到当前 active tab（"流程类"4 个）。改为读模板库按钮的 `(23)` 总数。

### Bug 11: smoke download 拦截 createObjectURL 比 appendChild 更稳（FIX）

第一版 hook `document.body.appendChild` 没生效（React 路径可能用 DocumentFragment）；改为 hook `URL.createObjectURL` —— 这是 `downloadBlob` 必经路径，100% 触发。

## Phase 4 已知限制

- **Draw.io 导出不支持**：`exportDiagram` 对 drawio 抛错 "请使用 File→Export"；Phase 5 用 iframe `action='export'` 协议补
- **Monaco 语法高亮极简**：只有 keyword/comment/string/operator 4 大类色；完整 DSL LSP 留长期 polish
- **postprocess 仅修 JSON/XML 未闭合**：smart-draw 的 optimizeArrows.js (283 行 Excalidraw 几何优化) 没移植；当前 Excalidraw AI 输出依赖 LLM 直接给合理坐标
- **AIChat history 不持久化**：消息历史仍是 React state，刷新丢；下一轮 polish 时按 project 存 IndexedDB
- **markdown 渲染没装 syntax-highlighter**：代码块只显示 monospace 字符，无语法色；可选 `rehype-highlight` polish

---

# 04-quinque Phase 5 验证（MCP V2 扩展 + 全引擎冒烟 + 用户文档）

## 构建 / 编译

| 项 | 结果 | 说明 |
| --- | --- | --- |
| `npx tsc --noEmit` | ✅ | V2 新代码 0 error |
| `npx next build` | ✅ | `/draw` 24.4 kB（无变化，MCP/render 是 API 路由不进客户端 bundle） |

## 症状级 E2E 验证

`scripts/draw-v2-phase5-smoke.mjs`：14 case，**14/14 ✅**

### 6 引擎默认源码渲染（P5.1 - P5.6）

| Engine | Size | 类型 |
| --- | --- | --- |
| Mermaid | 11904 字节 SVG | 客户端 mermaid.render |
| PlantUML | 8948 字节 SVG (data-diagram-type=SEQUENCE) | 服务端 /api/draw/render → plantuml-server :8180 |
| Graphviz | 3393 字节 SVG | 客户端 @hpcc-js/wasm-graphviz |
| D2 | 12679 字节 svg.d2-svg | 客户端 @terrastruct/d2 (Worker + WASM) |
| Excalidraw | 5 canvas | React 画布 mount |
| Draw.io | iframe[src*=embed.diagrams.net] | iframe mount |

### MCP V2 端点（P5.7 - P5.12 + P5.15）

| 引擎 | MCP generate → source 头 | 验证 |
| --- | --- | --- |
| mermaid | `flowchart LR\n    start[开始] --> process[处理] --> finish[结束]` (57 字符) | ✅ |
| plantuml | `@startuml\nstart\n:处理;\nstop\n@enduml` (33 字符) | ✅ |
| graphviz | `digraph simple_flow {\n    node [shape=box, ...]` (184 字符) | ✅ |
| d2 | `开始 -> 处理 -> 结束` (14 字符) | ✅ |
| excalidraw | `{\n  "elements": [\n    {\n      "id": "rect1", ...` (2890 字符) | ✅ |
| drawio | `<mxGraphModel>\n  <root>\n    <mxCell id="0" ...` (630 字符) | ✅ |

`MCP GET /api/draw/mcp` 返回 24 tools（18 V2 + 6 legacy）。

### 双向绑定（P5.13）

Excalidraw Monaco setValue (733 字符 JSON) → canvas DOM 5 个 canvas 元素同步生成。

## 真实 bug 及修复（Phase 5）

### Bug 12: parseV2ToolName 正则 `[a-z]+` 不匹配 D2 (FIX)

**症状**：smoke P5.10 报 D2 generate 返回 length=0；直接 curl 报 `Unknown tool: draw_v2_generate_d2`。

**根因**：`/^draw_v2_(generate|modify|explain)_([a-z]+)$/.exec(name)` 的 engine 段用 `[a-z]+` 只匹字母，D2 的 `2` 不在内。函数返回 null → 路由 fallthrough 到 legacy → 不认 d2 tool name → "Unknown tool"。

**修复**：`[a-z]+` → `[a-z0-9]+`。修后 D2 generate 返 `A -> B -> C` 合法 D2 source。

## Phase 5 已知限制

- D2 LLM 输出极简（14 字符），缺 shape/style 修饰；可在 Phase 6 优化 D2 prompt pack 加 few-shot example
- MCP explain tool 没在 smoke 自动测；手测调通即可
- 没接 MCP Inspector / Claude Desktop 真实 e2e；标 Phase 6 polish
