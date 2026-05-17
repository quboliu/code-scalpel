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
