# 01 需求分析 — Draw V3 UI 视觉对齐 ai-draw-nexus

## 文档信息

- Task ID: `202605180029-draw-ui-port-from-smart-excalidraw-next`
- 任务分级: A 级（大规模 UI restyle + 布局架构变更，多文件改动）
- 上游 task: `202605172315-draw-collapse-to-single-engine`、`202605172145-draw-v3-agent-redesign`
- 创建日期: 2026-05-18
- 最近修订: 2026-05-18（U1b 回填两栏决策与 6 引擎现状）

## 修订说明（v2）

本文档初稿（v1）假设保留我方三栏 + Monaco 常驻。U1b/U2b 深度调研后用户决策：
**ai-draw-nexus 走的是两栏 + Source 浮窗模式，能照搬就照搬**。
G3 / 影响范围 / 验收标准已全面改为对齐两栏架构 + 6 引擎现状。
v1 假设保留在 [[03-design-amendments]] 的修订前后对照里。

## 需求背景

用户反馈 Draw V2 视觉极简、跟竞品 `https://ai-draw-nexus.aizhi.site/` 差距明显，要求：

- **视觉与交互上与 ai-draw-nexus 几乎差不多**，能照搬就照搬
- **保留我方已有功能能力**：6 引擎（Mermaid / PlantUML / Graphviz / D2 / Excalidraw / Draw.io）、Diagram Sets 向量化、@ mention、dark mode、shadcn 组件库、Source as SoT 双向绑定

## 法律 / 授权说明

- `https://github.com/liujuntao123/smart-excalidraw-next` README 写 MIT 但无 LICENSE 文件，作者明示「已升级，新版去 `liujuntao123/ai-draw-nexus`」—— 后者 GitHub 仓库 HTTP 404 不存在（作者未公开源码）
- `ai-draw-nexus.aizhi.site` 是部署后 Vite SPA + minified bundle，**无公开源码可照搬**
- 本任务采用 **视觉模仿** 路径（设计师看竞品的合规做法）：
  - 允许 ✅：WebFetch 公开 HTML/CSS、headless chromium 截图、提取色板 / 字号 / 间距 / 圆角等 design tokens、用自己代码重写视觉接近的版本
  - 不做 ❌：反编译 minified JS、复制对方图片资产、抄袭品牌资料
- 用户作为 repo owner 已声明拿到作者授权（通过作者微信 `liujuntaoljt`）—— 即便如此，由于源码无公开，**仍走视觉模仿**这条路径
- 合规收口：本任务 U3 落地 `THIRD_PARTY_NOTICES.md`，列出视觉参照来源 + 我方 NPM/Go 依赖中的核心 attribution

## 调研产物

本任务调研产出位于 `ref-shots/`：

- `01-home.png` — ai-draw-nexus 首页带输入框
- `03-projects.png` — Projects 空状态（左 dock + 主区）
- `04-editor.png` — Create Project modal
- `05-editor-real.png` — **真正的编辑器主界面**（最重要的视觉参照）
- `09-editor-with-content.png` — chat 消息时间线（用户 pill + assistant step card）
- `13-source-with-content.png` — Source 浮窗实拍
- `14-export-modal.png` — Export 下拉

## 目标

- **G1**：design tokens 与对方对齐（slate-900 主色、`#fafafa` 背景、0.5rem radius、shadow-soft/strong/float、indigo brand-hover）
- **G2**：主关键 component 视觉对齐 ref-shots（TopToolbar / AIChat / CanvasArea toolbar / 模板库 modal / DiagramCard）
- **G3 (v2)**：**改为两栏架构**：左 AIChat（≈28%）+ 右 CanvasArea（≈72%），Source 编辑改为右下浮窗（FloatingSourcePanel，TopToolbar 的 Source 按钮触发）
- **G4**：6 引擎全通：Mermaid / PlantUML / Graphviz / D2 / Excalidraw / Draw.io 都能正确渲染（含 Excalidraw 0.18 CSS 修、PlantUML SVG 比例修、D2 容器高度修等关键 bug 一次性收口）
- **G5**：模板库改为 modal 形式（CanvasArea 顶栏「模板库」按钮触发），分类 tab + 引擎彩色 thumbnail
- **G6**：drawv3-smoke 部署可跑通，浏览器症状级验收

## 非目标

