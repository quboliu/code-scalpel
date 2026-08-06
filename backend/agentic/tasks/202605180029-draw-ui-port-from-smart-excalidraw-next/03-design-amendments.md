# 03 设计修正 — 取消三栏 + Monaco 改浮动 Source panel

## 文档信息

- Task ID: `202605180029-draw-ui-port-from-smart-excalidraw-next`
- 修订日期: 2026-05-18
- 触发：用户决策变更「三栏没必要保留」+ U1b 深度调研产物（10 张截图）

## 修正项 A：取消三栏，对齐对方两栏

**原计划**：保留我方三栏（左 3-Tab / 中 Monaco+Canvas / 右 AIChat）+ 视觉对齐。

**新计划**：完全两栏：
- 左栏（~25%）：**AIChat**（顶 title + 双 icon / 中空状态 / 底 textarea + 3 attach + 圆 send）
- 右栏（~75%）：**Canvas only**（顶 toolbar 「Notion / Dagre / Top to Bottom + 缩放」 / 底 status hint）

## 修正项 B：Monaco → 浮动 Source panel

**原计划**：Monaco 是中栏左半部，常驻。

**新计划**：完全照对方做法：
- 顶 header 的 `Source` 按钮 → 点开右下角**浮动 panel**（~400×300px）
- panel 含：标题 `<Engine> Source` + copy / X 双 icon + Monaco 编辑区 + Reset / Apply 双按钮（右下）
- 关掉就回到纯 Canvas 视图

证据：`ref-shots/13-source-with-content.png`（Source panel 实拍）

## 修正项 C：Diagram Sets 三 Tab 怎么办？

我方 V3 在左栏放了 3 Tab（模板库 / 我的图集 / 项目）。对方两栏没这些位置。

**新计划**：左侧加 **细 sidebar dock**（~60-70px，类似对方 home page 的 sidebar）：
- 4 个 icon：🏠 Home / 📁 Projects / 📚 Library / ⚙ Settings
- 点 Library 或 Projects → 弹出 **slide-over drawer**（从左滑入 ~400px 宽）显示卡片列表
- AI Assistant 栏仍在 dock 右侧固定常驻
- 这样既保留我方功能，又对齐对方「左侧极简 dock + 弹出层」的视觉模式

证据：`ref-shots/01-home.png` `03-projects.png` 都看得到这种 dock

## 修正项 D：Chat 消息样式

**原计划**：保留我方气泡 + event 时间线。

**新计划**：照对方做法重做：
- **用户消息**：深 slate 圆 pill（rounded-full）+ 白字 + 右对齐 + 旁边小圆形头像（用户 avatar）
- **助手 step card**：浅灰圆角 card + ✅ 绿勾 + `Completed` + 右展开箭头（点开看 reasoning / tool_use 详细）
- **机器人 icon**：左侧时间线圆形 robot icon
- **底部** loading：圆形 spinner + `Generating diagram...` 文字 + soft shadow card
- **toast**：右下角浮 `Success / Diagram generated successfully`（auto-dismiss）

证据：`ref-shots/09-editor-with-content.png`

## 修正项 E：顶 header 配方

照对方做：
- 左：☰ menu icon（点开下拉 `+ New Project` / `📁 Project Management` / `🏠 Home`）+ 标题（可点编辑）+ Engine chip（淡橙红 `MERMAID`）+ ✏️ 编辑笔 icon
- 右：4 个 toolbar button：📥 Export / `<>` Source / 💾 Save (disabled 灰) / 🕐 Version History

证据：`ref-shots/05-editor-real.png` + `14-export-modal.png`（menu 下拉）

## 修正项 F：右栏 Canvas toolbar

照对方做：
- 顶：3 个文字按钮组（图标 + 文字）：🎨 Notion / 📊 Dagre / ⬇ Top to Bottom + 分隔线 + 缩放 −/`92%`/+/↻
- 底：左对齐淡灰文字 `Wheel scroll | Ctrl+Wheel zoom | Drag to pan`
- 空状态：居中 `No diagram yet` / `Use AI to generate one` 灰副

## 修正项 G：commit 拆分修订

原 5 commit 拆分调整为 6：

| Commit | 内容 |
|---|---|
| 1 `style(draw)` | design tokens（tailwind + globals 改 token + shadow + 新增 surface/brand-hover 等） |
| 2 `refactor(draw)` | DrawShell 两栏架构改造（删除 LeftPanel 3-Tab 常驻；保留 hooks/useDrawProject 等） |
| 3 `feat(draw)` | 浮动 Source panel + 顶 header 极简化 + Engine chip |
| 4 `feat(draw)` | AIChat 重做（user pill / assistant step card / robot timeline / loading card / toast） |
| 5 `feat(draw)` | 左 dock sidebar + slide-over drawer 复现 Library / Projects / Settings |
| 6 `docs(draw)` | 04/05/commands 收口 |

## 影响范围（重估）

- **删**：CenterPanel 内 Monaco 常驻区、LeftPanel 三 Tab 常驻（功能仍可用，但 UI 形态变）
- **新**：FloatingSourcePanel、SidebarDock、SlideOverDrawer 三新组件
- **改**：TopToolbar / AIChat / RightPanel(now CanvasPanel) / DrawShell / DiagramCard 视觉重做

## 风险

- 三栏改两栏是**布局架构变更**，旧用户的 layout localStorage state 失效 → 在 `useLayoutPersistence` 里加 version bump + 自动迁移到默认两栏
- Monaco 从常驻改浮动后，用户编辑长源码不方便 → Source panel 允许拖大（resizable handle）
- shadcn 默认组件需要 unstyle 覆盖（rounded-md → rounded-lg 等）—— 不引入新依赖、只重 className

## 关联

- `01-requirements.md` 仍有效（G3 「保留三栏」改为「保留所有功能但走两栏 + dock + drawer 模式」）
- `02-current-state.md` 仍有效
- `03-design.md` token 部分仍有效；commit 拆分以本文档为准
