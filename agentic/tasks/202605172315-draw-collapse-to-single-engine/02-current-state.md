# 02 现状分析 — Draw 折叠为单引擎

## 文档信息

- Task ID: `202605172315-draw-collapse-to-single-engine`
- 上游需求: `01-requirements.md`
- 日期: 2026-05-17

## 当前目录全图

```
web/app/src/app/(dashboard)/draw/
├── page.tsx                     dispatcher (20 行)，按 ?engine= 路由
├── _legacy/                     V1 老实现 (9 文件，drawing-agent 风格)
├── _v2/                         V2 多引擎 (29 文件)
│   ├── DrawV2Page.tsx
│   ├── components/{AIChat, CodeEditorPanel, DiagramLibrary,
│   │              EngineSelector, ExportMenu, PreviewPanel,
│   │              ProjectSidebar}.tsx
│   ├── hooks/{useDrawProject, useEngine}.ts
│   └── lib/
│       ├── engines/{registry, types, prompts,
│       │            mermaid, plantuml, graphviz, d2,
│       │            excalidraw, excalidraw-serde, drawio}.ts
│       └── {mcp-tools, monaco-languages, persistence, export, templates}.ts
└── _v3/                         V3 Agent 化 (19 文件)
    ├── DrawV3Page.tsx
    ├── components/
    │   ├── chat/{AgentInspector, AIChatV3, AttachmentTabs, MentionInput}.tsx
    │   ├── layout/{CenterPanel, LeftPanel, ResizableShell,
    │   │           RightPanel, TopToolbar}.tsx
    │   └── library/{DiagramCard, DiagramLibraryPanel, TagFilter}.tsx
    ├── hooks/{useDiagramSets, useDrawAgentChat,
    │          useLayoutPersistence, useMentionCandidates}.ts
    └── lib/{layout-defaults, types}.ts

web/app/src/app/api/draw/
├── chat/route.ts                Next.js API route，依赖 _v2/lib/mcp-tools
├── mcp/route.ts                 Next.js API route，依赖 _v2/lib/mcp-tools
└── render/route.ts              独立（与 V2/V3 无关）
```

## V3 → V2 依赖矩阵（必须先迁出再删 V2）

V3 引用了 V2 以下文件：

### V3 直接 import 的 V2 components（5 个）

| V2 文件 | 被 V3 谁引 | 计划 |
|---|---|---|
| `_v2/components/ProjectSidebar.tsx` | `_v3/components/layout/LeftPanel.tsx` | 提升到 `draw/components/` |
| `_v2/components/CodeEditorPanel.tsx` | `_v3/components/layout/CenterPanel.tsx` | 同上 |
| `_v2/components/DiagramLibrary.tsx` | `_v3/components/layout/CenterPanel.tsx` | 同上 |
| `_v2/components/EngineSelector.tsx` | `_v3/components/layout/CenterPanel.tsx` | 同上 |
| `_v2/components/ExportMenu.tsx` | `_v3/components/layout/CenterPanel.tsx` | 同上 |
| `_v2/components/PreviewPanel.tsx` | `_v3/components/layout/CenterPanel.tsx` | 同上 |

### V3 直接 import 的 V2 hooks（2 个）

| V2 文件 | 被 V3 谁引 | 计划 |
|---|---|---|
| `_v2/hooks/useDrawProject.ts` | `_v3/DrawV3Page.tsx`、`_v3/components/layout/LeftPanel.tsx` | 提升到 `draw/hooks/` |
| `_v2/hooks/useEngine.ts` | `_v3/DrawV3Page.tsx` | 同上 |

### V3 直接 import 的 V2 lib（2 个文件 + engines 子目录）