- 不做对方的「左侧细 dock + slide-over drawer」模式（v2 砍掉，未来再说）
- 不强行保留 LeftPanel 三 Tab 常驻（模板库改 modal 后，「我的图集」「项目」Tab UI 入口暂不暴露，但底层 `useDiagramSets` 与后端 API 都保留）
- 不动后端 API / SSE 协议 / Diagram Sets 数据模型
- 不引入新组件库（不引 Mantine；继续 shadcn + Tailwind）
- 不追求 pixel-perfect（不同字体 / 不同 icon 库 / 不同组件 detail 难 100% 一致）

## 视觉参照对照表（基于 ref-shots/05-editor-real.png 与 ref-shots/13-source-with-content.png）

| 项 | 对方 | 我方目标 |
|---|---|---|
| 主背景 | cool gray `#fafafa` 左上微紫渐变 | 跟对方 |
| 主色 (primary) | deep slate `#0f172a` | 同 shadcn default，保持 |
| Brand soft / hover / active | `#f1f5f9` / `#5753d0` / `#4440bf` | 新增三 token |
| 边框 | `#0f172a14` (slate-900 / 8% alpha) | 同 |
| Radius | `--border-radius-lg: 0.5rem` | 对齐 |
| Shadow | 双层 soft + strong + float | 三层 boxShadow 新增 |
| 字号 | text-sm 主 / text-xl 标题 | 保持 |
| TopToolbar | 极简：菜单 + 标题 + 引擎 chip + 笔 ｜ Export / Source / Save / Version History | 照搬 |
| AIChat | 左栏：顶 title + 双 icon / 中空状态 / 底 textarea + 3 icon + 圆 send | 照搬，**保留 SSE event 渲染能力** |
| CanvasArea toolbar | EngineSelector + 模板库 btn + 缩放 −/%/+/↻ + Export | 照搬 |
| 引擎 chip | `MERMAID` 淡橙红 small badge | 6 引擎各自配色（mermaid 橙红 / plantuml 蓝 / graphviz 紫 / d2 绿 / excalidraw 黄 / drawio 灰）|
| Source 浮窗 | 右下浮窗 + copy/X + Monaco + Reset/Apply | FloatingSourcePanel 复现（Live 双向同步 + Pin 标记） |
| 圆形 send button | `bg-primary text-white w-9 h-9 rounded-full` | 同 |

## 影响范围（v2 实际）

| 类别 | 涉及 |
|---|---|
| Tailwind 配置 | `web/app/tailwind.config.ts` 自定义 `brand-soft/brand-hover/brand-active` + `surface-{lowest,low,high}` + `shadow-soft/strong/float` |
| 全局 CSS | `web/app/src/app/globals.css` 新增 `--color-surface-*` 变量 + dark mode 同步 |
| Layout 新组件 | `components/layout/ResizableShell.tsx`（两栏壳）/ `CanvasArea.tsx`（顶 toolbar+中 canvas+底 hint）/ `FloatingSourcePanel.tsx` |
| Layout 复用名 | `RightPanel.tsx` 历史名沿用，实际渲染 AIChat（在左栏） |
| Layout 重写 | `TopToolbar.tsx` 极简化 + 主题切换 + Source 按钮 |
| Chat 组件 | `AIChat.tsx` 顶 header + 中空状态 + 底 textarea + 圆 send + SSE event 时间线 |
| Library 组件 | `DiagramLibrary.tsx` 改为 modal（CanvasArea 顶栏触发，分类 tab + 引擎彩色 thumbnail） |
| 引擎修复 | `ExcalidrawCanvas.tsx`（强制 import `@excalidraw/excalidraw/index.css`）/ `PreviewPanel.tsx`（normalizeSvg 剥 PlantUML 拉伸属性）/ `DrawIoCanvas.tsx`（iframe 高度根治）/ d2 / mermaid SVG fit-to-container |
| CORS 修复 | `web/app/src/lib/api.ts` 等 client 端禁用 `credentials: 'include'`，改 Bearer token；server 端 `AllowCredentials=false` |
| 部署 | `deployments/docker-compose.drawv3-smoke.yml` 新建（postgres 5533 / server 8280 / frontend 3200 / plantuml 内网），`EMBEDDING_DIMENSIONS=1024` 钉死 |
| 遗留死代码 | `LeftPanel.tsx / CenterPanel.tsx / library/DiagramLibraryPanel.tsx / library/DiagramCard.tsx / library/TagFilter.tsx` 文件存在但 DrawShell 未引用（02 文档详细记录，05 文档列入遗留待清理）|

## 约束条件

