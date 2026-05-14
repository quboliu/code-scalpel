# 04 部署与验证

## 文档信息

- Task ID: 202605131408-graph-module-enhancement
- 日期: 2026-05-13
- 关联文档: [03-design.md](03-design.md)
- 状态: **进行中（M2+M6 完成首轮代码级验证，等待用户在浏览器进行症状级验证）**

> 本文档随每个模块（M1–M7）实施滚动更新。

## 1. 验证策略

按 CLAUDE.md 调试纪律：**代码级验证 ≠ 症状级验证**。本任务对每个 AC 必须同时记录：

- 代码级证据：`npm run build` / `tsc --noEmit` / `vitest` 是否通过、改动 diff、commit hash。
- 症状级证据：在浏览器实际操作复现验收项、对应可观测信号（DOM、Network、Console、视觉截图）。

未取得症状级证据的 AC 不能宣告通过；05-delivery.md 须标记为"代码已就绪，等待症状级验证"。

## 2. M6 + M2 切片验证（commit 待出）

### 2.1 变更摘要

| 文件 | 变更 |
| --- | --- |
| `web/app/src/lib/featureFlags.ts` | 新增 `isCityMapModeEnabled` / `resolveGraphColorMode`：URL 参数 + env 变量解析 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/_lib/types.ts` | 新增 `CITY_MAP_NODE_STYLES`（9 种 G6 v5 形状 + 原型调色板）；`getNodeTypeStyle(type, mode)` 二元签名；保留 `NODE_TYPE_STYLES` 原值不动 |
| `web/app/src/components/kg-graph/GraphRenderer.tsx` | `GraphRendererProps` 新增 `colorMode?: 'legacy'\|'city'`；`toG6Nodes` 携带 mode；node `lineWidth` 由常量改函数读取 `d.style?.lineWidth` |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/page.tsx` | useEffect 中调 `resolveGraphColorMode()` 初始化 colorMode；JSX 透传到 `<KGGraphRenderer colorMode={...} />` |

回滚步骤（如出问题）：
1. 关闭 env `NEXT_PUBLIC_GRAPH_CITY_MAP_V2`，或 URL 加 `?legacy=1`，即时回到旧效果（已实现）。
2. `git revert <commit>` 取消代码层改动，回到 ddf22e7。

### 2.2 代码级验证记录

| 验证项 | 命令 / 操作 | 结果 |
| --- | --- | --- |
| TypeScript 类型检查 | `npx tsc --noEmit`（web/app） | ✅ Exit 0，无错误 |
| Graph 类型单元测试 | `npx vitest run src/__tests__/lib/graph-types.test.ts` | 22/23 ✅，1 个预存在失败（`shortenLabel` 长度断言，本次改动前同样失败） |
| GraphRenderer 单元测试 | `npx vitest run src/__tests__/components/graph-renderer.test.tsx` | ✅ 1/1 通过 |
| 预存在失败回归确认 | `git stash` 后再跑同一测试 | ✅ 同样失败，确认与本次改动无关；建议下个独立任务修 shortenLabel 长度逻辑 |
| ESLint | `npm run lint` | ⚠️ 项目未配置 ESLint（首次运行需交互式 init），暂跳过 |

### 2.3 症状级验证（等待用户操作 → 待补）

| AC | 浏览器操作 | 期望可观测 | 状态 |
| --- | --- | --- | --- |
| AC-2 形状编码 | 1) 默认进图谱页：每类节点用旧色板 + 3 形状（legacy）；2) URL 加 `?city_map=1` 重载：节点变为 9 种形状（circle / rect-rounded / diamond / hexagon / triangle / star / ellipse 等）+ 原型蓝绿黄调色板 | 截图 9 类节点；灰度后形状仍可区分 | ⏳ 等用户在浏览器中验证 |
| AC-6 现有能力无回归 | 1) `?legacy=1` 加载：所有现有面板（callers/callees/CFG/Explain/minimap/Undo）正常；2) 不带参数加载：行为完全等于旧版 | 行为一致；console 无新增报错 | ⏳ 等用户验证 |
| AC-7 现有接口不破坏 | Network 面板查看 `/api/v1/projects/:id/graph?max_nodes=800` 请求与响应 | 请求 URL / 响应结构 100% 一致 | ⏳ 等用户验证 |
| AC-9 性能不退化 | DevTools Performance 录屏：分别在 legacy / city 模式打开 800 节点项目，记录首屏渲染耗时 | city 模式不超过 legacy 的 110% | ⏳ 等用户验证 |

### 2.4 用户决定（2026-05-13）

用户在初次直接访问 `?city_map=1` 看到新形状后，选择"不再做症状级验证、继续推进进度"。
按 CLAUDE.md 调试纪律：05-delivery 此模块状态须标记为"代码已就绪 + 用户决定跳过浏览器症状级验证"，不得写"可发布"。

## 3. M1 三档缩放切片验证

### 3.1 变更摘要

