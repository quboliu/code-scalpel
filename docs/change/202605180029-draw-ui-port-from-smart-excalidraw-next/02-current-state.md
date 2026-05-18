# 02 现状分析 — Draw V3 UI 视觉对齐（U2b 回填）

## 文档信息

- Task ID: `202605180029-draw-ui-port-from-smart-excalidraw-next`
- 日期: 2026-05-18
- 备注: U2b 回填，反映已 ship 后的真实代码结构（commit 53850a5 / f2b611f 之后）

## 实际 ship 文件 inventory

### Draw 模块根

```
web/app/src/app/(dashboard)/draw/
├── page.tsx                       (16 行，server component，force-dynamic，拒绝旧 ?engine 参数)
├── DrawShell.tsx                  (101 行，client 顶层编排，两栏 + 浮窗)
├── components/
│   ├── DiagramLibrary.tsx         (161 行，模板库 modal，分类 tab + 引擎彩色 thumbnail)
│   ├── PreviewPanel.tsx           (148 行，6 引擎 SVG 预览 + normalizeSvg + zoom)
│   ├── CodeEditorPanel.tsx        (49 行，Monaco 壳，仅 FloatingSourcePanel 内部使用)
│   ├── EngineSelector.tsx         (38 行，6 引擎按钮组)
│   ├── ExportMenu.tsx             (81 行，导出菜单 SVG/PNG/PDF)
│   ├── ProjectSidebar.tsx         (122 行，V2 复用，当前 UI 路径未引用)
│   ├── canvas/
│   │   ├── ExcalidrawCanvas.tsx   (165 行，0.18 受控集成，强制 import index.css)
│   │   └── DrawIoCanvas.tsx       (90 行，iframe 嵌入)
│   ├── chat/
│   │   ├── AIChat.tsx             (~150 行，左栏 AI Assistant，header + 空状态 + 消息列 + composer)
│   │   ├── MentionInput.tsx       (@mention textarea)
│   │   ├── AttachmentTabs.tsx     (附件 tabs)
│   │   └── AgentInspector.tsx     (SSE event 展开)
│   ├── layout/
│   │   ├── ResizableShell.tsx     (45 行，两栏壳 28:72，react-resizable-panels v4)
│   │   ├── TopToolbar.tsx         (164 行，极简化 + 引擎 chip + Source btn + 主题切换)
│   │   ├── RightPanel.tsx         (26 行，AIChat 包装器，名字沿用 V2 历史)
│   │   ├── CanvasArea.tsx         (128 行，顶 toolbar + 中 Canvas/Preview + 底 hint)
│   │   ├── FloatingSourcePanel.tsx (81 行，右下浮窗 + Monaco + Pin/Live + Copy)
│   │   ├── LeftPanel.tsx          (62 行，⚠ 死代码，DrawShell 已不引用)
│   │   └── CenterPanel.tsx        (140 行，⚠ 死代码，DrawShell 已不引用)
│   └── library/
│       ├── DiagramLibraryPanel.tsx (50+ 行，⚠ 死代码)
│       ├── DiagramCard.tsx         (100+ 行，⚠ 死代码)
│       └── TagFilter.tsx           (60+ 行，⚠ 死代码)
├── hooks/
│   ├── useDrawProject.ts          (132 行)
│   ├── useEngine.ts               (83 行，6 引擎切换 + source 双向绑定)
│   ├── useDiagramSets.ts          (143 行，分页/搜索/标签过滤)
│   ├── useDrawAgentChat.ts        (215 行，SSE 7 类 event + source delta 推送)
│   ├── useMentionCandidates.ts    (125 行)
│   ├── useLayoutPersistence.ts    (95 行，layout state + theme)
│   └── templates.ts               (68 行配对)
└── lib/
    ├── engines/
    │   ├── registry.ts            (34 行，6 引擎注册表)
    │   ├── types.ts               (60 行，EngineAdapter 接口)
    │   ├── mermaid.ts / plantuml.ts / graphviz.ts / d2.ts / excalidraw.ts / drawio.ts
    │   ├── excalidraw-serde.ts    (canvas 数据序列化)
    │   └── prompts.ts             (7.4KB，LLM 系统 prompt)
    ├── types.ts                   (60 行，ChatMessage / AgentEvent)
    ├── templates.ts               (568 行，23 个内置模板)
    ├── export.ts                  (135 行，多格式导出)
    ├── persistence.ts             (130 行)
    ├── layout-defaults.ts         (32 行)
    └── monaco-languages.ts        (104 行)
```

