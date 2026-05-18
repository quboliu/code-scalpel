# 02 现状分析 — Draw UI 视觉对齐

## 文档信息

- Task ID: `202605180029-draw-ui-port-from-smart-excalidraw-next`
- 日期: 2026-05-18

## 当前文件 inventory（要 restyle 的）

```
web/app/src/app/(dashboard)/draw/
├── page.tsx                       (server, 404 判断)
├── DrawShell.tsx                  (client 编排)
├── components/
│   ├── chat/{AgentInspector, AIChat, AttachmentTabs, MentionInput}.tsx
│   ├── layout/{CenterPanel, LeftPanel, ResizableShell, RightPanel, TopToolbar}.tsx
│   ├── library/{DiagramCard, DiagramLibraryPanel, TagFilter}.tsx
│   └── (V2 复用) {ProjectSidebar, CodeEditorPanel, DiagramLibrary, EngineSelector, ExportMenu, PreviewPanel}.tsx
├── hooks/...
└── lib/...
```

加全局：

- `web/app/tailwind.config.ts`（色板 + radius 自定义）
- `web/app/src/app/globals.css`（shadcn HSL token + 自定义 shadow / spacing 变量）

## 当前 design tokens（来自 globals.css）

shadcn 默认主题：

- `--primary: 222.2 47.4% 11.2%` → 已经接近 deep slate `#0f172a` ✅
- `--background: 0 0% 100%` → 纯白（对方是 `#fafafa` 微 cool tone）
- `--border: 214.3 31.8% 91.4%` → 浅蓝灰（对方是 `#0f172a14` 8% alpha slate）
- `--radius: 0.5rem` → 已对齐 ✅
- `--card / --muted / --accent` 等都是 shadcn 默认

→ shadcn primary + radius 已对齐；要改的是 background / border / 新增 brand-hover / brand-active / shadow tokens。

## 对方 design tokens（U1 调研产物，详见 01 §视觉参照对照表）

提取自 `https://ai-draw-nexus.aizhi.site/assets/index-iKcPMFgV.css`（公开 CSS bundle）：

```css
--color-brand: #0f172a;
--color-brand-soft: #f1f5f9;
--color-brand-hover: #5753d0;   /* indigo hover */
--color-brand-active: #4440bf;
--color-background: #f8fafc;
--color-border: #0f172a14;
--border-radius-lg: 0.5rem;
--border-radius-md: 0.375rem;
--shadow-soft: 0 20px 40px #0000000a, 0 1px 3px #00000005;
--shadow-strong: 0 30px 60px #00000014, 0 8px 24px #0000000a;
--shadow-float: 0 24px 50px #0000001f, 0 10px 22px #0000000f;
```

## 当前 UI 与目标视觉差距（来自 ref-shots 截图）

| Panel | 当前 | 目标 | 改动量 |
|---|---|---|---|
| TopToolbar | 三 toggle button + 引擎 label 直显 | 极简：menu icon + 标题 + 引擎 chip + 笔 ｜右 4 toolbar btn | 中 |
| LeftPanel 模板库 Tab | 卡片堆叠（默认 shadcn 视觉） | 大圆角 + 极淡边框 + hover elevation + 标签 chip 用淡彩 | 中 |
| LeftPanel 我的图集 Tab | 占位 | 同模板库卡片风格 | 小 |
| LeftPanel 项目 Tab | 列表 | 卡片简洁化 | 小 |
| CenterPanel Canvas | Monaco + Canvas split + EngineSelector + ExportMenu 顶栏 | 学对方 toolbar 风格（图标按钮组）+ 底栏状态提示 | 中 |
| AIChat | 气泡 + event 时间线 + textarea | 顶 title 双 icon + 中空状态 + 底 textarea + 3 attach icon + **圆形 send btn** | 大 |
| 引擎 chip 标识 | `mermaid · code-renderer` | 淡橙红 `MERMAID` small badge | 小 |

## 实施次序约束

- token 必须先落（U4）—— 后续所有 component restyle 才能引用新 token
- TopToolbar / AIChat 是 **最显眼** 的两块，优先级 P0（U5 / U6）
- 库卡片 P1（U7）
- 最后整体 rebuild + 浏览器验（U8）

## 关联记忆

- [[project_draw_v2_status]]