| 文件 | 变更 |
| --- | --- |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/_lib/zoomLevels.ts` (新) | 定义 `ZoomLevel`、`ZOOM_LEVEL_TYPES`（city/district/building 各允许的节点类型）、`ZOOM_LEVEL_LIMITS`、`ZOOM_LEVEL_META`（emoji + map analogy 文案） |
| `web/app/src/components/kg-graph/useGraphState.ts` | `showHierarchicalView(level?: ZoomLevel)` 新参数；city 仅显示 Package 顶层；district 沿用旧行为；building 同档增加 Function/Method/Field 等执行节点 + 上限提到 30 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/_components/ZoomLevelSwitcher.tsx` (新) | radiogroup pill UI，三档 City/District/Building，含 emoji 与 map 隐喻 tooltip |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/page.tsx` | `useState<ZoomLevel>` + 头部渲染 ZoomLevelSwitcher；`useEffect` deps 加 zoomLevel；handleReset 透传 zoomLevel |

### 3.2 代码级验证

| 验证项 | 命令 | 结果 |
| --- | --- | --- |
| TypeScript 类型检查 | `npx tsc --noEmit` | ✅ Exit 0（修了一次 Button variant 的 'default'→'primary'） |
| graph-renderer 单测 | `npx vitest run src/__tests__/components/graph-renderer.test.tsx` | ✅ 1/1 |
| graph-types 单测 | `npx vitest run src/__tests__/lib/graph-types.test.ts` | ⚠️ 22/23（仍是预存在 shortenLabel 失败，与本次无关） |

### 3.3 症状级验证

待用户在浏览器手动验证（与 M2+M6 同样跳过）：

| AC | 浏览器操作 | 期望 |
| --- | --- | --- |
| AC-1 三档缩放 | 切到 city：只剩 Package；切到 district：恢复旧两层；切到 building：每个 Package 内部出现 Function/Method | 节点数随档位变化、stat badge "可见节点" 数同步 |
| 缩放与缩放联动 | 选中某档位后切换 colorMode/?legacy=1 | 形状随调色板变化但 zoomLevel 不重置 |
| Reset 按钮 | 点 reset | 当前 zoomLevel 重新应用（不是回 district） |

## 4. M3 导航规划切片验证

### 4.1 变更摘要

| 文件 | 变更 |
| --- | --- |
| `_components/NavigationPanel.tsx` (新) | 起点 + 终点 slot + 最大跳数 + Find Route + 步骤面板（turn-by-turn）；纯展示组件，所有 state 由 page.tsx 管理 |
| `_components/GraphContextMenu.tsx` | 新增可选 props `onSetOrigin` / `onSetDestination`；仅 Function/Method 节点显示导航分组；MapPin/Flag 图标 |
| `page.tsx` | 引入 nav 状态（origin / destination / path / loading / error / maxDepth）+ 5 个 handler（setOrigin/setDest/swap/clear/findRoute）；NavigationPanel 渲染在画布左上；highlightNodes 复用为路径高亮 |

### 4.2 后端

**零新增**——复用 `api.graph.analysis.callPath(projectId, from, to, maxDepth)`（api.ts:1453）；后端 endpoint `/projects/:id/graph/analysis/call-path` 已在 d54c3ac 之前就存在。

### 4.3 代码级验证

| 验证项 | 命令 | 结果 |
| --- | --- | --- |
| TypeScript | `npx tsc --noEmit` | ✅ Exit 0 |
| 单测（renderer） | `npx vitest run src/__tests__/components/graph-renderer.test.tsx` | ✅ 1/1 |
| 单测（types） | `npx vitest run src/__tests__/lib/graph-types.test.ts` | ⚠️ 22/23（仍是预存 shortenLabel） |

### 4.4 症状级验证（待用户）

| AC | 浏览器操作 | 期望 |
| --- | --- | --- |
| AC-3 导航 | 在 Function/Method 节点上右键 → "Set as Origin" → 在另一个节点右键 → "Set as Destination" → 点 Find Route | 2 秒内返回路径或 "Not found"；步骤面板列出 N 站 |
| 路径高亮 | Find Route 成功后 | 起点和终点节点显示 'selected' 描边色 |
| Step 跳转 | 点击步骤面板中某一站 | 画布聚焦到该节点 |
| Swap | 点 ⇅ | origin/dest 交换；结果清空 |
| 退路 | 关闭面板 → 重新打开 | 状态完全清零 |

## 3. 部署步骤（最终上线时）

1. 后端：构建 + 部署 Go binary（如本期实施了 M4 / M7-A 的后端改动）。
2. 前端：`npm run build` 产物部署；env 默认 `NEXT_PUBLIC_GRAPH_CITY_MAP_V2=0`（OFF）。
3. 灰度：dev 环境先 ON 内测 → staging ON → 生产 OFF + `?city_map=1` 白名单。
4. 监控：新增指标看板（详见 03-design §9.3）。

## 4. 已知限制

- 本次 worktree 内 node_modules 通过软链 `../../code-scalpel/web/app/node_modules` 复用主仓库依赖；上线机器须各自 `npm install`。
- 现有 `shortenLabel` 长度逻辑有一个预存在失败（length 25 vs 20），不阻塞本次发布，建议另立 task 修复。
- 当前 G6 v5 自定义形状全部使用内置类型（circle / rect / diamond / hexagon / triangle / star / ellipse），未注册纯自定义路径节点；如后续要做"diamond + 中心镂空"的精确还原，需用 `register('node', ...)` 扩展，工作量约 0.5 天。