**总规模**：46 个 .tsx/.ts 文件，约 4,400 行。

### 全局 styling

- `web/app/tailwind.config.ts` — 已扩展 `brand-soft/brand-hover/brand-active`、`surface-{lowest,low,high}`、`shadow-soft/strong/float`
- `web/app/src/app/globals.css` — 已新增 `--color-surface-*` 变量，dark mode 同步

### 部署

- `deployments/docker-compose.drawv3-smoke.yml` — 4 服务：postgres (5533) / plantuml (内网) / server (8280) / frontend (3200)；`EMBEDDING_DIMENSIONS=1024` 钉死

## 实际 UI 主路径（DrawShell 真实引用图）

```
DrawShell
├── TopToolbar         (顶部 56px，主题切换 + Source 按钮触发浮窗)
├── ResizableShell     (主体两栏)
│   ├── left  → RightPanel (≈28%, 命名沿用 V2)
│   │           └── AIChat (header + empty state + msg list + composer)
│   └── right → CanvasArea (≈72%)
│               ├── 顶 toolbar: EngineSelector + DiagramLibrary(modal trigger) + zoom + ExportMenu
│               ├── 中央: ExcalidrawCanvas / DrawIoCanvas / PreviewPanel(SVG)
│               └── 底栏: "Wheel scroll | Ctrl+Wheel zoom | Drag to pan"
└── FloatingSourcePanel?  (条件渲染，TopToolbar 的 Source 按钮触发)
```

**关键观察**：

- 三栏 (V2/v1 假设) 已**完全退役**，DrawShell 不再 import LeftPanel / CenterPanel
- 模板库**改为 modal**（DiagramLibrary，CanvasArea 顶栏触发），原 `library/DiagramLibraryPanel` 没用
- 「我的图集 / 项目」三 Tab UI 入口**暂未暴露**（底层 `useDiagramSets` + `/api/v1/diagrams` 仍可用，后续可重新挂入）
- Source 编辑**改为浮窗**（FloatingSourcePanel）+ 实时双向同步，不再有 Monaco 常驻区

## 死代码清单（DrawShell 已不 import，建议后续清理）

| 文件 | 行数 | 原用途 | 当前替代方案 |
|---|---|---|---|
| `components/layout/LeftPanel.tsx` | 62 | V2/v1 左栏三 Tab 常驻 | DrawShell 不引用；模板库改 modal；其它 Tab 暂不暴露 |
| `components/layout/CenterPanel.tsx` | 140 | V2/v1 中栏 Canvas+Code 垂直拖拽 | DrawShell 不引用；CanvasArea 取代 |
| `components/library/DiagramLibraryPanel.tsx` | 50+ | LeftPanel 内嵌的库浏览面板 | DrawShell 不引用 |
| `components/library/DiagramCard.tsx` | 100+ | 库卡片组件 | DrawShell 不引用；模板库 modal 内联了卡片样式 |
| `components/library/TagFilter.tsx` | 60+ | 标签 chip 过滤 | DrawShell 不引用 |
| `components/ProjectSidebar.tsx` | 122 | V2 项目列表侧栏 | 当前 UI 路径未引用 |

清理本身不在本任务范围（用户聚焦视觉对齐 + 文档收口），但在 05-delivery.md 的「遗留待办」中列入。

## Design tokens 现状

### shadcn 默认主题（保持）

- `--primary: 222.2 47.4% 11.2%` → deep slate `#0f172a` ✅ 与对方对齐
- `--radius: 0.5rem` → 0.5rem ✅ 与对方对齐

### 本任务新增（已落地，`tailwind.config.ts` extend）

```ts
colors: {
  'brand-soft': '#f1f5f9',
  'brand-hover': '#5753d0',
  'brand-active': '#4440bf',
  surface: {
    lowest: 'var(--color-surface-lowest)',
    low: 'var(--color-surface-low)',
    high: 'var(--color-surface-high)',
  },
},
boxShadow: {
  soft: '0 20px 40px rgba(0,0,0,0.04), 0 1px 3px rgba(0,0,0,0.02)',
  strong: '0 30px 60px rgba(0,0,0,0.08), 0 8px 24px rgba(0,0,0,0.04)',
  float: '0 24px 50px rgba(0,0,0,0.12), 0 10px 22px rgba(0,0,0,0.06)',
},
```

