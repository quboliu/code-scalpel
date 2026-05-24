# 01 需求分析

## 文档信息

- Task ID: 202605151353-graph-understand-anything-fusion
- 需求标题: 把 Understand-Anything 原型的前端设计与交互深度融合到我们的知识图谱模块
- 日期: 2026-05-15
- 负责人: utm
- 关联需求/工单: 无（来自用户口头需求）

## 1. 需求背景

### 1.1 业务背景

`原型设计/Understand-Anything/` 目录下放置的是 Lum1104/Understand-Anything 开源项目（Claude Code 插件 + 配套 React Dashboard）。它的 dashboard 在视觉语言（深色奢华主题、衬线大字、金棕色高光、玻璃面板）和交互动线（Info\|Files 双 Tab 侧栏、底部滑出代码查看器、键盘快捷键、Tour 引导、Persona 切换）上呈现出明显高于业内同类工具的设计质感。

用户在阅读该原型后明确表示"非常欣赏它的前端设计和交互"，希望把它**深度融合**到 `web/app/src/app/(dashboard)/codesets/[id]/graph/` 路由下的知识图谱模块，让我们的图谱体验从"工具属性"升级为"产品属性"。

### 1.2 触发原因

- 当前图谱页是基于 HuggingFace 亮色风格搭建的工具型界面，节点 / 边 / 面板都偏"分析师工作台"，对**首次进入项目的开发者**不够友好
- 当前图谱页右侧采用多面板互斥堆叠（NodeDetailPanel / AnalysisResultPanel / GraphStatsSidebar / GraphExplainPanel / EdgeDetailCard / NavigationPanel / BookmarkPanel 七者按状态切换），心智复杂、视觉信息层级混乱
- 缺少原型那种"以理解为中心"的体验组件：Info\|Files 统一侧栏、底部滑出代码查看器、键盘快捷键体系、Tour 引导

### 1.3 当前痛点

- 视觉层：HSL 亮色 + 鹅黄强调（HuggingFace 风），缺少"质感与品味"
- 信息层：右侧面板互相挤占，用户难以同时获得"节点详情 + 项目概览 + 文件位置"
- 交互层：缺少滑出式代码查看器；没有完整键盘快捷键体系；新用户没有引导路径
- 节点层：现状以 SVG 矩形 + 文本为主，缺少光晕、玻璃描边、分层着色等质感细节

## 2. 目标与非目标

### 2.1 目标

- **画布外（chrome）100% 复刻原型**：主题 token、玻璃面板、衬线字、Info\|Files 双 Tab 侧栏、底部滑出代码查看器、键盘快捷键面板、滚动条、动效曲线
- **画布内远景（city / district 档）95%+ 复刻**：节点配色与原型对齐（13 种结构节点 + 5 种知识节点）、选中态金棕光晕、边样式（虚线 / 渐变 / 颜色透明度）、dim-fade、diff 红黄高亮
- **画布内聚焦档（building 档）100% 复刻**：当用户聚焦到单个节点 / 双击进入详情态时，节点切换为 G6 HTML 节点形态，内部用 React 自由排版，可呈现衬线标题、徽章、内联按钮、玻璃模糊背景
- **既有深度能力一律保留**：city-map LOD、Snapshot Diff、Bookmark、CFG Modal、Profile 热力图、PathFinder、Catalog、Search、Insights Drilldown、右键菜单、Brush 多选、Undo/Redo、导出
- **主题双轨**：原有 HuggingFace 亮色主题保留并作为可切换备选；新增 `dark-luxury` 主题为默认（仅限图谱模块路由内）

### 2.2 非目标

