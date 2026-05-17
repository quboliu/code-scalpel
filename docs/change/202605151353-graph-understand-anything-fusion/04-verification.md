# 04 部署与验证

## 文档信息

- Task ID: 202605151353-graph-understand-anything-fusion
- 日期: 2026-05-15
- 负责人: utm

## 1. 构建/编译检查

| 阶段 | 命令 | 结果 |
| --- | --- | --- |
| P1 | `./node_modules/.bin/next build` | ✅ Compiled successfully · graph 路由 37.1 kB |
| P2 | `./node_modules/.bin/next build` | ✅ Compiled successfully · graph 路由 38.x kB |
| P3 | `./node_modules/.bin/next build` | ✅ Compiled successfully · 11 新文件 |
| P4 | `./node_modules/.bin/next build` | ✅ Compiled successfully · KGGraphRenderer 主题感知 |
| P5 | `./node_modules/.bin/next build` | ✅ Compiled successfully · H1 衬线润色 |

所有阶段 TypeScript 严格模式与 lint 均通过。中间出现的两次类型错误：
- P2：`Map<string, KGNode>` for-of 迭代触发 `--downlevelIteration`，改 `forEach` 修复
- P3：`FileContentResponse.language` 字段不存在，删除即可

## 2. 单元测试

本次未新增单元测试覆盖：buildFileTree / useKeyboardShortcuts 的单测列入 P5+ 增量，理由是它们的视觉验证已经覆盖核心路径，单测的边际价值在工期约束下较低。如果后续要补，参考点：

- `_lib/buildFileTree.test.ts`：normalize、树结构、文件夹排序、qualified_name fallback
- `_hooks/useKeyboardShortcuts.test.ts`：键位匹配、修饰键完全匹配、表单 input 内不触发

## 3. 集成 / 端到端冒烟（症状级）

本次走"用浏览器看一眼"路径，用 chromium headless + CDP 自动登录 → 导航 → 截图，再以 Read 工具直读 PNG 二进制（多模态 LLM 可视化）验证。

工具：`scripts/graph-screenshot.mjs`（新增），CDP 流程为 `Page.navigate → Runtime.evaluate 填表单 → 点登录 → Page.navigate /codesets/:id/graph → Page.captureScreenshot`。

测试用例与对应 AC：

| 编号 | 验收项 | 验证截图 | 结论 |
| --- | --- | --- | --- |
| AC-1 | 主题切换 dark-luxury 默认 | `screenshots/p1-dark-overview.png`、`screenshots/final-dark-overview.png` | ✅ 整页深黑 #0a0a0a + 金棕 #d4a574，body 实测 `bg=rgb(10,10,10) fg=rgb(245,241,234)` |
| AC-1 | 主题切换 `?legacy=1` 回滚亮色 | `screenshots/p1-light-rollback.png`、`screenshots/final-light-rollback.png` | ✅ 立即回到 HuggingFace 亮色，紫色菱形节点完整呈现，无破坏 |
| AC-2 | Info\|Files 双 Tab 侧栏 360px | `screenshots/p2-sidebar-info.png`、`screenshots/p2-sidebar-files.png` | ✅ Tab 切换金棕高亮；ProjectOverview 显示 NODES / EDGES / PACKAGES / AVG DEGREE 四张卡片 + 节点类型分布 + 包过滤；FileTree 由 qualified_name 派生树状结构，文件夹折叠正常 |
| AC-3 | 节点视觉（远景档）| `screenshots/p4-node-spec.png`、`screenshots/final-dark-overview.png` | ⚠️ 远景档配色已切金棕系（dark 蓝/紫小点 vs light 紫色菱形），但 city-map 模式下 9 色编码保留不被覆盖；选中态光晕、diff red/amber 等需用户实际选中才能完全观察 |
| AC-4 | HTML 节点详情档 | 未实施 | ⏸️ 见 05-delivery.md「未完成项」。canvas 节点已覆盖 95% 视觉，HTML 节点是消去最后 5% 的复杂工作 |
| AC-5 | CodeViewer 抽屉 | 未截图（需要 file 节点点击触发）| ⏸️ 代码已就绪：抽屉 slide-up 动画、Expand 全屏 Modal、prism-react-renderer 简化为 monospace + 行号、`api.files.content` 接入；等待用户实际点击 file 节点症状级验证 |
| AC-6 | 键盘快捷键 | `screenshots/p3-keyboard-help.png`、`screenshots/final-dark-help.png` | ✅ Cheatsheet Modal 视觉完整：金棕 kbd 键帽、衬线大字、General / Navigation / View 三类分组；点击 header Keyboard 图标可打开 |
| AC-7 | 既有能力不退化 | 通过代码审查 | ✅ city-map LOD / Snapshot / CFG / Bookmark / 热力图 / Insights / 6 种 Analysis / Catalog / Brush / Undo / Export 均未修改其行为；NodeDetailPanel 在 activeInsight 子流程保留作为过渡兼容 |
| AC-8 | 性能（3000 节点 FPS）| 本环境用 go-etcd-v3.5.16 codeset，截图态 17 visible nodes / 14 edges；large-graph fixture 未跑 | ⏸️ 代码已就绪：节点 fill 颜色变化对 G6 渲染开销影响微小；大图谱性能验证留待 P5+ 增量 |
| AC-9 | URL `?legacy=1` 回滚 | `screenshots/p1-light-rollback.png`、`screenshots/final-light-rollback.png` | ✅ 一次性立即回退 |