- **C1**：不引入新 npm 依赖（不引 Mantine）
- **C2**：保留 shadcn 组件库；只重定义 token 不替换组件
- **C3**：dark mode 必须工作（对方没有，但我方既有需求保留）
- **C4**：改 styling 不能破坏现有 V3 SSE event 显示能力 / @ mention popover / library 检索
- **C5**：视觉模仿不抄代码——所有改动是我们自己写的 className 与 token，对方任何 React 代码、image、SVG 资产不进我方仓库
- **C6**：`EMBEDDING_DIMENSIONS` 必须与 DB 中已有 vector 维度一致（当前 1024 维 / SiliconFlow bge-m3），切 provider 必须先 TRUNCATE diagram_embeddings
- **C7**：CORS 走 `AllowCredentials=false` + Bearer token 路径，client 不得带 `credentials: 'include'`（详见 [[feedback-cors-credentials]]）

## 风险点

- **R1**：shadcn 默认 token 改了会全站联动（不只 draw）— 实际验证后影响为正向「视觉升级」，未破坏 advisor / codesets 等其他模块
- **R2**：dark mode 配色对方没参考，我方自创——按 shadcn dark default + 加 `--shadow-soft` 调透明度即可
- **R3**：rebuild 频繁（每次改 tailwind 都要重 build frontend image）— 合并多次改动一次 rebuild
- **R4**：没法 100% 像素一致（不同字体 / 不同 icon 库 / 不同组件 detail）— 验收按「视觉感觉接近」非「pixel-perfect」
- **R5**：6 引擎各自有自己的渲染陷阱（Excalidraw 0.18 漏 CSS、PlantUML SVG 默认 preserveAspectRatio=none、D2/Mermaid SVG 不收容器）— 都已通过专项 commit 收口，详见 03-design.md「关键调试洞察」
- **R6**：架构从三栏改两栏后，LeftPanel/CenterPanel/library/ 等遗留文件未删除，可能误导后续维护者 — 在 02 与 05 文档明确标注「死代码」

## 验收标准

- **A1**：`tailwind.config.ts` + `globals.css` 中 design tokens 与 ref-shots 提取值一致（slate-900 主色、`#fafafa` 背景、0.5rem radius、shadow-soft/strong/float、indigo brand-hover、surface-{lowest,low,high} 三阶）
- **A2**：浏览器打 `/draw`（drawv3-smoke 部署），视觉感觉与 `ref-shots/05-editor-real.png` 接近（同色调、同间距、同圆角、同空状态风格）
- **A3**：TopToolbar 风格对齐：左 brand + 引擎 chip，右 4 个 toolbar button（Export / Source / Save / Version History）+ 主题切换
- **A4**：AIChat 顶 + 底栏视觉重做（圆形 send button、3 attachment icon、textarea 圆角 + 浅底）+ SSE 4 类 event 仍可见
- **A5**：模板库 modal 视觉对齐（白底 + 淡边框 + lg 圆角 + hover elevation + 引擎彩色 thumbnail + 分类 tab）
- **A6**：FloatingSourcePanel 工作正常（点 Source 按钮浮起 / 双向同步 / Copy / Pin / 关闭）
- **A7**：dark mode 同样视觉风格（深色调下保持 lg 圆角 + soft elevation）
- **A8**：**6 引擎全通 — 浏览器在 drawv3-smoke 上分别切换 6 个引擎并查看渲染结果**（症状级验证，非 build 通过）：
  - Mermaid 流程图渲染 ✓
  - PlantUML SVG 比例正确（不被 `!w-full !h-full` 拉伸） ✓
  - Graphviz DOT 渲染 ✓
  - D2 SVG fit-to-container ✓
  - Excalidraw 工具栏 SVG 正常尺寸（不出现 588×588 巨型 bug） ✓
  - Draw.io iframe 正常高度 ✓
- **A9**：V3 所有原功能未退化：SSE event 类型可见、@ mention 可用、library 双路检索、dark mode 切换、`/diagram-sets` API 不报 Failed to fetch
- **A10**：commit 拆分清晰 + 全部 push（实际 commit 列表见 03-design.md「commit 拆分修订」）
- **A11**：U3 落地 `THIRD_PARTY_NOTICES.md`（合规收口）
- **A12**：U8 落地 04-verification.md / 05-delivery.md / commands.md（流程收口）

## 相关链接

- 上游：`docs/change/202605172145-draw-v3-agent-redesign/`、`202605172315-draw-collapse-to-single-engine/`、`202605170014-draw-v2-rebuild/`
- 设计参照：`ref-shots/` 7 张截图
- 关联记忆：[[project_draw_v3_status]]、[[project_draw_v2_status]]、[[feedback-cors-credentials]]、[[feedback-llm-creds-handling]]
