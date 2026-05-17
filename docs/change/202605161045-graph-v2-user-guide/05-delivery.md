# 05 交付总结与闭环 —— V2 知识图谱使用说明

## 文档信息

- Task ID: 202605161045-graph-v2-user-guide
- 任务等级: 豁免（纯文档，不涉及代码/配置变更）
- 日期: 2026-05-16

## 任务目标

用户冒烟阶段反馈 "已经看不懂、不会使用" V2 知识图谱。写一份完整的中文使用说明书，覆盖整个 UI 的入口、视图、按钮、抽屉、节点交互、侧栏、主题、快捷键、常见任务和异常处理。

## 落盘位置

`docs/knowledge-graph-user-guide.md`（项目根 docs/，与 cicd-devops-guide.md 同层级，长期保留作为产品文档）。

## 文档结构

11 个主章节：

1. **整体导航地图** —— 区分 4 层 nav（含两个 "Insights" 不同含义的提醒）
2. **主视图两种状态** —— Overview / Layer Detail 的 LOD 范式
3. **顶栏按钮逐个讲** —— Search / 计数 / Explain / PathFinder / Insights / Bookmarks / Keyboard / Theme / Fullscreen
4. **抽屉功能详解** —— AI Explain / Bookmarks / Analysis（6 种） / PathFinder / Insights
5. **节点交互速查** —— 左/右键操作表 + 右键菜单按节点类型派生项
6. **右侧 Sidebar** —— Info（ProjectOverview / NodeInfo / EdgeInfo）/ Files
7. **主题与全屏**
8. **键盘快捷键** —— 完整清单（Shift+? / Esc 分层关闭 / / / i / e / b / p / 1 / 2）
9. **常见任务 cookbook** —— 7 个典型场景的操作步骤
10. **Legacy（G6）引擎** —— ?engine=g6 切换说明、物理隔离原则
11. **故障排查** —— 空画布 / 按钮无反应 / jump 失败等

## 验证证据

- 文档基于本会话完整盘点的真实 UI 元素，对照 `_v2/V2GraphPage.tsx`（toolbar + shortcuts 数组 + 抽屉 stacking）、`_v2/components/*.tsx`（每个组件实际行为）逐条核实
- 关键事实抽样验证：
  - 主题清单 / 默认值 → `ThemePicker.tsx:12,15`
  - 快捷键清单 → `V2GraphPage.tsx:448-519`
  - 抽屉优先级链 → 同上 Esc handler L459-472
  - GraphModuleNav 5 个 tab → `components/graph-module-nav.tsx:14-18`
- 内含"两个 Insights 不同含义"的明确警示，避免用户混淆三级 nav 的 page-level Insights 与四级顶栏 📊 的 InsightsPanel 抽屉

## 闭环

| 验收项 | 状态 |
| --- | --- |
| 中文（新加坡中文） | ✅ |
| 覆盖 V2 全部 toolbar 按钮 | ✅ |
| 覆盖 6 个抽屉 + 右键菜单 + ZoomControl | ✅ |
| 覆盖节点交互（左/右键/双击/滚轮/拖动） | ✅ |
| 覆盖右侧 Sidebar 三种状态（空闲/节点/边） | ✅ |
| 列出全部键盘快捷键 | ✅ |
| 提供典型任务 cookbook | ✅ |
| 说明 Legacy / V2 关系 | ✅ |
| 长期保留位置（非 docs/change/） | ✅ docs/knowledge-graph-user-guide.md |

## 遗留 / 后续

- 文档随 UI 演进需同步维护；下一次有较大改动（如新增按钮、新增抽屉、删 dead UI）时建议把更新这份说明写进对应 task 的 04/05 文档
- 当前不含截图。如需图文版，可在用户冒烟后补图
- 关联的 dead UI 清理任务（202605161045-graph-v2-remove-dead-pkg-filter）已经把"包（点击过滤）"删掉，本文档已对应反映新行为