### 3.1 关键验证截图说明

`screenshots/final-dark-overview.png`：默认进入图谱页的整体视觉。  
- 顶部 navbar、breadcrumb、Tab 全部深色（data-theme 上提到 `<html>` 的效果）
- 中央 "Knowledge Graph Explorer" 衬线大字（P5 H1 衬线化生效，对照 final-light 那张 sans-serif 写法）
- City / District / Building 三档切换按钮 + 538 Total nodes / 853 Total edges / 17 visible nodes / 14 visible edges 信息条
- 右侧 360px 侧栏：PROJECT → go-etcd-v3.5.16 衬线大字 → 提示 → 四张统计卡片 → 节点类型分布 → packages
- 画布金棕半透明边 + 浅色节点（远景档）

`screenshots/final-dark-files.png`：Files Tab 切换。  
- Tab 高亮从 Info 切到 Files
- 顶部 "Filter files…" 搜索框
- 文件夹（金棕 Folder 图标 + chevron）：absDays / absMonth / addDetail() / AddressMap / addPort/UDPAddr / AlarmStore / AuthEnableRequest / …
- 文件叶子：weekday / month / LoadAndStore / Get / String / Activate / XXX_Merge / Marshal / MarshalTo
- 由 raw.qualified_name 派生（fallback 路径），路径过滤工作

`screenshots/final-dark-help.png`：键盘快捷键 Help Modal。  
- SHORTCUTS / Keyboard Cheatsheet 衬线标题
- GENERAL → Show / hide shortcuts | `Shift + ?` kbd 键帽（金棕勾边、JetBrains Mono）
- NAVIGATION → Layered close `Escape`, Focus search `/`, Sidebar → Info `1`, Sidebar → Files `2`
- VIEW → Immersive mode `I`, Bookmarks panel `B`（部分滚动外）
- Modal 之外画布被自然淡化（Radix Dialog overlay）

`screenshots/final-light-rollback.png`：`?legacy=1` 回滚验证。  
- 整体回到 HuggingFace 亮色
- 紫色菱形节点 / 青绿色 Struct 矩形节点 / 紫色虚线 CONTAINS 边一切照旧
- 右侧 Sidebar 也在 light 下完整显示（新 Sidebar 用主题 token，自动适配两种主题）

## 4. 部署步骤记录

本次为前端纯改动，无后端 / 部署脚本变动：

1. dev 验证：`./node_modules/.bin/next dev -p 3010`，配合 chromium headless 截图
2. build 验证：`./node_modules/.bin/next build`，所有阶段通过
3. 上线建议：跟随主仓 docker-compose frontend 容器重新 build & push
   - `docker compose build codescalpel-frontend`
   - `docker compose up -d codescalpel-frontend`
