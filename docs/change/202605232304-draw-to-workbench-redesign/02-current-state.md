# 02 - 现状分析

- Task ID: 202605232304-draw-to-workbench-redesign
- 日期：2026-05-23

数据来源：Explore subagent 全仓 grep + 文件清点（"非常彻底" 广度）。

## 一、/draw 模块文件结构

```text
web/app/src/app/(dashboard)/draw/
├── page.tsx                            16 行  路由入口；dynamic=force-dynamic
├── DrawShell.tsx                       224 行  核心容器：TopToolbar+ResizableShell+CanvasArea+FloatingSourcePanel
├── components/
│   ├── layout/
│   │   ├── ResizableShell.tsx          可调宽两栏壳
│   │   ├── TopToolbar.tsx              ~7KB  顶栏（引擎/主题/Source/Save/Export）
│   │   ├── CanvasArea.tsx              ~7KB  右栏画布区
│   │   ├── RightPanel.tsx              0.9KB 左栏壳（承 AIChat）
│   │   └── FloatingSourcePanel.tsx     ~3.5KB 浮窗源码编辑
│   ├── canvas/
│   │   ├── DrawIoCanvas.tsx            ~3.6KB iframe 双向绑定
│   │   └── ExcalidrawCanvas.tsx        ~9.1KB Excalidraw 实例
│   ├── chat/
│   │   ├── AIChat.tsx                  ~15.5KB 聊天主界面
│   │   ├── MentionInput.tsx            ~8.8KB @mention 输入
│   │   ├── AgentInspector.tsx          ~5KB  reasoning/tool_use 展开
│   │   └── AttachmentTabs.tsx          ~2.2KB 附件页签
│   ├── library/
│   │   ├── DiagramCard.tsx             ~14KB  grid/compact 双模式
│   │   └── TagFilter.tsx               ~2.3KB
│   ├── DiagramLibrary.tsx              161 行 三标签库 modal
│   ├── EngineSelector.tsx              38 行  引擎下拉
│   ├── PreviewPanel.tsx                286 行 各引擎预览
│   ├── CodeEditorPanel.tsx             63 行  Monaco 包装
│   ├── ExportMenu.tsx                  105 行 PNG/SVG/PDF
│   └── SaveAsDialog.tsx                143 行
├── hooks/
│   ├── useEngine.ts                    83 行
│   ├── useDrawProject.ts               150 行
│   ├── useDrawAgentChat.ts             302 行
│   ├── useDiagramSets.ts               167 行
│   ├── useLayoutPersistence.ts         95 行
│   └── useMentionCandidates.ts         125 行
└── lib/
    ├── engines/
    │   ├── registry.ts / types.ts
    │   ├── mermaid.ts / plantuml.ts / d2.ts / graphviz.ts
    │   ├── drawio.ts / excalidraw.ts / excalidraw-json.ts / excalidraw-serde.ts / excalidraw-arrows.ts
    │   ├── markmap.ts
    │   └── prompts.ts                  ~10KB  Agent 各阶段提示词
    ├── persistence.ts                  130 行 IndexedDB 项目存储
    ├── chat-history.ts                 68 行  IndexedDB 会话存储
    ├── types.ts                        60 行
    ├── templates.ts                    598 行 内置代码模板
    ├── export.ts                       135 行
    ├── layout-defaults.ts              32 行
    └── monaco-languages.ts             129 行
```

总计：约 46 个 TS/TSX 文件，~2870 行。

## 二、路由 / 导航 / i18n 引用面

### 2.1 路由 href 引用

| 文件 | 行号 | 当前 href |
|---|---|---|
| `web/app/src/components/layout/top-navbar.tsx` | 52 | `'/draw'`（顶部导航 navItems 第 7 项） |
| `web/app/src/app/page.tsx` | 46 | `'/draw'`（首页模块卡片） |
| `web/app/src/app/page.tsx` | 72 | `"/draw"`（首页顶栏 nav Link） |
| `web/app/src/app/(dashboard)/diagram-sets/_components/DiagramDetailDrawer.tsx` | 待 grep | 含 "Open in Draw" 链接 → `/draw#load-diagram=<uuid>` |

### 2.2 i18n 键引用

| 键 | EN | ZH | 消费方 |
|---|---|---|---|
| `layout.draw` | Draw | 绘图 | top-navbar |
| `home.nav.draw` | Draw | 绘图 | 首页 nav |
| `home.module.draw.title` | Draw | 绘图 | 首页卡片 |
| `home.module.draw.desc` | "Draft Mermaid, PlantUML, ..." | "在一个工作台里编写 ..." | 首页卡片 |
| `draw.loadedDiagram` | "Loaded diagram: {name}" | 已加载图集：{name} | DrawShell |
| `draw.emptyDiagram` | "Diagram is empty, cannot load" | 该图集为空，无法加载 | DrawShell |
| `draw.loadFailed` | "Failed to load diagram" | 加载图集失败 | DrawShell |
| `diagramSets.noInlinePreview` | "Engine ({engine}) has no inline preview. Open in Draw to view." | "该引擎（{engine}）暂无内嵌预览，请在 Draw 中打开查看" | diagram-sets 详情 |

### 2.3 跨模块代码引用（不通过 import）

| 文件 | 关系 |
|---|---|
| `diagram-sets/_components/DiagramDetailDrawer.tsx` | "Open in Draw" 按钮 + `#load-diagram=<uuid>` hash 协议 |
| `codesets/[id]/agent/run/[slug]/page.tsx` | 调 `api.diagramSets.list/versions`（与 draw 模块共用 API，不直接耦合 draw 代码） |

**结论**：draw 模块对外几乎零 import 耦合（仅 `@/lib/api` 与 `@/lib/i18n`），外部对 draw 的 import 也为零；耦合点全部经由 **URL/hash 协议** 或 **共用后端 API**。这对迁移非常友好。

### 2.4 后端 API

| 路径 | 角色 | 是否需改 |
|---|---|---|
| `api.diagramSets.*`（前端 client） | 图集 CRUD | ❌ 不动 |
| `/api/draw/render` server route | Mermaid/PlantUML/Graphviz SSR | ❌ 不动（稳定后端契约） |

## 三、tack 模板参考

```text
web/app/src/app/(dashboard)/tack/
├── layout.tsx     ← Tabs 容器（tabs 数组定义 6 项）
├── page.tsx       ← 总览（5 张子页卡片）
└── {tools,skills,workflows,memory,llm}/page.tsx
```

`tack/layout.tsx` 的 Tab 渲染模式可直接复用为 `workbench/layout.tsx`。

## 四、不存在但相关的命名

- `/workbench` —— 尚未存在（本任务创建）
- `/workbench/{doc,code}` —— 尚未存在（本任务建占位）
- `/tasks/generation` —— 已存在，是**观测面**（生成任务历史）；workbench 是**交互面**（创建/编辑）

## 五、已知问题与风险

- 46 文件大面积 git mv 容易遗漏 import 路径——但本仓 `@/*` 别名指向 `src/`，目录移动不影响别名 import
- `.next/types` 会缓存旧路由类型，tsc 第一次跑会报错（前次 tack 任务已遇到，需 `rm -rf .next/types/app/(dashboard)/draw`）
- DiagramLibrary modal 中的"打开图集"逻辑也走 hash 协议——必须同步更新跳转链接构造

## 六、命令记录摘要

详见 `commands.md`，本步骤仅做 Explore（read-only 摸底）。
