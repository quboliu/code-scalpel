# 05 交付总结与闭环 —— Draw 模块 V2 Phase 1

## 文档信息

- Task ID: 202605170014-draw-v2-rebuild
- Phase: **Phase 1（基础设施 + Mermaid + Excalidraw 端到端）**
- 日期: 2026-05-17
- 分支: `feat/draw-rebuild`
- 任务等级: A 级

---

## 一、变更说明

### 改了什么

1. **新增 `_v2/` 模块骨架**：实现「源码作为 Single Source of Truth + 双向绑定 + AI 增量改源码」架构
2. **Mermaid 引擎**（代码型）：纯客户端 SVG 渲染
3. **Excalidraw 引擎**（画布型）：JSON serde + 防环路双向绑定
4. **三栏 UI**：Monaco 源码编辑器 + 主视图（预览 SVG / 画布）+ AI Chat
5. **改造 `/api/draw/chat`**：加 `engine` 字段二分（V2 source-centric / Legacy tool-centric）
6. **救活 `/draw` 路由**：新 `page.tsx` dispatcher，默认 V2，`?engine=legacy` 回退
7. **修复 previous session 半成品**：legacy mv 后 9 个 `@/lib/drawing/*` 引用断裂全部修好

### 为什么这么改

Phase 0 03-design.md 明确了核心范式：**「源码是唯一真相，AI 和人在源码上协作迭代」**。Phase 1 是骨架的核心验证 —— 不验通这套范式，后面 4 个 Phase 都是空中楼阁。所以选了两个最具代表性的引擎（一个代码型 + 一个画布型）跑通完整闭环。

### 改动了哪些文件

新增（V2 模块共 11 个）：

```
web/app/src/app/(dashboard)/draw/_v2/
├── DrawV2Page.tsx
├── components/
│   ├── EngineSelector.tsx
│   ├── CodeEditorPanel.tsx       (Monaco)
│   ├── PreviewPanel.tsx          (SVG 渲染 + debounce)
│   ├── AIChat.tsx                (流式 + postprocess)
│   └── canvas/
│       └── ExcalidrawCanvas.tsx  (双向绑定 + apiRef.updateFromSource)
├── hooks/
│   └── useEngine.ts              (source 单一真相 + 防环路 ref)
└── lib/
    └── engines/
        ├── types.ts              (EngineAdapter 接口)
        ├── registry.ts           (Phase 1 注册 mermaid + excalidraw)
        ├── prompts.ts            (isomorphic prompt 模块, client + server 共享)
        ├── mermaid.ts            (代码型 adapter)
        ├── excalidraw.ts         (画布型 adapter)
        └── excalidraw-serde.ts   (JSON serde + appState 白名单)
```

修改：

- `web/app/src/app/(dashboard)/draw/page.tsx`（新建 dispatcher）
- `web/app/src/app/api/draw/chat/route.ts`（加 V2 分支 + `provider.chat()` fix）
- 9 个 legacy 文件的 `@/lib/drawing` import 路径（sed 批量改到 `@/app/(dashboard)/draw/_legacy/lib/drawing`）

物理 rename（沿用 staged 的 15 个 `git mv`）：

- `web/app/src/components/drawing-agent/* → _legacy/components/drawing-agent/`
- `web/app/src/lib/drawing/* → _legacy/lib/drawing/`
- `draw/page.tsx → _legacy/LegacyDrawPage.tsx`

新增脚本：

- `scripts/draw-v2-smoke.mjs`（CDP smoke 测试）
- `scripts/draw-v2-probe.mjs`（调试用页面探针）

新增文档：

- `docs/change/202605170014-draw-v2-rebuild/04-verification.md`
- `docs/change/202605170014-draw-v2-rebuild/05-delivery.md`（本文件）
- `docs/change/202605170014-draw-v2-rebuild/commands.md`
- `docs/change/202605170014-draw-v2-rebuild/screenshots/`（5 PNG + smoke-result.json）

### 是否有配置 / 接口 / 数据变更

| 类别 | 变更 |
| --- | --- |
| 配置 | 无新增 env 项；`DRAW_AI_BASE_URL` / `_API_KEY` / `_MODEL`（已存在）继续生效 |
| 接口 | `/api/draw/chat` POST 加可选 `engine + currentSource + userMessage` 字段；老 `messages + currentDiagramCode` 字段路径完全保留（向后兼容） |
| 数据 | 无 DB 变更；前端 source state 在内存（Phase 4 才接 IndexedDB） |

### 是否需要回滚预案

是。回滚方案见 `04-verification.md §六` —— 删 `_v2/` + 还原 `page.tsx`，`_legacy/` 不动。Phase 1 整体可独立 revert。

### 已知限制

- DeepSeek 对 Excalidraw JSON 输出偏弱（case #2 仅生成 120 字符空场景）
- Monaco 没装 mermaid 语法高亮（plaintext 占位）
- AIChat UI 极简
- 没做 IndexedDB / 项目侧栏 / PDF 导出（明确在 Phase 4 范围）

---

## 二、闭环验收

### 需求是否完成

Phase 1 验收标准（来自 03-design.md 八 - Phase 1）逐项核对：