### CSS variables（`globals.css`）

亮色：
```css
--color-surface-lowest: #ffffff;
--color-surface-low: #fafafa;
--color-surface-high: #f1f5f9;
```

暗色：
```css
--color-surface-lowest: #0a0a0a;
--color-surface-low: #141414;
--color-surface-high: #1a1a1a;
```

### 实际使用确认

- `FloatingSourcePanel` 用 `shadow-float`
- `DiagramLibrary` modal 容器用 `shadow-float`、卡片 hover 用 `hover:shadow-soft`
- `AIChat` send button 用 `shadow-soft`
- `PreviewPanel` hint card 用 `shadow-soft`

## 后端 API 现状（draw 相关）

`pkg/api/router.go` 注册：

```
GET    /api/v1/diagrams              List (q, engine, source_kind, tags, page, page_size)
POST   /api/v1/diagrams              Create
GET    /api/v1/diagrams/:id          Get
PATCH  /api/v1/diagrams/:id          Update
DELETE /api/v1/diagrams/:id          Delete
POST   /api/v1/diagrams/:id/reindex  手动触发 embedding 重建
POST   /api/v1/diagrams/search       向量相似度搜索
```

全部要求 authMiddleware（Bearer token）。CORS 走 `AllowCredentials=false`（与 client `credentials` 配套，详见 [[feedback-cors-credentials]]）。

## 6 引擎现状（已 ship + 关键 bug 已修）

| Engine | 类型 | 渲染组件 | 关键修复 commit |
|---|---|---|---|
| Mermaid | code → client SVG | PreviewPanel | 45b0dcf (SVG fit-to-container) |
| PlantUML | code → server SVG | PreviewPanel | 3ea5ec9 (normalizeSvg 剥 preserveAspectRatio=none) |
| Graphviz | code → client SVG | PreviewPanel | — |
| D2 | code → client SVG | PreviewPanel | 4c10288 (D2 不渲染根治) / 45b0dcf (溢出修) |
| Excalidraw | canvas | ExcalidrawCanvas | af251ed (强制 import `@excalidraw/excalidraw/index.css`，修 588px 巨型 SVG bug) |
| Draw.io | iframe | DrawIoCanvas | 4c10288 (0 高度根治) |

均已通过 drawv3-smoke 浏览器实拍验证（详见 04-verification.md）。

## 部署现状（drawv3-smoke）

`deployments/docker-compose.drawv3-smoke.yml`：

| 服务 | 容器名 | Host 端口 | 内部端口 |
|---|---|---|---|
| postgres | drawv3-postgres | 5533 | 5432 (pgvector:pg16) |
| plantuml | drawv3-plantuml | — | 8080 (容器网络内部) |
| server | drawv3-server | 8280 | 8080 |
| frontend | drawv3-frontend | 3200 | 3000 |

特点：
- Docker network `drawv3-smoke` (bridge)
- 数据卷 `./.data-drawv3/*` 与主 compose 隔离
- `restart: "no"` 手停后不自启
- `NEXT_PUBLIC_API_URL=http://localhost:8280` 烧死，浏览器必须从 localhost 访问
- `EMBEDDING_DIMENSIONS=1024` 钉死 (commit f2b611f)，匹配已写入 DB 的 SiliconFlow bge-m3 维度
- LLM/Embedding 凭证留空（smoke 模式，需手动配 env 或外部传入）

## 实施次序约束（已完成回顾）

- token 必须先落（U4） → 已 land
- 两栏架构改造（U5）→ 已 land
- TopToolbar / AIChat（U5/U6）最显眼优先 → 已 land
- 6 引擎 bug 收口（中途穿插） → 全部 land（commit 列表见 03-design.md）
- 模板库 modal + 卡片视觉（U7） → 已 land (commit 53850a5)
- 文档回填（U1b/U2b） → **本文档即 U2b 产出**
- attribution (U3) → 待做
- rebuild + smoke + 04/05/commands (U8) → 待做

## 关联记忆

- [[project_draw_v3_status]]、[[project_draw_v2_status]]
- [[feedback-cors-credentials]]、[[feedback-llm-creds-handling]]