- 不切换渲染引擎：继续使用 AntV G6 v5，不引入 React Flow（用户已确认折中路径）
- 不升级 React / Next 大版本：保持 React 18 + Next 14
- 不引入 Tailwind v4：继续 v3 + CSS HSL/var 变量体系（v4 的 `@theme` 块不强行迁移）
- 不重写 G6 渲染器接口：`KGGraphRenderer` 的 props/handle 表面保持稳定，只内部扩展
- 本次不做 Persona 切换、Tour 引导、Domain View、Knowledge View 这些原型独有能力（列入后续阶段，本次先打基础）
- 不强求把原型的 React 19 / Vite / Tailwind v4 技术栈搬过来，所有"复刻"都在 Next 14 + React 18 + Tailwind v3 + G6 v5 之上重新实现
- 不动后端：所有图数据 API、CFG、Snapshot、Bookmark 接口照旧；本次纯前端

## 3. 输入与输出

### 3.1 输入

- 用户输入：用户操作图谱页（选中节点、双击聚焦、Esc 关闭、`/` 聚焦搜索等键盘交互）；ThemePicker 切换；FileTree 点击；CodeViewer 内滚动 / Expand
- 系统输入：现有 `api.graph.get / api.graph.cfg / api.graph.analysis.* / api.graph.bookmarks / api.graph.snapshots / api.profile.* / api.graph.insights` 全部不变
- 依赖输入：现有 G6 实例、KGNode / KGEdge 类型、worldLayout、lodPolicy、zoomLevels

### 3.2 输出

- 页面输出：
  - 黑金主题图谱页（默认）+ 可切换回 HuggingFace 亮色（ThemePicker）
  - 右侧 360px 固定宽度的 Info\|Files 双 Tab 侧栏，取代当前互斥堆叠
  - 底部滑出 CodeViewer 抽屉（高度可拉伸 / 可 Expand 至全屏 Modal）
  - 浮层式 KeyboardShortcutsHelp（`?` 触发）
- 数据输出：无新增持久化数据；FileTree 派生自当前图节点的 `filePath`/`raw.file_path`
- 日志/指标输出：无新增（沿用现有埋点）

## 4. 影响范围

### 4.1 涉及模块

- `web/app/src/app/(dashboard)/codesets/[id]/graph/page.tsx`（重构）
- `web/app/src/app/(dashboard)/codesets/[id]/graph/_components/*`（部分组件合并到新侧栏）
- `web/app/src/app/(dashboard)/codesets/[id]/graph/graph.module.css`（新增黑金 token + 玻璃 utility）
- `web/app/src/app/globals.css`（新增 `[data-theme="dark-luxury"]` 作用域变量）
- `web/app/src/components/kg-graph/GraphRenderer.tsx`（扩展节点 spec：分层着色、玻璃描边、HTML 节点详情档）
- `web/app/src/components/file-browser/file-tree.tsx`（复用，但要派生自图节点而非 codeset 文件 API）
- 新增组件目录：`graph/_components/sidebar/`（Info\|Files Tab）、`graph/_components/CodeViewerDrawer.tsx`、`graph/_components/KeyboardShortcutsHelp.tsx`、`graph/_hooks/useKeyboardShortcuts.ts`、`graph/_components/ProjectOverview.tsx`

### 4.2 涉及接口

- 无后端接口变更

### 4.3 涉及配置

- `tailwind.config.js` 不动结构，新增 `node-*` 颜色 token 引用（13 + 5 个语义色）
- `globals.css` 新增 `[data-theme="dark-luxury"]` 块；新增 glass / noise-overlay / kbd / animations utility

### 4.4 涉及数据/存储

- 无；FileTree 派生纯内存数据

### 4.5 涉及部署/运维

- 无；纯前端，跟随主仓 build/deploy 流程

## 5. 约束条件

- **技术约束**：必须用 G6 v5 + Next 14 + React 18 + Tailwind v3，不引入新框架；只能用现有依赖或新增类型同级的小依赖（如 `cmdk` / `prism-react-renderer` 已有替代或可复用 monaco-viewer）
- **时间约束**：建议分 5 个阶段交付，每个阶段独立可验证、可回滚；总周期预估 5–8 个工作日（视用户对每阶段的视觉反馈）
- **兼容性约束**：
  - 必须保留 city-map 模式、Snapshot Diff、CFG、热力图、Bookmark、Insights 等全部既有功能不退化
  - 必须保留 `?legacy=1` URL 参数回退到 HuggingFace 亮色 + 原侧栏架构
  - i18n（zh / en）继续生效