| V2 文件 | 被 V3 谁引 | 计划 |
|---|---|---|
| `_v2/lib/engines/registry.ts`（`RegisteredEngineId`） | 6 处：DrawV3Page、CenterPanel、LeftPanel、RightPanel、AIChatV3、DiagramLibraryPanel、lib/types | 整个 `engines/` 子目录提升到 `draw/lib/engines/` |
| `_v2/lib/engines/types.ts`（`EngineAdapter`, `CanvasImperativeApi`） | CenterPanel | 同上（engines 整体迁） |
| `_v2/lib/engines/{prompts,mermaid,plantuml,graphviz,d2,excalidraw,excalidraw-serde,drawio}.ts` | registry.ts 内部聚合 | 同上 |

→ **整个 `_v2/lib/engines/` 子目录（10 文件）整体迁，作为 `draw/lib/engines/`**

### V3 不引用的 V2 文件（直接删）

| V2 文件 | 外部引用 |
|---|---|
| `_v2/DrawV2Page.tsx` | 1（仅 `page.tsx` dispatcher，将一起删） |
| `_v2/components/AIChat.tsx` | 0 |
| `_v2/lib/mcp-tools.ts` | 1（仅 `api/draw/mcp/route.ts`，将一起删） |
| `_v2/lib/monaco-languages.ts` | 0 |
| `_v2/lib/persistence.ts` | 0 |
| `_v2/lib/export.ts` | 0 |
| `_v2/lib/templates.ts` | 0 |

## Next.js API routes 现状

| 路由 | 依赖 | 计划 |
|---|---|---|
| `/api/draw/chat/route.ts` | `_v2/lib/mcp-tools` | **删**（V2 chat 专用，V3 走 Go server `/api/v1/draw-agent/chat`） |
| `/api/draw/mcp/route.ts` | `_v2/lib/mcp-tools` | **删**（V2 MCP tool 调用，V3 不用） |
| `/api/draw/render/route.ts` | 独立（PlantUML 服务端转 PNG） | **保留**（如果 V3 哪里要服务端 render PNG） |

## 后端 drawchat 模块现状

`pkg/api/drawchat/dto.go`（部分）：

```go
type ChatRequest struct {
    V       int    `json:"v"`        // 当前 V3 fixed = 3
    Engine  string `json:"engine"`
    Message string `json:"message"`
    Source  string `json:"source"`
}
```

`pkg/api/drawchat/handler.go` 和 `service.go` 当前**没有**根据 V 做分支（V 字段只是 protocol versioning 占位），所以删 V 字段不会引起逻辑改动；前端 `useDrawAgentChat.ts` 的 fetch body 同步删 `v: 3` 即可。

## 路由 dispatcher 现状

`draw/page.tsx`（20 行）：

```tsx
export default function DrawPage({ searchParams }: { searchParams?: SearchParams }) {
    const engine = searchParams?.engine
    if (engine === 'legacy') return <LegacyDrawPage />
    if (engine === 'v2') return <DrawV2Page />
    return <DrawV3Page />
}
```

**改造方案**：直接 `export default function DrawPage()` 渲染 V3 内容（实质把 `_v3/DrawV3Page.tsx` 的 body 搬到 page.tsx），不再 dispatch。`?engine=` 参数被 Next.js 当作 unknown query 忽略——所以「硬 404」要靠在 page.tsx 启 head 加 `if (searchParams?.engine) return notFound()` 主动判断。

## 硬编码 V3 URL 全 grep

```
grep -rn "engine=v2\|engine=v3\|engine=legacy" web/app/src
```

预计命中：

- `_v3/components/library/DiagramLibraryPanel.tsx`（详情抽屉「在 Draw 中打开」生成 `?engine=v3#load-diagram=`）
- `app/(dashboard)/diagram-sets/_components/DiagramDetailDrawer.tsx`（同上）
- `scripts/draw-v3-smoke.mjs`（smoke 测 V1 + V7 路由）

→ 全部改为 `/draw#load-diagram=<id>`（如果需要保留 deep link）或简化为 `/draw`。

## 命名清理对照表（A3 验收）

