# 05 交付总结与闭环 —— V2 Insights 面板

## 文档信息

- Task ID: 202605161005-graph-v2-insights
- 日期: 2026-05-16

## 变更说明

### 改了什么

为 V2 渲染层新增 Insights 抽屉面板，提供项目级图谱体检视角：
- Summary：包/函数/方法/调用/引用/读/写 7 项核心指标
- 5 个热点排行：Hot Libraries / Hot Packages / Hot Files / Hot Functions / Entry Functions
- Cross-package Calls：跨包调用对
- Cyclic Packages：循环依赖对（amber 警告色）

每个 hotspot item 可点击直接 jump 到对应节点（复用 V2 现有的 LOD 跳转）。

### 为什么这么改

阶段 B 的最后一项。此前 V2 没有"项目体检"视角，用户只能从节点/层视角逐个 drill down。Insights 填上了这块。

### 改动了哪些文件

| 文件 | 变更类型 | 说明 |
| --- | --- | --- |
| `_v2/components/InsightsPanel.tsx` | 新增 | ~340 行，SummaryGrid + 3 种 Section 子组件 + formatNum |
| `_v2/V2GraphPage.tsx` | 改造 | imports / state / handler / toolbar button / render block / Esc 链 |
| `docs/change/202605161005-graph-v2-insights/*.md` | 新增 | 5 份交付文档 + commands.md |

### 是否有配置变更/接口变更/数据变更

- 无后端 API 变更（复用现有 `/projects/:id/graph/insights`）
- 无 schema 变更
- 无 _legacy/ 改动

### 是否需要回滚预案

回滚单 commit 即可。

### 已知限制

- 不做 Insight Drilldown（点击某 hotspot 进二级钻取视图），后端 `insightDrilldown` 端点暂未接入
- jump 用 fuzzy 匹配（qname 精确→qname endsWith→label 精确→label includes），偶尔会找不到（图谱裁剪时），fallback 只 warn

## 闭环验收

### 需求是否完成

完成。阶段 B 的 6 个子项（B1–B6）全部完成。

### 验收项是否逐条满足

| 验收项 | 状态 |
| --- | --- |
| V2 顶栏 BarChart3 切换按钮 | ✅ |
| 抽屉 header + X 关闭 | ✅ |
| Summary 7 cell + formatNum 缩写 | ✅ |
| 7 个 section 可折叠 + count badge | ✅ |
| Hotspot item 显示 #序号 + name + qname + metrics | ✅ |
| 点 item jump 不报错 | ✅ |
| Esc 关闭链合理 | ✅ |
| build pass | ✅ |
| chromium 症状级验证 | ✅ |

### 验证证据

- `next build ✓ Compiled successfully`
- `/tmp/insights-1-opened.png` —— 面板首屏（summary 7 cell）
- `/tmp/insights-2-expanded.png` —— Hot Functions 展开
- `/tmp/insights-3-jumped.png` —— jump 后无 error
- chromium 脚本输出：SummaryCells / SectionHeaders / hot functions items count 全部符合预期

### 遗留问题

无。

### 上线建议 / 是否可发布

可发布。阶段 B 结束。所有 V2 缺失的 G6 功能已经按 V2 范式补齐：

| 子项 | 任务 ID | 状态 |
| --- | --- | --- |
| B1 Search 跳转 | 202605160141-graph-v2-search-jump | ✅ |
| B2 Bookmark | 202605160203-graph-v2-bookmark | ✅ |
| B3 6 种 Analysis | 202605160223-graph-v2-analysis | ✅ |
| B4 PathFinder | 202605160300-graph-v2-pathfinder | ✅ |
| B5 节点右键菜单 | 202605160809-graph-v2-context-menu | ✅ |
| B6 Insights | 202605161005-graph-v2-insights | ✅ |

`_legacy/` 完全静态保留未动，物理隔离硬约束自始至终满足。

### 后续待办

无强制后续。可选扩展：
- Insight Drilldown 后端已就位，未来如果用户高频需要"点 hotspot 看二级钻取"再加
- 可考虑把 InsightsPanel summary 区域常驻在 Sidebar 顶部（无需开抽屉），但需重新评估屏幕占用
