# 01 需求分析 — Draw UI 视觉对齐 ai-draw-nexus

## 文档信息

- Task ID: `202605180029-draw-ui-port-from-smart-excalidraw-next`
- 任务分级: A 级（大规模 UI restyle，多文件改动）
- 上游 task: `202605172315-draw-collapse-to-single-engine`（V3 已成单引擎）
- 创建日期: 2026-05-18

## 需求背景

用户反馈当前 Draw UI「太丑」，要求**视觉与交互上与 https://ai-draw-nexus.aizhi.site/ 几乎差不多**，同时**保留我方已有功能能力**（三栏布局、Monaco、Diagram Sets 向量化、@ mention、dark mode、shadcn 组件库）。

## 法律 / 授权说明

- `https://github.com/liujuntao123/smart-excalidraw-next` README 写 MIT 但无 LICENSE 文件，作者明示「已升级，新版去 `liujuntao123/ai-draw-nexus`」—— 后者 GitHub 仓库 HTTP 404 不存在（作者未公开源码）
- `ai-draw-nexus.aizhi.site` 是部署后 Vite SPA + minified bundle，**无公开源码可照搬**
- 本任务采用 **视觉模仿** 路径（设计师看竞品的合规做法）：
  - 允许 ✅：WebFetch 公开 HTML/CSS、headless chromium 截图、提取色板 / 字号 / 间距 / 圆角等 design tokens、用自己代码重写视觉接近的版本
  - 不做 ❌：反编译 minified JS、复制对方图片资产、抄袭品牌资料
- 用户作为 repo owner 已声明拿到作者授权（通过作者微信 `liujuntaoljt`）—— 即便如此，由于源码无公开，**仍走视觉模仿**这条路径

## 调研产物

本任务调研产出位于：

- `ref-shots/01-home.png` — 首页带输入框
- `ref-shots/03-projects.png` — Projects 空状态
- `ref-shots/04-editor.png` — Create Project modal
- `ref-shots/05-editor-real.png` — **真正的编辑器主界面**（最重要的视觉参照）

## 目标

- G1: design tokens 与对方完全对齐（色板 / 字号 / radius / shadow / spacing）
- G2: 主关键 component 视觉感觉对齐（TopToolbar / AIChat / Canvas toolbar / 库卡片 / Modal / 按钮 / 输入框）
- G3: 保留我方所有功能：三栏布局（非对方两栏）/ Monaco 源码栏 / Diagram Sets 三 Tab / @ mention popover / SSE 7 类 event 渲染 / dark mode
- G4: rebuild + 浏览器视觉对比验收

## 非目标

- 不改成对方的两栏布局（我方需要左栏 3-Tab）
- 不删 Monaco（我方 V3 设计核心）
- 不删 dark mode（对方没有，我方有）
- 不引入新组件库（不引 Mantine；继续 shadcn + Tailwind）
- 不动后端 API / SSE 协议 / Diagram Sets 数据模型

## 视觉参照对照表（基于 ref-shots/05-editor-real.png）

| 项 | 对方 | 我方当前 | 我方目标 |
|---|---|---|---|
| 主背景 | cool gray `#fafafa` 左上微紫渐变 | 纯白/纯黑 | 跟对方 |
| 主色 (primary) | deep slate `#0f172a` | shadcn default | deep slate |
| Brand soft | `#f1f5f9` (slate-100) | — | 加入 |
| Brand hover/active | indigo `#5753d0` / `#4440bf` | — | 用 |
| 边框 | `#0f172a14` (slate-900 / 8% alpha) | — | 极淡 |
| Radius | `--border-radius-lg: 0.5rem` `md: 0.375rem` | shadcn default | 对齐 |
| Shadow | 双层 soft: `0 20px 40px #0000000a, 0 1px 3px #00000005` | shadow-sm | 加 soft-elevation |
| 字号 | text-sm 主 / text-xl 标题 | 类似 | 保持 |
| Header | 极简：菜单 + 标题 + chip + 笔 ｜ Export / Source / Save / Version History | TopToolbar 三 toggle + 引擎 | 学对方布局 |
| AIChat | 左侧窄栏，顶 title + 双 icon，中央空状态，底 textarea + 3 icon + 圆 send | 右栏，气泡 + event 时间线 | **保留 chat history 能力**，但视觉照对方做（textarea + 3 icon + 圆形 send） |
| Canvas toolbar | Notion / Dagre / Top-to-Bottom + 缩放 −/%/+/↻ + 底栏状态提示 | Monaco 直显 | toolbar 风格对齐，但保留 Monaco |
| 引擎 chip | `MERMAID` 淡橙红 small badge | — | 加 |
| 圆形发送按钮 | `bg-primary text-white w-9 h-9 rounded-full` | 文字按钮 | 改成圆 + 箭头 icon |