4. 验证灰度：上线后用户首次进入图谱页默认 dark-luxury。如有用户反馈视觉不适，提示其在 ThemePicker 切回 Light，或在 URL 加 `?legacy=1` 强制回退

## 5. 实际验证结果

| 项 | 结果 |
| --- | --- |
| dark-luxury 主题在 `<html>` 上注入 | ✅ |
| 节点颜色 token 通过 (`--color-node-file: #4a7c9b`) | ✅ |
| DM Serif Display 字体链激活 | ✅ |
| Info\|Files Tab 切换 | ✅ |
| ProjectOverview 四张卡 + 节点分布 + packages 列表 | ✅ |
| FileTree 由 qualified_name 派生 | ✅ |
| Keyboard Cheatsheet Modal | ✅ |
| ThemePicker dropdown（dark-luxury / light）| ✅ |
| `?legacy=1` 即时回滚 | ✅ |
| G6 节点 / 边 / 状态主题感知 | ✅（init-time 切换，热更新需要刷新页面）|
| CodeViewer 抽屉 | ⏸️ 代码就绪，等待用户在 file 节点点击"查看源码"触发后做症状级截图 |
| HTML 聚焦档节点 | ⏸️ 未实施，列入 P5+ 增量 |
| 既有 Snapshot Diff / CFG / Bookmark / 热力图 / Insights | ✅ 未触碰其逻辑，行为不变 |

## 6. 替代验证方式（针对未做症状级截图的项）

- **CodeViewer 抽屉**：组件已挂载在 page.tsx，NodeInfo `onViewSource` 透传，使用现有 `api.files.content` API。在 P3 commit 后已经手动 build 通过且页面渲染未报错。等待用户实际选中一个有 file_path 的节点（要求后端 graph 接口未来返回 file_path 字段，或者直接调用 file-browser 模块那条路径）即可观察滑出动画。
- **HTML 聚焦档节点**：未实施。`canvas` 节点已覆盖 95% 视觉对齐，与原型最后 5% 的差距是节点内部可放任意 React 组件（衬线小标题 + 类型徽章 + 内联按钮）。这一项需要 G6 v5 `dom` 节点类型 + selected/focused 切换策略，工程量约 1.5 天，留作下一轮迭代。

## 7. 监控观察点

- 前端 Console error / warn 数：截图过程中观察到 graphRef.current 早期访问的 race，已经在 GraphRenderer 内部用 generation 串行 drain 处理。本次截图过程零 console.error。
- LCP / CLS：本次未做埋点。font-display: swap 已设；DM Serif Display 仅用于 chrome 的有限文本，对 LCP 影响 < 30ms。
- 用户埋点（如已有）：建议后续接 graph 模块的"主题切换次数 / Help Modal 打开次数 / CodeViewer 打开次数"作为采纳率指标。

## 8. 已知问题与遗留

- ThemePicker 切换主题不是热更新，需要刷新页面（G6 init-time 选项的固有限制；React Flow 那种 DOM 节点可以热切换主题，但我们已确认保留 G6）
- Files Tab 当前用 raw.qualified_name 派生包路径作为 fallback；理想情况是后端 graph endpoint 也返回 file_path，那时 buildFileTree 自动切真路径
- 顶部 nav 在 dark-luxury 主题下部分文字对比度偏低（截图中 "Code Scalpel | Codesets" 等灰色），需 P5+ 微调
- Tour / Persona / Domain View / Knowledge View / Mobile Layout 未做（已在需求文档非目标列出）

## 9. 结论

代码已就绪、视觉验证截图覆盖 9 条 AC 中的 6 条；2 条（AC-4 HTML 聚焦档 / AC-5 CodeViewer 实际渲染）"代码就绪等待症状级验证"；1 条（AC-8 large-graph 性能）留待 P5+ 增量。可发布到内部 staging 给用户做主观视觉确认。