- **安全/权限约束**：无；不引入新外部资源（字体除外，DM Serif Display 走 Google Fonts 或本地 woff2）

## 6. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| G6 HTML 节点 + canvas 节点混用时事件、坐标、层级出现冲突 | 详情档节点交互错乱 | 中 | 阶段 4 单独立项；先在 mock 数据上跑通混合渲染再接业务 |
| 衬线大字 DM Serif Display 在 canvas 文本里渲染不一致（字偶、字间距） | 节点远景档文字观感有差 | 高 | 远景档节点文字保持 Inter（无衬线），仅画布外 chrome 用 DM Serif Display |
| 把 7 个互斥面板合并进 Info Tab 后，某些低频面板（CFG / Snapshot Timeline / Bookmark）找不到入口 | 老用户流失 / 学习成本 | 中 | 在工具栏保留入口图标 + 键盘快捷键 + 在 NodeInfo 内通过 "深入分析" 折叠区进入 |
| 黑金主题在长时间阅读代码时眼疲劳 | 用户体验主观回退 | 低 | 保留 ThemePicker，CodeViewer 内强制使用对比度更高的 prism 主题；默认主题可在用户偏好里覆盖 |
| 节点颜色 token 与现有 city-map 9 色不一致 | city-map 视觉退化 | 中 | 颜色变量按 `--color-node-*` 命名重新整理；city-map 与新主题共用 token，分别提供两套 mapping |
| 多侧栏合并后状态机复杂度上升（detail / activeInsight / analysisResult / edgeDetail 等仍要共存） | bug 风险 | 中 | 设计阶段先用一张状态图收敛；统一到一个 `sidebarContent` 派生状态而非散在 N 个 useState |

## 7. 验收标准

| 编号 | 验收项 | 通过标准 |
| --- | --- | --- |
| AC-1 | 主题切换 | 默认进入图谱页为黑金主题；ThemePicker 可切回 HuggingFace 亮色；`?legacy=1` 强制亮色 |
| AC-2 | Info\|Files 侧栏 | 360px 固定宽度；空闲态 Tab=Info 显示 ProjectOverview，选中节点后自动切到 NodeInfo；Tab=Files 显示由图节点派生的文件树 |
| AC-3 | 节点视觉 | 13 种结构节点 + 5 种知识节点配色与原型一致；选中态有金棕光晕；diff 节点有红/黄发光；dim-fade 生效 |
| AC-4 | 详情档 HTML 节点 | 当聚焦到某节点（双击或缩放到 building 档）时，该节点切换为 HTML 节点形态，内部可见衬线标题 + 类型徽章 + 文件路径 + 至少 1 个内联按钮 |
| AC-5 | CodeViewer 抽屉 | 点击 file 节点 / NodeInfo 内 "查看源码" 时，从底部滑出 CodeViewer；可 Expand 至全屏 Modal；Esc 关闭 |
| AC-6 | 键盘快捷键 | `?` 打开 Help、`Esc` 逐层关闭、`/` 聚焦搜索、`d` 切 diff、`f` 切 filter、`p` 打开 PathFinder 均生效；Help Modal 列出全部快捷键 |
| AC-7 | 既有能力不退化 | city-map LOD、Snapshot Diff、CFG、Bookmark、热力图、Insights、右键菜单、Brush 多选、Undo/Redo、Export 全部行为不变 |
| AC-8 | 性能 | 在 3000 节点 large-graph fixture 下，缩放 / 平移 60fps 不掉帧；FileTree 渲染 < 200ms |
| AC-9 | 回滚 | URL 加 `?legacy=1` 立即回到当前实现（视觉与面板架构都回退）|

## 8. 结论

- 是否进入现状分析：是
- 需确认事项：无（用户已确认"折中路径"——继续 G6 + 选择性 HTML 节点）
- 是否存在阻塞：否