| 旧 | 新 |
|---|---|
| `_v3/`、`_v2/`、`_legacy/` 子目录 | 删除（_v3 内容上提到 draw/） |
| `DrawV3Page` | 不再存在（成为 `page.tsx` 默认导出） |
| `AIChatV3` | `AIChat` |
| `useDrawAgentChat` | 保留（命名本就没 V3） |
| `useDiagramSets` / `useLayoutPersistence` / `useMentionCandidates` | 保留（不带 V3） |
| chat payload `{ v: 3, engine, message, source }` | `{ engine, message, source }` |
| URL `/draw?engine=v3` | `/draw` |
| URL `/draw?engine=v2` | `404` |
| URL `/draw?engine=legacy` | `404` |
| smoke `scripts/draw-v3-smoke.mjs` | 保留文件名（部署 namespace 历史；内容更新「V7 旧 URL 应 404」） |

## 删除清单（汇总）

### 直接删（不需迁出）

- `_v2/DrawV2Page.tsx`
- `_v2/components/AIChat.tsx`
- `_v2/lib/mcp-tools.ts`
- `_v2/lib/monaco-languages.ts`
- `_v2/lib/persistence.ts`
- `_v2/lib/export.ts`
- `_v2/lib/templates.ts`
- `_legacy/`（整个 9 文件）
- `api/draw/chat/route.ts`
- `api/draw/mcp/route.ts`

### 先迁出再删 `_v2/` 目录

- `_v2/components/{ProjectSidebar, CodeEditorPanel, DiagramLibrary, EngineSelector, ExportMenu, PreviewPanel}.tsx` → `draw/components/`
- `_v2/hooks/{useDrawProject, useEngine}.ts` → `draw/hooks/`
- `_v2/lib/engines/{10 文件}` → `draw/lib/engines/`

### 提升

- `_v3/DrawV3Page.tsx` → 改为 `draw/page.tsx`（默认导出名 `DrawPage`）
- `_v3/components/*` → `draw/components/`
- `_v3/hooks/*` → `draw/hooks/`
- `_v3/lib/*` → `draw/lib/`

### 改名

- `AIChatV3.tsx` → `AIChat.tsx`（与即将删除的 `_v2/AIChat.tsx` 错开删除顺序：先删 V2，再迁 V3 改名）

## 后端改动清单

- `pkg/api/drawchat/dto.go` 去 `V int` 字段
- `pkg/api/drawchat/{handler,service}.go` 若无 V 使用即 0 改动；grep 验证

## 文档改动清单

- `docs/draw-user-guide.md` 整体重写（删 V1/V2/V3 三模块对照表，改为单引擎说明）
- 上游 task 历史不动（CLAUDE.md 归档规则）

## 依赖图（最终目录形态）

```
web/app/src/app/(dashboard)/draw/
├── page.tsx                       (DrawPage 默认导出，原 DrawV3Page 内容)
├── components/
│   ├── chat/{AgentInspector, AIChat, AttachmentTabs, MentionInput}.tsx
│   ├── layout/{CenterPanel, LeftPanel, ResizableShell, RightPanel, TopToolbar}.tsx
│   ├── library/{DiagramCard, DiagramLibraryPanel, TagFilter}.tsx
│   ├── CodeEditorPanel.tsx        (来自 _v2)
│   ├── DiagramLibrary.tsx         (来自 _v2)
│   ├── EngineSelector.tsx         (来自 _v2)
│   ├── ExportMenu.tsx             (来自 _v2)
│   ├── PreviewPanel.tsx           (来自 _v2)
│   └── ProjectSidebar.tsx         (来自 _v2)
├── hooks/
│   ├── useDiagramSets.ts
│   ├── useDrawAgentChat.ts
│   ├── useDrawProject.ts          (来自 _v2)
│   ├── useEngine.ts               (来自 _v2)
│   ├── useLayoutPersistence.ts
│   └── useMentionCandidates.ts
└── lib/
    ├── engines/                   (来自 _v2，10 文件整迁)
    ├── layout-defaults.ts
    └── types.ts
```

最终：1 page.tsx + 14 components + 6 hooks + 3 lib root + 10 engines lib = **34 文件**（之前 _v2 + _v3 + _legacy + page 合计 58 文件，删减 41%）。

## 关联记忆

- [[project_draw_v2_status]]