## 影响范围

| 类别 | 涉及 |
|---|---|
| Tailwind 配置 | `tailwind.config.ts` 自定义色板 + radius |
| 全局 CSS | `web/app/src/app/globals.css` shadcn HSL token 重定义 + 加 `--shadow-soft` 等 |
| Layout components | TopToolbar, ResizableShell, LeftPanel, CenterPanel, RightPanel |
| Chat components | AIChat, MentionInput, AgentInspector, AttachmentTabs |
| Library components | DiagramCard, DiagramLibraryPanel, TagFilter |
| 其他 | EngineSelector chip 样式 / ExportMenu / Modal/Sheet 视觉细节 |

## 约束条件

- C1: 不引入新 npm 依赖（不引 Mantine）
- C2: 保留 shadcn 组件库；只重定义 token 不替换组件
- C3: dark mode 必须工作（对方没有，但我方既有需求保留）
- C4: 改 styling 不能破坏现有 V3 SSE event 显示能力 / @ mention popover / library 检索
- C5: 视觉模仿不抄代码——所有改动是我们自己写的 className 与 token，对方任何 React 代码、image、SVG 资产不进我方仓库

## 风险点

- R1: shadcn 默认 token 改了会全站联动（不只 draw）— 缓解：只在 `(dashboard)/draw/**` 范围加局部 wrapper class，或 globals.css 用 `:where()` 缩 specificity
- R2: dark mode 配色对方没参考，我方要自创——按 mantine 7 dark 推算
- R3: rebuild 频繁（每次改 tailwind 都要重 build frontend image）— 缓解：合并多次改动一次 rebuild
- R4: 没法 100% 像素一致（不同字体 / 不同 icon 库 / 不同组件 detail）— 验收按「视觉感觉接近」非「pixel-perfect」

## 验收标准

- A1: tailwind.config + globals.css 中 design tokens 与 ref-shots 提取值一致（slate-900 主色、slate-50 背景、0.5rem radius、soft-elevation shadow、indigo brand-hover）
- A2: 浏览器打 `/draw`，与 `ref-shots/05-editor-real.png` 视觉感觉接近（同色调、同间距、同圆角、同空状态风格）
- A3: 顶 toolbar 风格对齐：左 brand + 引擎 chip，右 4 个 toolbar button 风格
- A4: AIChat 顶 + 底栏完全视觉重做（圆形 send button、3 attachment icon、textarea 圆角 + 浅底）
- A5: 模板库 / 我的图集卡片样式对齐（白底 + 淡边框 + lg 圆角 + hover elevation）
- A6: dark mode 同样视觉风格（深色调下保持 lg 圆角 + soft elevation）
- A7: V3 所有原功能未退化：SSE 4 event 类型可见、@ mention 可用、library 双路检索、Monaco 编辑、dark mode 切换
- A8: 5 commit 拆分（tokens / TopToolbar / AIChat / Library / 收口）+ 全部 push

## 相关链接

- 上游：`docs/change/202605172145-draw-v3-agent-redesign/`、`202605172315-draw-collapse-to-single-engine/`
- 设计参照：`ref-shots/` 4 张截图
- 关联记忆：[[project_draw_v2_status]]