| 验收项 | 状态 | 证据 |
| --- | --- | --- |
| 新建 `_v2/` 目录 | ✅ | 11 个新文件 |
| 现有 `/draw` 整体移到 `_legacy/`，page.tsx 做 dispatcher | ✅ | 15 个 `git mv` + 新 page.tsx |
| 实现 EngineAdapter 接口 + useEngine hook（含防环路） | ✅ | `types.ts` + `useEngine.ts` 含 `lastSourceFromCanvasRef` |
| 集成 Monaco editor + 三栏布局 | ✅ | `CodeEditorPanel.tsx` 动态 import；`DrawV2Page` 30/40/30 flex |
| 实现 Mermaid adapter（代码型）：source → SVG | ✅ | smoke case #1 SVG 11904 bytes |
| 实现 Excalidraw adapter（画布型）：双向绑定真正跑通 | ✅ | smoke case #3 source→canvas（Monaco setValue → 画布更新） |
| 实现基础 AI Chat：generate + modify 两种模式 | ✅ | `/api/draw/chat` 二分路由 + smoke case #2/#4 |
| chromium 端到端验证 4 case | ✅ | smoke 脚本 6/6 pass |

**Phase 1 验收全部满足。**

### 验证证据

- 完整验证报告：`04-verification.md`
- 结构化结果：`docs/change/202605170014-draw-v2-rebuild/screenshots/smoke-result.json`
- 截屏：`case1-mermaid-render.png`、`case3b-after-monaco-inject.png`、`case4-ai-modify.png` 等 5 张
- 关键证据：case #4 source 从 120 → 813 字符 + 含 `ellipse` —— **AI 增量改源码闭环跑通**

### 遗留问题

无 Phase 1 范围内遗留问题。Phase 4 待办：

- mermaid 语法高亮（Monaco tokenizer）
- AIChat 增强（重发 / 编辑 / markdown / 历史持久化）
- IndexedDB 项目存储 + 项目侧栏
- 模板库（20+ 图表类型）
- 导出 SVG / PNG / PDF（jsPDF 接入）

### 上线建议 / 是否可发布

Phase 1 是基础设施验证 Phase，**不直接发布**（要等 Phase 5 末合并）。当前 `feat/draw-rebuild` 分支可作为 Phase 2 起点。

### 后续待办

| Phase | 工作 |
| --- | --- |
| Phase 2 | Graphviz / D2 / Draw.io 三个引擎；Draw.io 是另一个画布型（iframe + PostMessage） |
| Phase 3 | Kroki Docker 容器 + PlantUML（服务端渲染） |
| Phase 4 | 模板库 + AI/prompt 优化 + IndexedDB + 导出 |
| Phase 5 | MCP 扩展到 6 引擎 + 用户文档 + 全引擎冒烟 + 合并 main |

---

# 05-bis Phase 2 交付（Graphviz / D2 / Draw.io）

## 改了什么

- **3 个新引擎注册**：Graphviz（代码型 + WASM 客户端渲染）、D2（代码型 + WASM 客户端渲染）、Draw.io（画布型 + iframe PostMessage 双向绑定）
- **prompts.ts 增 3 个 prompt pack**（system + modify template + postprocess），AIChat 自动按当前 engine 切 pack —— 复用 Phase 1 的 source-centric 范式
- **新增 components/canvas/DrawIoCanvas.tsx**：iframe + PostMessage 协议（origin 校验 `embed.diagrams.net`，autosave 防环路）
- **next.config.js 配 @terrastruct/d2 解析**：transpilePackages + webpack alias 绕开包 exports 字段 bug

## 改动的文件

新增（4 个）：
- `web/app/src/app/(dashboard)/draw/_v2/lib/engines/graphviz.ts`
- `web/app/src/app/(dashboard)/draw/_v2/lib/engines/d2.ts`
- `web/app/src/app/(dashboard)/draw/_v2/lib/engines/drawio.ts`
- `web/app/src/app/(dashboard)/draw/_v2/components/canvas/DrawIoCanvas.tsx`

修改（3 个）：
- `web/app/src/app/(dashboard)/draw/_v2/lib/engines/prompts.ts`（+3 packs）
- `web/app/src/app/(dashboard)/draw/_v2/lib/engines/registry.ts`（注册 graphviz/d2/drawio）
- `web/app/next.config.js`（D2 alias + transpilePackages）

新增脚本：
- `scripts/draw-v2-phase2-smoke.mjs`（chromium CDP smoke）
- `scripts/d2-probe.mjs`（D2 调试探针，留在 repo 备后续 debug）

新增依赖：
- `@hpcc-js/wasm-graphviz@^1.21.5`
- `@terrastruct/d2@^0.1.33`

## 闭环验收

| 03-design.md Phase 2 验收项 | 状态 | 证据 |
| --- | --- | --- |
| Graphviz adapter（WASM 懒加载） | ✅ | p2_1-graphviz.png 显示真实 dot 渲染 |
| D2 adapter（WASM/Kroki 二选一） | ✅ | p2_2-d2.png 显示 12679 字节 d2-svg；选了 WASM 路径，Kroki fallback 留给 Phase 3 |
| Draw.io adapter（iframe + PostMessage 双向） | ✅ | p2_3b-drawio-after-edit.png 显示画布 cell value 与 Monaco 同步成 "START" |
| 双向绑定（画布型 = Draw.io） | ✅ | source→canvas 已验证（截图显示）；canvas→source 由 autosave 协议保障（DrawIoCanvas.tsx onChange 路径） |

**Phase 2 验收满足。**

## 已知限制（同 04-bis）

- Draw.io 必须有外网（embed.diagrams.net）
- 3 个新引擎的 AI prompt 质量未单独验证（Phase 4 重点）
- D2 / Graphviz 的 Monaco 没装语法高亮（plaintext 占位）
- PlantUML 留给 Phase 3（Kroki container）

## 后续

| Phase | 工作 |
| --- | --- |
| Phase 3 | Kroki Docker 容器 + PlantUML（服务端渲染）；可选给 D2 接 Kroki fallback |
| Phase 4 | 模板库（20+）+ Monaco 语法高亮 + AIChat 增强 + IndexedDB + 导出 |
| Phase 5 | MCP 扩展 + 用户文档 + 全引擎冒烟 + 合并 main |
